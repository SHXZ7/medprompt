"""Filter an existing grouped split for the small Colab demo."""
import gzip
import hashlib
import json
import sys
from pathlib import Path
from prepare_dataset import LAB_PROMPT, digest

root = Path(sys.argv[1])
data = {}
seen = set()
for split in ('train', 'validation'):
    rows = []
    for line in (root / (split + '.jsonl')).read_text(encoding='utf8').splitlines():
        messages = json.loads(line)['messages']
        prompt = messages[0]['content']
        if LAB_PROMPT.search(prompt):
            assert digest(prompt) not in seen
            seen.add(digest(prompt))
            rows.append(messages)
    data[split] = rows
    print(split, len(rows))
blob = gzip.compress(json.dumps(data, ensure_ascii=False).encode(), mtime=0)
(root / 'demo.json.gz').write_bytes(blob)
print(len(blob), hashlib.sha256(blob).hexdigest())
