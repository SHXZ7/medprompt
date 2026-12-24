"""Compare greedy generations on fictional panels, using the production acceptance rule."""
import json
import gzip
import sys
import time
from pathlib import Path
from panel_service import Generator, validate

cases = [
    [('Fasting glucose','above'), ('Sodium','within'), ('Hemoglobin','below'), ('Potassium','within'), ('Ferritin','unresolved')],
    [('Sodium','within')],
    [('Sodium','unresolved'), ('Potassium','within')],
    [('Hemoglobin','below'), ('Ferritin','below')],
    [('Creatinine','above'), ('BUN','within'), ('Albumin','below')],
]
if '--held-out' in sys.argv:
    cases = json.loads(gzip.decompress(Path(__file__).with_name('panels.gz').read_bytes()))['validation']
model = Generator(sys.argv[1])
start = time.monotonic()
passed = 0
for i in range(0, len(cases), 8):
    batch = cases[i:i+8]
    for case, output in zip(batch, model.generate(batch)):
        if validate(case, output):
            passed += 1
        elif i == 0:
            print('Rejected:', output[:160], flush=True)
    print(sys.argv[1], passed, 'accepted of', i+len(batch), round(time.monotonic()-start, 1), 's', flush=True)
