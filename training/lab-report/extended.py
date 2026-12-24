"""Run inside qwen_demo.ipynb after restoring the original adapter."""
import math
import shutil
from safetensors.torch import load_file
from peft import set_peft_model_state_dict

started = time.monotonic()
def elapsed():
    return round(time.monotonic() - started)

dataset = Path('demo.json.gz').read_bytes()
dataset_hash = hashlib.sha256(dataset).hexdigest()
assert dataset_hash == '134740bbe97f4ab919c2a088467ee3085c085d53fe24165be57c47155ee40ed2'
assert restore and checksum == '681666d99aa605c945391936b85db611c8b2c37f3e811064aebdf75e91e4bcdc'
set_peft_model_state_dict(model, weights)
set_seed(3407)
def encode(rows):
    result = []
    for user, answer in rows:
        ids = tok.apply_chat_template([system,user,answer], tokenize=True)
        if len(ids)>1536:
            continue
        prompt = tok.apply_chat_template([system,user], tokenize=True, add_generation_prompt=True)
        assert ids[:len(prompt)] == prompt
        result.append((torch.tensor([ids]), torch.tensor([[-100]*len(prompt)+ids[len(prompt):]])))
    return result

splits = json.loads(gzip.decompress(dataset))
records = encode(splits['train'])
held = encode(splits['validation'])
assert (len(records),len(held)) == (987,101)
def loss_on(pair):
    x,y = pair
    return model(input_ids=x.cuda(), labels=y.cuda(), use_cache=False).loss

@torch.no_grad()
def evaluate_loss():
    model.eval()
    value = sum(loss_on(row).item() for row in held)/len(held)
    assert math.isfinite(value)
    return value

print('Extended run:',len(records),'training,',len(held),'validation',flush=True)
previous = evaluate_loss()
print('Original adapter loss',previous,elapsed(),flush=True)
with model.disable_adapter():
    untrained = evaluate_loss()
print('Base loss',untrained,elapsed(),flush=True)
metrics2 = dict(base=base, dataset_sha256=dataset_hash, initial_adapter_sha256=checksum,
                train=len(records), validation=len(held), base_loss=untrained,
                original_loss=previous, epochs=[])
best = previous
params2 = [p for p in model.parameters() if p.requires_grad]
optimizer = torch.optim.AdamW(params2, lr=1e-4)
per_epoch = math.ceil(len(records)/3)
steps = 0
run = Path('extended-'+str(time.time_ns()))
run.mkdir()
print('Run directory:',run,flush=True)
for epoch in (1,2):
    model.train()
    random.shuffle(records)
    running = []
    for pos in range(0,len(records),3):
        group = records[pos:pos+3]
        optimizer.zero_grad(set_to_none=True)
        for pair in group:
            value = loss_on(pair)
            running.append(value.detach().item())
            (value/len(group)).backward()
        torch.nn.utils.clip_grad_norm_(params2,1.,error_if_nonfinite=True)
        optimizer.param_groups[0]['lr'] = 1e-4*min(1,(steps+1)/12)*(.6+.4*math.cos(math.pi*steps/(2*per_epoch)))
        optimizer.step()
        steps += 1
        if steps%25==0:
            print('Step',steps,'of',2*per_epoch,'mean loss',round(sum(running)/len(running),4),elapsed(),'s',flush=True)
            running.clear()
        if steps%100==0:
            model.save_pretrained(run/f'step-{steps}')
        if elapsed()>4800:
            break
    current = evaluate_loss()
    print('Epoch',epoch,'validation',current,elapsed(),flush=True)
    metrics2['epochs'].append(dict(epoch=epoch, steps=steps, validation_loss=current, seconds=elapsed()))
    if current<best:
        best = current
        metrics2['selected_step'] = steps
        model.save_pretrained(run/'selected')
    (run/'metrics.json').write_text(json.dumps(metrics2,indent=2))
    if elapsed()>4800 or current>best+0.01:
        break

if 'selected_step' in metrics2:
    chosen = run/'selected'
    set_peft_model_state_dict(model,load_file(str(chosen/'adapter_model.safetensors')))
    model.eval()
    shutil.copy(run/'metrics.json',chosen)
    exported = Path(shutil.make_archive('MedPrompt-Qwen-extended','zip',chosen))
    print('Verified selection',metrics2,hashlib.sha256(exported.read_bytes()).hexdigest(),flush=True)
    files.download(str(exported))
else:
    set_peft_model_state_dict(model,weights)
    print('Original adapter retained',metrics2)
