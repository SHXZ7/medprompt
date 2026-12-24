# Deploying MedPrompt

## Recommended first deployment

Use one Linux VM with a public domain, an HTTPS reverse proxy and two managed services: Next.js on `127.0.0.1:3001` and FastAPI on `127.0.0.1:8001`. Use hosted Supabase for authentication and the project database. Start with the reference guide and fictional reports. Add the optional Qwen process on `127.0.0.1:8013` after the basic site works.

The [question route](../frontend/app/api/assessment/panel/route.ts) uses loopback. In a hosted app that address means the server running Next.js. A copy of Qwen on a developer laptop cannot serve it automatically. Separate containers have separate loopback addresses, too. Hosting Next.js by itself on Vercel leaves model selection on the built-in fallback unless you change the service connection. Check function duration and upload size limits before choosing serverless hosting.

## Configuration

1. Create a dedicated Supabase project. Review the existing database instructions, apply the applicable schema and migrations in order on a fresh staging database, and confirm per-user access policies. Review any destructive SQL before use. The repository includes these SQL files:

- [supabase/migrations/202612230001_health_readings.sql](../supabase/migrations/202612230001_health_readings.sql)

2. In Supabase Authentication, set the site URL to `https://your-domain.example` and allow the exact redirects used by sign-in and recovery. For development include the corresponding `http://localhost:3001` URLs. Callback paths: `/auth/callback`.
3. Set frontend variables in `frontend/.env.local` for local development, Supabase backend variables in `backend/.env.local`, and inject them through the service manager in production. For local backend providers using the default dotenv file, use `backend/.env` or export the variable in the backend process. Use restricted files outside the checkout for production secrets. Set public variables **before** `npm run build` and rebuild if they change. Keep provider keys and privileged database credentials server-side. Supply only the settings needed for the features you enable.

| Service | Variable | Purpose and source |
| --- | --- | --- |
| frontend | `GEMINI_API_KEY` | Server-only Google API credential for Gemini. [Usage](../frontend/app/api/chat/route.ts) |
| frontend | `GEMINI_VOICE_MODEL` | Optional Gemini model name for voice input. [Usage](../frontend/app/api/voice-reading/route.ts) |
| frontend | `GROQ_API_KEY` | Server-side Groq configuration for features using this provider. [Usage](../frontend/lib/groq-key.ts) |
| frontend | `MEDPROMPT_API_URL` | For the private FastAPI service use `http://127.0.0.1:8001` when hosted together. [Usage](../frontend/app/api/backend/%5B...path%5D/route.ts) |
| frontend | `MEDPROMPT_EXAMPLE_EMAIL` | Optional example-account setting. Leave unset unless needed for the demo. [Usage](../frontend/lib/supabase-server.ts) |
| frontend | `MEDPROMPT_HISTORY_DIR` | Absolute path on a private persistent volume for production reports and chats. [Usage](../frontend/lib/report-store.ts) |
| frontend | `MEDPROMPT_HISTORY_KEY` | Stable secret of exactly 64 hexadecimal characters for production history. [Usage](../frontend/lib/report-store.ts) |
| frontend | `NEXT_PUBLIC_API_URL` | Optional public fallback for the API URL. Use `MEDPROMPT_API_URL` for a private backend. [Usage](../frontend/app/api/backend/%5B...path%5D/route.ts) |
| frontend | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Browser-safe Supabase publishable key for this project. [Usage](../frontend/lib/supabase-server.ts) |
| frontend | `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL, available to the browser at build time. [Usage](../frontend/lib/supabase-server.ts) |
| backend | `GROQ_API_KEY` | Server-side Groq configuration for features using this provider. [Usage](../backend/services/openrouter_client.py) |
| backend | `MEDPROMPT_FRONTEND_ORIGINS` | Configure the exact public HTTPS site origin using the format in the server configuration. [Usage](../backend/services/auth_service.py) |
| backend | `SUPABASE_PUBLISHABLE_KEY` | Server-side Supabase configuration for the same project. Keep private credentials on the server. [Usage](../backend/services/auth_service.py) |
| backend | `SUPABASE_URL` | Use the same Supabase project URL as the web app. [Usage](../backend/services/auth_service.py) |

4. Review the [backend proxy](../frontend/app/api/backend/%5B...path%5D/route.ts) and [FastAPI settings](../backend/main.py) together. Match the backend port and any shared settings across processes. Keep internal APIs private. Configure persistent storage and backups for any local database or reports, including `backend/data` if used. Avoid ephemeral disks for saved content.

### Minimal configuration for staging

Use values from the same Supabase project. Apply [`202612230001_health_readings.sql`](../supabase/migrations/202612230001_health_readings.sql) through the SQL editor or migration workflow. Enable email confirmation and configure custom SMTP for signup and recovery outside your Supabase team. Allow the `/auth/callback` redirects for your site, including password recovery. During local development allow `http://localhost:3001/auth/callback**` in Supabase. Keep the public domain consistent across the proxy, site URL and callbacks.

