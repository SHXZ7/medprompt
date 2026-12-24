# MedPrompt Cloudflare API

This is the lightweight FastAPI Worker used by the Cloudflare Pages frontend. It keeps the active API surface only:

- `/ml/predict`
- `/openrouter/ask`
- `/openrouter/generate-health-tips`
- `/openrouter/generate-plan`
- `/api/tips/daily`

The removed OCR, PDF, RAG and server chart routes are not called by the current frontend. The risk model is represented by its checked-in scaler and logistic-regression constants so the Worker does not need pandas, SciPy, scikit-learn, Torch, FAISS or native wheels.

Set these as Worker secrets before deploying:

```sh
npx wrangler secret put SUPABASE_URL
npx wrangler secret put SUPABASE_PUBLISHABLE_KEY
npx wrangler secret put GROQ_API_KEY
```

Deploy with Python Workers tooling:

```sh
uv run pywrangler deploy
```

After deployment, set `MEDPROMPT_API_URL` on the `medprompt-plus` Pages project to the Worker URL and redeploy the Pages site.

Cloudflare's Git build uses `uv run pywrangler deploy` for this Python Worker.
