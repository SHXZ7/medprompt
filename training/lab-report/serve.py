"""Loopback-only question selector. Run with python serve.py after unpacking the adapter."""
from pathlib import Path
import threading
from functools import lru_cache
import torch
import uvicorn
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from transformers import AutoModelForCausalLM, AutoTokenizer
from peft import PeftModel

root = Path.home() / '.medprompt'
adapter = root / 'extended' if (root / 'extended/adapter_model.safetensors').exists() else root / 'demo'
base = 'Qwen/Qwen2.5-1.5B-Instruct'
torch.set_num_threads(4)
tokenizer = AutoTokenizer.from_pretrained(base, local_files_only=True)
model = PeftModel.from_pretrained(AutoModelForCausalLM.from_pretrained(
    base, dtype=torch.float32, local_files_only=True), adapter).eval()
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
lock = threading.Lock()


class Request(BaseModel):
    finding: str = Field(max_length=150)
    choices: list[str] = Field(min_length=5, max_length=5)


@lru_cache(maxsize=256)
@torch.inference_mode()
def rank(finding, choices):
    # Rotate each option through each position to reduce answer-letter bias.
    letters = 'ABCDE'
    options = [tokenizer.convert_tokens_to_ids(k) for k in letters]
    total = torch.zeros(len(choices))
    for shift in range(len(choices)):
        ordered = choices[shift:] + choices[:shift]
        menu = '\n'.join(f'{k}. {q}' for k, q in zip(letters, ordered))
        prompt = f'Lab test: {finding}\nWhich question should the patient ask their clinician about this test? Reply with one letter.\n{menu}'
        ids = tokenizer.apply_chat_template([{'role': 'user', 'content': prompt}],
                                            add_generation_prompt=True, return_tensors='pt')
        scores = model(input_ids=ids, use_cache=False, logits_to_keep=1).logits[0, -1]
        total += scores[options].roll(shift)
    return total.argmax().item()


@app.post('/select')
def select(data: Request):
    if any(len(q) > 120 for q in data.choices) or not lock.acquire(blocking=False):
        raise HTTPException(503)
    try:
        return {'index': rank(data.finding, tuple(data.choices)), 'adapter': adapter.name}
    finally:
        lock.release()


if __name__ == '__main__':
    uvicorn.run(app, host='127.0.0.1', port=8012, access_log=False)