**Web service** (`/etc/medprompt/web.env`):

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=replace_with_publishable_key
MEDPROMPT_API_URL=http://127.0.0.1:8001
MEDPROMPT_PUBLIC_ORIGIN=https://your-domain.example
GEMINI_API_KEY=replace_with_server_key
GROQ_API_KEY=replace_with_server_key
MEDPROMPT_HISTORY_DIR=/var/lib/medprompt
MEDPROMPT_HISTORY_KEY=replace_with_64_random_hex_characters
```

**API service** (`/etc/medprompt/api.env`):

```dotenv
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_PUBLISHABLE_KEY=replace_with_publishable_key
MEDPROMPT_FRONTEND_ORIGINS=https://your-domain.example
GROQ_API_KEY=replace_with_server_key
```

Replace all placeholders privately. A Supabase publishable key is sufficient. Supply the two `NEXT_PUBLIC_SUPABASE_*` variables to the frontend build as well. systemd loads `EnvironmentFile` at runtime only. For an interactive build, set the public values in `frontend/.env.production.local` before building. In local development omit `MEDPROMPT_FRONTEND_ORIGINS` to use the default local origins.

Production document and chat history require a private writable persistent directory at an absolute path and a stable 32-byte key encoded as 64 hexadecimal characters. Generate it once with `openssl rand -hex 32` in a private terminal. Store it in a secret manager, back it up separately and retain it across releases. Restrict `/var/lib/medprompt` to the web service account and keep it outside the public folder. Losing the key makes previously saved history unreadable. Development uses the Next.js account?s `~/.medprompt` folder and locally managed keys. Deleting a document leaves separately imported readings intact.

### Data sent to providers

Manual assessment and the fictional guide work without sending a file to Google. Uploads and some document questions send the file to Gemini. Chat and questions about extracted rows can send text to Groq. Optional local question selection uses the server?s Qwen process. Review the privacy terms and retention settings for every enabled provider.

## Install and build

Point DNS at the VM. Install Git, Node.js 22, npm, Python 3.11 with venv support and Caddy. Use a dedicated unprivileged service account with write access to its own build, cache and data directories. Check out the reviewed release into `/srv/medprompt`. From that directory, with the build environment configured:

```sh
python3.11 -m venv /srv/medprompt/venv
venv/bin/python -m pip install -r backend/requirements.txt
cd frontend
npm ci --legacy-peer-deps
node --test tests/auth-routes.test.mjs tests/document-extraction.test.mjs tests/report-guide.test.mjs
npx tsc --noEmit
npm run build
```

Check [the prediction service](../backend/services/ml_model.py) for the artifacts required by the advanced demo. Tracked artifacts: `backend/services/risk_model.pkl`. Confirm that the deployed Python packages match the model?s requirements.

## Start the services

Run these as separate long-lived processes. For example, save the following as `/etc/systemd/system/medprompt-web.service`. Replace `medprompt` with your service account and check executable paths on your VM.

```ini
[Unit]
Description=MedPrompt web
After=network-online.target

