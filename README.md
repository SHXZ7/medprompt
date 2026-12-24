# MedPrompt

MedPrompt helps people check a lab report, understand the terms on it and prepare questions for a clinician. It also includes a dashboard, a document workspace, charts for tracking readings and a separate AI chat.

[Run locally](#run-locally) ? [Deployment guide](docs/DEPLOYMENT.md) ? [Screenshots](#screenshots) ? [Local model notes](training/lab-report/ASSESSMENT.md)

![Range summary and related results for a fictional lab panel](docs/screenshots/assessment.png)

## Explore the app

| Page | What you can do |
| --- | --- |
| [Dashboard](frontend/app/dashboard/page.tsx) | Review readings and a weekly checklist. |
| [Assessment](frontend/app/assessment/page.tsx) | Review an upload, enter values manually or explore a fictional report. The advanced page has a separate diabetes prediction demo. |
| [Documents](frontend/app/documents/page.tsx) | Ask questions about a document, compare saved reports and confirm individual readings before importing them. |
| [Trends](frontend/app/visualization/page.tsx) | Explore recorded measurements over time. Check dates and units when comparing values. |
| [AI chat](frontend/app/ai-chat/page.tsx) | Ask follow-up questions and revisit conversations when private history is configured. |

Supabase handles registration, email confirmation, sign-in and password recovery. The Next.js server checks sessions and proxies protected API requests to FastAPI. Supabase stores account-specific readings. Saved files and conversations use separate encrypted storage on the web server.

## Try the report guide

1. Sign in, open **Assessment** and select **Try an example**. The fictional report includes two results outside their printed intervals and one missing interval.
2. Open **Sodium** and change its printed flag to `Low`. The guide asks you to check the original because the number and flag disagree. Clear the flag to restore the comparison.
3. Choose **Check collection conditions** and open the question about the last meal. The answer includes the relevant reading, unit, printed range and line number.
4. Review the seven-day checklist. It adapts to missing details, glucose measurements and the selected question. Editing results clears completed tasks and the previous selection.

[Download the fictional five-test PNG](sample-local-model-report.png) to try image extraction. The PNG includes a ferritin interval so you can compare the behavior with the built-in example. **Enter results manually** skips upload. For a public demo, use fictional data throughout.

## How assessment works

| Step | What happens |
| --- | --- |
| Report upload | Gemini reads PDFs, PNG, JPEG and WebP files up to 4 MB. The request can retry once on a timeout or temporary failure. Verify every extracted line against the original. |
| Range check | TypeScript compares exact values with the lab?s printed intervals. Missing information, ambiguous values and conflicting flags prompt review. No unit conversion is performed. |
| Related tests | Built-in notes explain groups such as glucose and HbA1c, hemoglobin and ferritin, or sodium and potassium. Repeated readings remain separate. |
| Questions and answers | Choose related results, collection conditions or earlier reports. Open a question for an immediate reference explanation. Earlier-report questions explain what is needed for comparison; this view does not load a trend automatically. |
| Optional local model | **Confirm results and show an answer** sends eligible rows and a focus to the server. Qwen2.5-3B-Instruct with the step-500 adapter chooses among prepared questions. The app supplies the answer and supporting values. If selection fails, built-in questions remain available. |

The local model runs through CTranslate2 on the server CPU. Its original training used synthetic panels and fixed explanations. The [task specification](training/lab-report/PANEL_TASK_SPEC.md) and [synthetic evaluation cases](training/lab-report/panel_eval.json) describe the broader research goal. Passing those checks does not establish clinical accuracy. The advanced prediction demo is separate from the printed-range guide.

**Privacy and safety:** Uploads go to an external provider even when Qwen runs locally. Chat can also use external services. Avoid identifiable health information in demos. The guide cannot diagnose, rule out a condition or establish urgency. Follow urgent instructions on the original report promptly; the checklist is for organizing a discussion.

## Screenshots

These captures use fictional data and simulated account responses. Expand a section to see the interface.

<details>
<summary>Home</summary>

![MedPrompt landing page](docs/screenshots/home.png)

</details>

<details>
<summary>Dashboard</summary>

![Overview of the fictional account](docs/screenshots/dashboard.png)

</details>

<details>
<summary>Question and answer</summary>

![An expanded question about fasting glucose with its supporting reading](docs/screenshots/answers.png)

</details>

<details>
<summary>Trends</summary>

![Visualization workspace for tracking readings](docs/screenshots/trends.png)

</details>

<details>
<summary>Documents</summary>

![Report upload and document workspace](docs/screenshots/documents.png)

</details>

<details>
<summary>AI chat</summary>

![Chat workspace for questions about health information](docs/screenshots/chat.png)

</details>

## Run locally

Use Node.js 22 with npm, Python 3.11 and a Supabase project. Follow the [database and environment setup](docs/DEPLOYMENT.md#configuration) first. From the repository root, open two terminals:

**API** (PowerShell)

```powershell
cd backend
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8001
```

**Web app**

```sh
cd frontend
npm ci --legacy-peer-deps
npm run dev -- --hostname 127.0.0.1 --port 3001
```

Open [the assessment page](http://localhost:3001/assessment). For optional Qwen setup, see [the local service instructions](training/lab-report/ASSESSMENT.md). Model weights are separate from this repository.

## Checks

From `frontend/`:

```sh
node --test tests/auth-routes.test.mjs tests/document-extraction.test.mjs tests/report-guide.test.mjs
npx tsc --noEmit
npm run build
```

From `backend/`, with the backend environment active, run `python -m unittest discover -s tests`. From `training/lab-report/`, use the separate model environment to run `python -m unittest test_panels`.

For browser checks, see the [Playwright configuration](frontend/playwright.config.ts) and [UI tests](frontend/tests/ui/accessibility.spec.ts). Run `npm run test:ui` from `frontend/` with the configured browser installed.

## Project structure

- [`frontend/`](frontend/) ? Next.js App Router, React, TypeScript, Tailwind CSS and Plotly. Includes server routes for sessions, documents, chat and readings.
- [`backend/`](backend/) ? FastAPI routes, Supabase access checks, document retrieval and the prediction service.
- [`supabase/migrations/`](supabase/migrations/) ? reading history and access policies.
- [`training/lab-report/`](training/lab-report/) ? model service, training experiments and evaluation fixtures.

## Hosting

The [deployment guide](docs/DEPLOYMENT.md) covers one Linux VM, HTTPS with Caddy, systemd services, persistent history, Supabase redirects, optional CPU inference and staging checks. Sign-in and uploads need their respective Supabase and Gemini settings. Use fictional data while validating email delivery, storage and access controls.
