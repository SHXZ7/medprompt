# MedPrompt GPT-OSS 20B lab-report fine-tuning

This folder contains a conservative local preparation script and a Google Colab
QLoRA notebook. It does not train or upload anything automatically. The notebook
uses a capped 1,200-step schedule; Colab GPU speed and availability vary, and
the cap can stop before three complete epochs.

## 1. Prepare the CSV locally

Run from the repository root in PowerShell:

```powershell
uv run --no-project --python 3.12 --with pandas python training/lab-report/prepare_dataset.py `
  "C:\Users\HP\Downloads\lab_report_measurements (augmented).csv" `
  --out "$env:LOCALAPPDATA\Temp\opencode\medprompt-lab-prepared"
```

The script uses only `enhanced_prompt` and `enhanced_completion` rows labelled
`medical`; it never reads `reasoning_trace`. It filters identifier/contact
patterns, long/short examples, and normalized duplicate prompts. It prioritizes
all eligible lab-related tasks, then adds varied medical examples up to 10,000.
Related augmented rows are grouped together before a deterministic 90/10
train/validation split to reduce leakage. Read `preparation_report.json` before
proceeding.

## 2. Run on Google Colab

Open `train_gpt_oss_20b_colab.ipynb`, select a GPU runtime, and upload the two
JSONL files from the prepared output folder when prompted. Colab GPU access,
quotas, dependency compatibility, runtime duration, and availability vary.
Download the adapter ZIP at the end of a successful run.

## Data and clinical limitations

The source is an augmented/synthetic dataset. Provenance, licensing,
de-identification, patient grouping, annotation completeness, and clinical
correctness are unverified. Pattern screening is not a de-identification
guarantee. Confirm that the data may be sent to Google before uploading it.
The held-out split is not independent of synthetic generation/template
families, because verified grouping metadata is absent. Its score is only a
training diagnostic. Have qualified reviewers assess extraction errors and
privacy before any product use; this work does not validate medical advice.

The resulting LoRA is trained for the Unsloth GPT-OSS 20B implementation. Groq
does not currently document public LoRA support for GPT-OSS 20B, so this does
not automatically replace the Groq-hosted base model.