[Service]
User=medprompt
WorkingDirectory=/srv/medprompt/frontend
EnvironmentFile=/etc/medprompt/web.env
Environment=NODE_ENV=production
ExecStart=/usr/bin/node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3001
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
```

For `/etc/systemd/system/medprompt-api.service`, use the same unit structure, change the description to `MedPrompt API`, remove `Environment=NODE_ENV=production` and replace these three lines:

```ini
WorkingDirectory=/srv/medprompt/backend
EnvironmentFile=/etc/medprompt/api.env
ExecStart=/srv/medprompt/venv/bin/python -m uvicorn main:app --host 127.0.0.1 --port 8001
```

Configure `/etc/caddy/Caddyfile` with your actual domain. Preserve the incoming host and HTTPS scheme for authentication and origin checks. Allow the report reader time for both attempts (60 and 75 seconds, plus the retry delay). Check any upstream gateway deadline too.

```caddyfile
your-domain.example {
    reverse_proxy 127.0.0.1:3001 {
        transport http {
            response_header_timeout 160s
        }
    }
}
```

```sh
sudo systemctl daemon-reload
sudo systemctl enable --now medprompt-api medprompt-web
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl enable --now caddy
sudo systemctl reload caddy
```

Expose HTTP and HTTPS for Caddy. Restrict administration to trusted access. Do not expose ports 3001, 8001 or 8013 directly.

## Optional local Qwen

Provision the step-500 CTranslate2 weights separately under the service user?s `~/.medprompt/panels-500` and follow the [model setup notes](../training/lab-report/ASSESSMENT.md) for tokenizer and Python requirements. Use a separate environment. From the repository root the entry point is `python training/lab-report/panel_service.py 500`. Run one supervised process on the same host as Next.js. Measure memory and latency on the target CPU. The server handles one selection at a time, so concurrent requests can use the fallback. Confirm the model license and the right to use the adapter before hosting.

## Verify before sharing

- From the VM, check `curl -fsS http://127.0.0.1:8001/` and `curl -I http://127.0.0.1:3001/assessment`. Then test the HTTPS site from another device.
- Sign in with a staging account. Try the example, open a question, change focus, edit a flag, and confirm the checklist resets. With Qwen running, verify that the answer identifies the local selection. Stop the optional service in staging to check fallback.
- Upload only the fictional PNG. Verify the five readings against the image. Test cancellation and manual entry. Check document history after a restart, and verify that a second staging user sees only their own content.
- Test chat, the dashboard and the advanced assessment separately. Review provider usage, costs and error logs without logging report content or credentials.
- Before public access, update unsupported dependencies and apply current framework security patches, review auth and storage policies, configure rate limits and backups, and confirm consent, retention, provider agreements and applicable health-data requirements. Arrange qualified review of medical content. Use fictional data until these checks are complete.
- Record the release commit. For rollback, restore the previous build and matching configuration, then restart both services. Plan database migrations and recovery separately.

## Cloudflare Tunnel

For a stable address, add a domain to Cloudflare and create a remotely managed tunnel in the Cloudflare dashboard. Install the connector on the same machine as Next.js using the instructions for your operating system. Keep the connector token private. Add a public hostname such as `medprompt.example.com` pointing to `http://127.0.0.1:3001` (or the dedicated production port you configured). Use only the production listener. Keep FastAPI and Qwen on loopback. Caddy is optional with this configuration.

Set `MEDPROMPT_PUBLIC_ORIGIN` on the web process to the exact HTTPS site origin without a trailing slash. Restart the web service. Allow that host?s `/auth/callback` redirects in Supabase, including password reset. The server uses the configured origin for write checks and auth redirects. Leave the variable unset for ordinary localhost development. Use the same production variable behind Caddy or other HTTPS proxies. Disable caching for private routes and consider Cloudflare Access for a limited demo. Check proxy response deadlines for longer extractions.

A Quick Tunnel creates a temporary public hostname and requires no account login. It depends on the host and connector staying online and does not support server-sent events. Use synthetic examples. A new address requires updating the public origin and any matching callback settings. Never add a wildcard redirect across all TryCloudflare hosts.
