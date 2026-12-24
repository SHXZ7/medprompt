"""Build a local CPU model from the cached base and an optional verified adapter."""
import argparse
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile

import torch
from ctranslate2.converters import TransformersConverter
from huggingface_hub import snapshot_download
from peft import PeftModel

base = 'Qwen/Qwen2.5-3B-Instruct'
revision = 'aa8e72537993ba99e69dfaafa59ed015b17504d1'
root = Path.home() / '.medprompt'


class Converter(TransformersConverter):
    def load_model(self, *args, **kwargs):
        model = super().load_model(*args, **kwargs)
        if adapter:
            model = PeftModel.from_pretrained(model, adapter).merge_and_unload(safe_merge=True)
        return model


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--zip', type=Path)
    parser.add_argument('--sha256')
    args = parser.parse_args()
    adapter = None
    tag = 'base'
    if args.zip:
        if hashlib.sha256(args.zip.read_bytes()).hexdigest() != args.sha256:
            parser.error('Check archive against the SHA-256 printed by Colab')
        with ZipFile(args.zip) as z:
            metrics = json.loads(z.read('metrics.json'))
            digest = hashlib.sha256(Path(__file__).with_name('panels.gz').read_bytes()).hexdigest()
            if metrics['base'] != base or metrics['dataset_sha256'] != digest:
                parser.error('Wrong base or dataset')
            tag = str(int(metrics['epochs'][-1]['steps']))
            adapter = root / ('panels-adapter-' + tag)
            for name in ('adapter_config.json', 'adapter_model.safetensors', 'metrics.json'):
                z.extract(name, adapter)
    torch.set_num_threads(4)
    source = snapshot_download(base, revision=revision, local_files_only=True)
    dest = root / ('panels-' + tag)
    Converter(source, load_as_float16=True, low_cpu_mem_usage=True,
              copy_files=['tokenizer.json']).convert(str(dest), quantization='int8_float32')
    print(dest)
