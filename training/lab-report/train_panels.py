"""Run in a clean Colab T4 session after uploading panels.gz."""
import gzip, hashlib, json, math, random, shutil, time
from pathlib import Path
import torch
from google.colab import files
from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig, set_seed
from peft import LoraConfig, get_peft_model, prepare_model_for_kbit_training
from safetensors.torch import load_file, save_file

raw = Path('panels.gz').read_bytes()
digest = hashlib.sha256(raw).hexdigest()
assert digest == '1a80c82b23799b16fb42e2455add147b7a70d3617daad1f781648d3b00371790'
data = json.loads(gzip.decompress(raw))
catalog = data['catalog']
base = 'Qwen/Qwen2.5-3B-Instruct'
set_seed(412)
tok = AutoTokenizer.from_pretrained(base)
conf = BitsAndBytesConfig(load_in_4bit=True,bnb_4bit_quant_type='nf4',bnb_4bit_use_double_quant=True,bnb_4bit_compute_dtype=torch.float16)
net = AutoModelForCausalLM.from_pretrained(base, quantization_config=conf, device_map={'':0},dtype=torch.float16)
net = prepare_model_for_kbit_training(net, use_gradient_checkpointing=False)
net.model.embed_tokens.to(torch.float16)
net.lm_head.to(torch.float16)
net = get_peft_model(net,LoraConfig(r=8,lora_alpha=16,target_modules=['q_proj','v_proj'],task_type='CAUSAL_LM'))
net.print_trainable_parameters()
print('GPU',torch.cuda.get_device_name(),flush=True)

def example(panel):
    focus = next((lab for lab,status in panel if status in ('above','below')),panel[0][0])
    intro = ('Discuss results outside the interval.' if any(s in ('above','below') for _,s in panel) else
             'Check incomplete results.' if any(s=='unresolved' for _,s in panel) else 'Review these results in context.')
    text = 'Explain this panel and suggest one question.\n'+'\n'.join(lab+': '+s for lab,s in panel)
    answer = '\n'.join([intro]+[lab+' | '+s+' | '+(catalog[lab][0] if s!='unresolved' else 'Check the original report.') for lab,s in panel]+[catalog[focus][1]])
    x = tok.apply_chat_template([{'role':'user','content':text}],add_generation_prompt=True,tokenize=True)
    y = tok.encode(answer,add_special_tokens=False)+[tok.eos_token_id]
    return x+y,[-100]*len(x)+y

def batches(rows):
    pairs = sorted(map(example,rows),key=lambda p:len(p[0]))
    out=[]
    for i in range(0,len(pairs),4):
        group=pairs[i:i+4]
        n=max(len(x) for x,y in group)
        out.append(tuple(torch.tensor([row[k]+[pad]*(n-len(row[k])) for row in group]) for k,pad in enumerate((tok.pad_token_id,-100))))
    return out

train=batches(data['train'])
valid=batches(data['validation'])
random.shuffle(train)
opt=torch.optim.AdamW([p for p in net.parameters() if p.requires_grad],lr=0.0002)
def loss(batch):
    x,y=batch
    with torch.autocast('cuda',dtype=torch.float16):
        return net(input_ids=x.cuda(),labels=y.cuda(),use_cache=False).loss

@torch.no_grad()
def evaluate():
    net.eval()
    values=[loss(batch).item() for batch in valid]
    net.train()
    return sum(values)/len(values)

start=time.monotonic()
def elapsed(): return round(time.monotonic()-start)
metrics=dict(base=base,dataset_sha256=digest,synthetic=True,validation=128,base_loss=evaluate(),epochs=[])
print('Baseline',metrics,elapsed(),flush=True)
best=metrics['base_loss']
run=Path('panels-'+str(time.time_ns()))
run.mkdir()

def export(step):
    folder=run/str(step)
    net.save_pretrained(folder)
    path=folder/'adapter_model.safetensors'
    tensors={k:v.half().contiguous() for k,v in load_file(str(path)).items()}
    assert all(t.isfinite().all() for t in tensors.values())
    save_file(tensors,str(path),metadata={'format':'pt'})
    (folder/'metrics.json').write_text(json.dumps(metrics,indent=2))
    arc=Path(shutil.make_archive('MedPrompt-3B-'+str(step),'zip',folder))
    print('Export',arc.name,arc.stat().st_size,hashlib.sha256(arc.read_bytes()).hexdigest(),flush=True)
    files.download(str(arc))

for step,batch in enumerate(train,1):
    opt.zero_grad(set_to_none=True)
    opt.param_groups[0]['lr']=2e-4*min(step/15,1)*(.6+.4*math.cos(math.pi*step/len(train)))
    value=loss(batch)
    value.backward()
    torch.nn.utils.clip_grad_norm_(net.parameters(),1,error_if_nonfinite=True)
    opt.step()
    if step%25==0 or step==1: print(step,'/',len(train),round(value.item(),4),elapsed(),'s',flush=True)
    if step%100==0: net.save_pretrained(run/'recent')
    if step in (75,500,len(train)) or elapsed()>5200:
        score=evaluate()
        metrics['epochs'].append(dict(steps=step,examples=step*4,validation_loss=score,seconds=elapsed()))
        print(metrics['epochs'][-1],flush=True)
        if score<best:
            best=score
            export(step)
        if elapsed()>5200: break
print('Finished',metrics,flush=True)
