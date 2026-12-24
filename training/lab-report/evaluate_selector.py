"""Compare constrained question selection on fictional tests. No patient records or remote calls."""
import json
from pathlib import Path
from serve import Request, model, root, select, adapter, rank

assert adapter.name == 'extended'
source = (Path(__file__).resolve().parents[2] / 'frontend/lib/assessment.ts').read_text(encoding='utf8')
menu = source.split('export const questions = [', 1)[1].split(']', 1)[0]
choices = json.loads('[' + menu.strip().rstrip(',') + ']')
cases = ['Fasting glucose: Above range', 'Sodium: In range', 'Hemoglobin: Below range',
         'Potassium: In range', 'Ferritin: Below range']


def evaluate(label):
    rank.cache_clear()
    indices = [select(Request(finding=case, choices=choices))['index'] for case in cases]
    print(label, dict(zip(cases, indices)), flush=True)


with model.disable_adapter():
    evaluate('base')
evaluate('extended')
model.load_adapter(str(root / 'demo'), adapter_name='initial')
model.set_adapter('initial')
model.eval()
evaluate('initial')
