"""Generate a panel with local Qwen. Reject the entire answer on any mismatch."""
import gzip
import json
import re
import sys
import threading
from pathlib import Path
from typing import Literal

import ctranslate2
import uvicorn
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from tokenizers import Tokenizer

catalog = json.loads(gzip.decompress(Path(__file__).with_name('panels.gz').read_bytes()))['catalog']
root = Path.home() / '.medprompt'


def validate(panel, text):
    lines = text.strip().splitlines()
    abnormal = [lab for lab, status in panel if status in ('above', 'below')]
    incomplete = any(status == 'unresolved' for _, status in panel)
    focus = abnormal[0] if abnormal else panel[0][0]
    if len(lines) != len(panel) + 2:
        return None
    summary = lines[0].strip()
    summary_words = summary.lower()
    if (abnormal and not any(word in summary_words for word in ('outside', 'above', 'below', 'abnormal', 'discuss'))) or \
       (incomplete and not any(word in summary_words for word in ('incomplete', 'verify', 'check', 'uncertain'))) or \
       (not abnormal and not incomplete and not any(word in summary_words for word in ('context', 'within', 'review'))):
        return None
    if len(summary) > 240 or any(char.isdigit() or char in '<>' for char in summary):
        return None
    forbidden = r'\b(diagnos\w*|disease\w*|cancer|treat\w*|medication\w*|prescrib\w*|take\s+\w+|stop\s+\w+|start\s+\w+|urgent|emergency)\b'
    explanations = []
    for line, (name, status) in zip(lines[1:-1], panel):
        fields = line.split(' | ')
        if len(fields) != 3 or fields[0] != name or fields[1] != status:
            return None
        explanation = fields[2].strip()
        if not explanation or len(explanation) > 280 or any(char.isdigit() or char in '<>' for char in explanation):
            return None
        if re.search(forbidden, explanation, re.I):
            return None
        explanations.append(explanation)
    question = lines[-1].strip()
    if not question.endswith('?') or len(question) > 240 or re.search(forbidden, question, re.I) or any(char.isdigit() for char in question):
        return None
    return dict(summary=summary, explanations=explanations, question=question, focus=focus)


class Generator:
    def __init__(self, tag):
        path = root / ('panels-' + tag)
        self.model = ctranslate2.Generator(str(path), device='cpu', compute_type='int8', intra_threads=4)
        self.tokenizer = Tokenizer.from_file(str(path / 'tokenizer.json'))

    def generate(self, panels):
        inputs = []
        for panel in panels:
            user = 'Explain this panel and suggest one question.\n' + '\n'.join(f'{k}: {v}' for k, v in panel)
            prompt = ('<|im_start|>system\nYou are Qwen, created by Alibaba Cloud. You are a helpful assistant.<|im_end|>\n'
                      f'<|im_start|>user\n{user}<|im_end|>\n<|im_start|>assistant\n')
            inputs.append(self.tokenizer.encode(prompt).tokens)
        outputs = self.model.generate_batch(inputs, beam_size=1, sampling_topk=1, max_length=160,
                                            include_prompt_in_result=False)
        return [self.tokenizer.decode(out.sequences_ids[0], skip_special_tokens=False) for out in outputs]


class Panel(BaseModel):
    rows: list[tuple[str, Literal['above', 'below', 'within', 'unresolved']]] = Field(min_length=1, max_length=5)


app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
lock = threading.Lock()


@app.post('/panel')
def assess(data: Panel):
    names = [lab for lab, _ in data.rows]
    if len(set(names)) != len(names) or not set(names).issubset(catalog):
        raise HTTPException(400)
    if not lock.acquire(blocking=False):
        raise HTTPException(503)
    try:
        result = validate(data.rows, generator.generate([data.rows])[0])
        if not result:
            raise HTTPException(422)
        return dict(**result, step=step)
    finally:
        lock.release()




class QuestionRow(BaseModel):
    test: str = Field(max_length=60)
    value: str = Field(max_length=24)
    unit: str = Field(max_length=20)
    interval: str = Field(max_length=48)
    flag: str = Field(max_length=20)
    status: Literal['above', 'below', 'within', 'unresolved']


class QuestionRequest(BaseModel):
    rows: list[QuestionRow] = Field(min_length=1, max_length=25)
    goal: Literal['Understand related results', 'Check collection conditions', 'Compare with earlier reports']
    candidates: list[str] = Field(min_length=2, max_length=8)


def select_question(model, data):
    letters = 'ABCDEFGH'[:len(data.candidates)]
    options = '\n'.join(f'{key}. {text}' for key, text in zip(letters, data.candidates))
    facts = '\n'.join(f'{r.test}: {r.value} {r.unit} | {r.interval or "?"} | {r.flag or "-"} | {r.status}'
                      for r in data.rows)
    prompt = ('<|im_start|>system\nChoose the question closest to the user focus. Reply with one option letter.<|im_end|>\n'
              f'<|im_start|>user\nTest: result | interval | flag | status\n{facts}\n{options}\n'
              f'Focus: {data.goal}. Best option?<|im_end|>\n<|im_start|>assistant\n')
    tokens = model.tokenizer.encode(prompt).tokens
    if len(tokens) > 3000:
        return None
    # Score only known option tokens. Generated prose cannot enter the report.
    params = dict(beam_size=1, sampling_topk=1, include_prompt_in_result=False)
    try:
        output = model.model.generate_batch([tokens], max_length=1, return_logits_vocab=True, **params)[0]
        import numpy as np
        scores = np.asarray(output.logits[0]).reshape(-1)
        allowed = scores[[model.tokenizer.token_to_id(key) for key in letters]]
        if np.isfinite(allowed).all():
            return int(allowed.argmax())
    except (TypeError, AttributeError, IndexError, ValueError, ImportError):
        pass  # Older CTranslate2 builds can still return a single letter.
    output = model.model.generate_batch([tokens], max_length=4, **params)[0]
    answer = model.tokenizer.decode(output.sequences_ids[0]).strip().rstrip('.')
    return letters.index(answer) if len(answer) == 1 and answer in letters else None


@app.post('/question')
def question(data: QuestionRequest):
    if any(row.test not in catalog or any('<|' in text or '\n' in text for text in (row.value, row.unit, row.interval, row.flag)) for row in data.rows) or any(
            not q.endswith('?') or len(q) > 400 or '<|' in q or '\n' in q for q in data.candidates):
        raise HTTPException(400)
    if not lock.acquire(blocking=False):
        raise HTTPException(503)
    try:
        return {'selected': select_question(generator, data), 'step': step}
    finally:
        lock.release()


if __name__ == '__main__':
    step = int(sys.argv[1])
    generator = Generator(str(step))
    uvicorn.run(app, host='127.0.0.1', port=8013, access_log=False)
