import requests
import os
from pathlib import Path
from dotenv import load_dotenv

# Always load backend/.env explicitly and allow overriding empty shell vars.
ENV_PATH = Path(__file__).resolve().parents[1] / ".env"
load_dotenv(dotenv_path=ENV_PATH, override=True)

def get_groq_response(prompt: str) -> str:
    groq_api_key = (os.getenv("GROQ_API_KEY") or "").strip()

    if not groq_api_key:
        return "❌ Groq Error: GROQ_API_KEY is not set"

    headers = {
        "Authorization": f"Bearer {groq_api_key}",
        "Content-Type": "application/json",
    }

    body = {
        "model": "openai/gpt-oss-20b",
        "messages": [{"role": "user", "content": prompt}],
    }

    try:
        res = requests.post(
            "https://api.groq.com/openai/v1/chat/completions",
            headers=headers,
            json=body,
            timeout=30,
        )
        res.raise_for_status()
        return res.json()["choices"][0]["message"]["content"]
    except Exception as e:
        return f"❌ Groq Error: {e}"


def get_openrouter_response(prompt: str) -> str:
    # Backward-compatible alias to avoid breaking existing imports.
    return get_groq_response(prompt)
