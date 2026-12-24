"""Validate Supabase access tokens before serving any private health tools."""

import os
from pathlib import Path

import requests
from dotenv import load_dotenv
from fastapi import HTTPException, Request

load_dotenv(Path(__file__).resolve().parents[1] / ".env.local")
SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
SUPABASE_KEY = os.getenv("SUPABASE_PUBLISHABLE_KEY", "")
ALLOWED_ORIGINS = [origin.strip() for origin in os.getenv(
    "MEDPROMPT_FRONTEND_ORIGINS",
    "http://localhost:3000,http://localhost:3001,http://127.0.0.1:3000,http://127.0.0.1:3001",
).split(",") if origin.strip()]


def require_user(request: Request) -> dict:
    authorization = request.headers.get("authorization", "")
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token or len(token) > 8192:
        raise HTTPException(status_code=401, detail="Please sign in to continue.")
    if not SUPABASE_URL or not SUPABASE_KEY:
        raise HTTPException(status_code=503, detail="Supabase authentication is not configured.")
    try:
        # Supabase validates the token; never trust a decoded but unverified JWT.
        response = requests.get(
            f"{SUPABASE_URL}/auth/v1/user",
            headers={"apikey": SUPABASE_KEY, "Authorization": f"Bearer {token}"},
            timeout=10,
        )
        if response.status_code in {401, 403}:
            raise HTTPException(status_code=401, detail="Your session has expired. Please sign in again.")
        response.raise_for_status()
        user = response.json()
    except (requests.RequestException, ValueError):
        raise HTTPException(status_code=503, detail="Authentication is temporarily unavailable. Please try again.")
    if not user.get("id") or not user.get("email"):
        raise HTTPException(status_code=401, detail="Please sign in with your email account.")
    metadata = user.get("user_metadata") or {}
    return {"id": user["id"], "email": user["email"], "name": metadata.get("name") or user["email"].split("@")[0]}
