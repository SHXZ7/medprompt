#!/usr/bin/env python3
"""Build a conservative GPT-OSS 20B SFT set from augmented CSV rows.

Requires pandas. Input CSVs and generated datasets stay local unless the user
explicitly uploads the outputs to a cloud training environment.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
from pathlib import Path

import pandas as pd

LAB_PROMPT = re.compile(
    r"\b(?:lab(?:oratory)?\s+(?:report|results?|test|panel)|blood\s+test|"
    r"complete\s+blood\s+count|metabolic\s+panel|urinalysis|"
    r"hemoglobin|hematocrit|platelet\s+count|white\s+blood\s+cell|"
    r"creatinine|potassium|sodium|glucose|bilirubin|albumin|cholesterol|"
    r"thyroid\s+stimulating\s+hormone|\b(?:cbc|cmp|bmp|tsh|hba1c)\b)", re.I
)
ID_OR_CONTACT = re.compile(
    r"(?im)(?:\b(?:patient\s*(?:name|id)|medical\s+record\s*(?:number|no\.?|#)|"
    r"\bmrn\b|accession\s*(?:number|no\.?|#)|\bdob\b|date\s+of\s+birth|"
    r"\bssn\b|social\s+security)\s*[:#])|"
    r"\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b|\b\+?\d[\d(). -]{7,}\d\b"
)
PROMPT_HASH = re.compile(r"(?im)^\s*(?:patient\s*:?\s*)?(?:id|mrn)\s*[:#]\s*[\w-]{3,}")


def digest(text: str) -> str:
    normalized = re.sub(r"\s+", " ", text).strip().casefold()
    return hashlib.sha256(normalized.encode()).hexdigest()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("csv", type=Path)
    parser.add_argument("--out", type=Path, default=Path("prepared_lab_data"))
    parser.add_argument("--min-chars", type=int, default=100)
    parser.add_argument("--max-chars", type=int, default=12000)
    args = parser.parse_args()
    df = pd.read_csv(args.csv, keep_default_na=False, low_memory=False)
    required = {"enhanced_prompt", "enhanced_completion", "domain"}
    missing = required - set(df.columns)
    if missing:
        raise SystemExit(f"Missing required columns: {sorted(missing)}")

    counts = {"input_rows": len(df), "not_medical": 0, "no_lab_signal": 0,
              "no_completion": 0, "reasoning_in_prompt": 0, "identifier_pattern": 0,
              "too_short": 0, "too_long": 0, "duplicate_prompt": 0,
              "duplicate_pair": 0, "kept": 0}
    prompts: set[str] = set()
    pairs: set[str] = set()
    groups: dict[str, dict] = {}

    for row_num, row in enumerate(df.itertuples(index=False, name=None), 2):
        record = dict(zip(df.columns, row))
        if str(record.get("domain", "")).strip().lower() != "medical":
            counts["not_medical"] += 1; continue
        prompt = str(record.get("enhanced_prompt", "")).strip()
        answer = str(record.get("enhanced_completion", "")).strip()
        is_lab = bool(LAB_PROMPT.search(prompt))
        if not is_lab:
            counts["no_lab_signal"] += 1
        if not answer:
            counts["no_completion"] += 1; continue
        # Reasoning traces are intentionally never read or included.
        if re.search(r"(?i)<\|channel\|>analysis|<think>|reasoning\s+trace", prompt + "\n" + answer):
            counts["reasoning_in_prompt"] += 1; continue
        if ID_OR_CONTACT.search(prompt) or ID_OR_CONTACT.search(answer) or PROMPT_HASH.search(prompt):
            counts["identifier_pattern"] += 1; continue
        if len(prompt) + len(answer) < args.min_chars:
            counts["too_short"] += 1; continue
        if len(prompt) + len(answer) > args.max_chars:
            counts["too_long"] += 1; continue
        ph = digest(prompt)
        if ph in prompts:
            counts["duplicate_prompt"] += 1; continue
        pair_hash = hashlib.sha256((ph + "\0" + answer).encode()).hexdigest()
        if pair_hash in pairs:
            counts["duplicate_pair"] += 1; continue
        prompts.add(ph); pairs.add(pair_hash)
        # Original prompt identifies augmented variants; keep one enhanced
        # answer per source task so variants don't leak across data splits.
        group_key = digest(str(record.get("original_prompt", "")).strip() or prompt)
        item = {"messages": [{"role": "user", "content": prompt},
                             {"role": "assistant", "content": answer}],
                "source_row": row_num, "prompt_sha256": ph,
                "group_hash": group_key, "is_lab": is_lab}
        previous = groups.get(group_key)
        if previous is None or (item["is_lab"] and not previous["is_lab"]):
            groups[group_key] = item

    # Keep every eligible lab example first; fill the remaining slots with
    # varied medical examples. Hash ordering is deterministic, and source-task
    # groups remain intact across the train/validation split.
    examples = list(groups.values())
    lab_examples = [x for x in examples if x["is_lab"]]
    general_examples = [x for x in examples if not x["is_lab"]]
    stable = lambda x: hashlib.sha256(("medprompt-lab-v2:" + x["group_hash"]).encode()).hexdigest()
    lab_examples.sort(key=stable); general_examples.sort(key=stable)
    cap = 10000
    examples = lab_examples[:cap] + general_examples[:max(0, cap - len(lab_examples))]
    examples.sort(key=stable)
    n_eval = max(1, round(len(examples) * 0.10)) if len(examples) >= 20 else 0
    validation_groups = {x["group_hash"] for x in examples[:n_eval]}
    evaluation = [x for x in examples if x["group_hash"] in validation_groups]
    training = [x for x in examples if x["group_hash"] not in validation_groups]
    args.out.mkdir(parents=True, exist_ok=True)
    for name, rows in (("train.jsonl", training), ("validation.jsonl", evaluation)):
        with (args.out / name).open("w", encoding="utf-8", newline="\n") as f:
            for item in rows:
                f.write(json.dumps({"messages": item["messages"]}, ensure_ascii=False) + "\n")
    counts["kept"] = len(examples)
    report = {"counts": counts, "unique_source_task_groups": len(groups),
              "eligible_lab_groups": len(lab_examples), "eligible_general_medical_groups": len(general_examples),
              "selected_lab_groups": sum(x["is_lab"] for x in examples),
              "selected_general_medical_groups": sum(not x["is_lab"] for x in examples),
              "train_rows": len(training), "validation_rows": len(evaluation),
              "split": "stable 90/10 by original source task group", "seed": "medprompt-lab-v2",
              "selection": "up to 10,000 unique medical source tasks; all eligible lab-related tasks prioritized, remainder stable-hash sampled",
              "source_file": args.csv.name,
              "source_sha256": hashlib.sha256(args.csv.read_bytes()).hexdigest(),
              "reasoning_trace_used": False,
              "clinical_validation": "not performed",
              "privacy_warning": "Pattern-based identifier screening is not de-identification or a privacy guarantee. Review and confirm provenance, license, and privacy before uploading to Colab.",
              "clinical_warning": "Synthetic/augmented outputs are not clinically validated ground truth. Run clinician review and independent extraction evaluation before deployment."}
    (args.out / "preparation_report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
