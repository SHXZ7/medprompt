# Running the MedPrompt assessment demo

Sign in, open `/assessment` and choose **Try an example**. The fictional report has two results outside the printed range and one missing interval. Open Sodium and set its flag to Low to see the conflict. Clear the flag to restore it. Edits reset the plan and any question selection. Uploads go to Gemini for extraction. The assessment uses no external explanation service.

The browser builds the summary, related-test notes, limitations, questions and seven-day checklist immediately from the displayed lines. These use rules and reference text. After checking the rows, choose a focus and click **Confirm results and pick a question**. Authenticated PUT `/api/assessment/panel` recomputes labels and options. For eligible panels (up to 25 supported rows with simple fields and at least two options), loopback POST `/question` uses the existing step-500 model to score a single option letter. The model sees test, value, unit, interval, flag, status, focus and candidate questions. No source lines or identifiers are requested. Changing the focus immediately updates suggested questions. The model can only choose from options for that focus. Only a valid index can affect the order; verification questions stay first. Offline, invalid and unsupported cases retain the built-in questions. This experimental ranking can be biased by option order. It has no established clinical value. No free-form clinical synthesis is deployed.

Run `node --test tests/report-guide.test.mjs` from frontend for regression checks on the nine synthetic cases and edits. They exercise the rule-based guide, not clinical quality or ranking accuracy.

## Legacy selector experiment (optional)

The Windows demo uses `~/.medprompt/qwen-env` with Python 3.11, torch 2.8.0, transformers 4.57.6, peft 0.18.0, FastAPI and uvicorn. Cache `Qwen/Qwen2.5-1.5B-Instruct` (revision `989aa7980e4cf806f80c7fef2b1adb7bc71aa306`) before starting. Unpack the verified ZIP directly into `~/.medprompt/extended`, with `adapter_config.json` at that level. `~/.medprompt/demo` is the fallback if the extended weights are absent. Keep both private and out of git.

```powershell
& "$env:USERPROFILE\.medprompt\qwen-env\Scripts\python.exe" training/lab-report/serve.py
```

Run this alongside the Next.js server on the same host. It binds to loopback port 8012. Stop it before running `evaluate_selector.py` or building on a memory-constrained laptop. The evaluation prints zero-based indices into `frontend/lib/assessment.ts` for five fictional cases. It tests selection behavior only.

## Active report-panel model

The original step-500 training task was a format and catalog-text experiment: it receives test names and deterministic range labels and was trained on synthetic combinations with fixed explanation text. It does not independently interpret numeric results, and its acceptance rate is not evidence of clinical quality. The proposed next task and a synthetic behavioral evaluation are documented in `PANEL_TASK_SPEC.md` and `panel_eval.json`. Those files are a design gate, not a claim that a more capable clinical model has been built. Keep range comparisons in application code; do not retrain or deploy the new task until its cases, rubric, data rights, and outputs have qualified clinical review.

The assessment panel experiment uses `Qwen/Qwen2.5-3B-Instruct` with 4-bit QLoRA, rank 8, alpha 16 and `q_proj`/`v_proj` adapters. Its training input contains up to five supported lab names and one of four independently calculated labels (`above`, `below`, `within`, `unresolved`). Its target contains a short panel summary, one fixed catalogue explanation per test and one catalogue follow-up question. The 5,000 training panels and 128 validation panels are synthetic combinations of the catalogue; they do not represent patient records or clinical evidence.

The run completed on a Tesla T4: baseline validation loss `3.3276416063`, step 75 `0.3390668330`, step 500 `0.0044738913`, and step 1250 `0.0003644254`. This is text loss on a synthetic target and does not establish medical accuracy. The step-500 archive is locally backed up as `MedPrompt-3B-500.zip` with SHA-256 `988064f53a9afe730f5eb5579db498719b5a83fa81f6a822df1d40e1365e7f59`. Colab reported a step-1250 archive with SHA-256 `e3b3f2c23eeeea7e65ef0491e7d575f8086706a9a96c0bf709a0fbd5759d968a`, but its runtime disconnected before the archive could be downloaded. The step-500 adapter remains the active local model.

With the production output gate, step 500 passed 4 of 5 fictional panels and 85 of 128 synthetic held-out panels (66.4%). The held-out split comes from the same synthetic generation process, so this measures format and rule coverage on synthetic combinations only. The step-1250 adapter could not be compared locally. These results do not establish clinical correctness.

Convert a verified archive to a CPU service with:

```powershell
$hash = (Get-FileHash "$env:USERPROFILE\Downloads\MedPrompt-3B-500.zip").Hash.ToLower()
& "$env:USERPROFILE\.medprompt\qwen-env\Scripts\python.exe" -B training/lab-report/convert_panels.py --zip "$env:USERPROFILE\Downloads\MedPrompt-3B-500.zip" --sha256 $hash
& "$env:USERPROFILE\.medprompt\qwen-env\Scripts\python.exe" -B training/lab-report/panel_service.py 500
```

The service listens only on `127.0.0.1:8013`. The older `/panel` generation endpoint remains for experiment comparisons. Its validation and acceptance figures above apply only to that endpoint. The assessment page uses `/question` for selection.

## Colab artifact

`MedPrompt-Qwen-extended.zip` SHA-256: `b685cdd6cffc3a0fdc85f764c27dc17d1af37fa9e45fdca58444ddf264cf8035`. The local `qwen_demo.ipynb` accepts either verified adapter ZIP for restoration. The extended run used `extended.py`, 987 examples and 101 held-out records, and selected step 658. Mean held-out answer loss: base 1.47764, initial adapter 1.42729, epoch one 1.34722, epoch two 1.33955. This measures text prediction on the augmented dataset. Neither medical correctness nor patient outcomes were evaluated.

### Question selection check

With fixed answer positions, the extended adapter chose the first option for all five cases. Averaging over five rotations yielded `[0, 4, 4, 4, 4]` for the base, initial and extended models: timing for fasting glucose and the applicable interval for the other four tests. This small check shows no advantage from fine-tuning for question selection. The training objective was lab-answer prediction, not ranking questions.

## Deployment requirements

Configure the existing Supabase login and backend, `GEMINI_API_KEY` and `GROQ_API_KEY` on the server. For production history, mount a private, persistent volume outside any served directory, set `MEDPROMPT_HISTORY_DIR` to its absolute path and provide a dedicated random 32-byte `MEDPROMPT_HISTORY_KEY` as 64 hex characters via a secret manager. Back up the key separately; changing it makes previous records unreadable. This configuration applies to both chat and document history. With either setting absent production history is disabled. Local development retains its own separate history. Review provider data handling, permissions, dataset provenance and clinical safety before real-world use.
