import json
import math
import random
from typing import Any

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field
from workers import asgi
from js import fetch


import utils.transport
import utils.session
app = FastAPI(title="MedPrompt+ AI Health Assistant")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["https://medprompt-plus.pages.dev"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _env(scope_env: Any, name: str, default: str = "") -> str:
    if isinstance(scope_env, dict):
        value = scope_env.get(name, default)
    else:
        value = getattr(scope_env, name, default)
    return str(value or default)


async def _response_json(response: Any) -> dict[str, Any]:
    try:
        return json.loads(str(await response.text()))
    except (TypeError, ValueError):
        return {}


async def current_user(request: Request) -> dict[str, str]:
    authorization = request.headers.get("authorization", "")
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token or len(token) > 8192:
        raise HTTPException(status_code=401, detail="Please sign in to continue.")

    env = request.scope.get("env", {})
    supabase_url = _env(env, "SUPABASE_URL").rstrip("/")
    supabase_key = _env(env, "SUPABASE_PUBLISHABLE_KEY")
    if not supabase_url or not supabase_key:
        raise HTTPException(status_code=503, detail="Supabase authentication is not configured.")

    try:
        response = await fetch(
            f"{supabase_url}/auth/v1/user",
            {
                "headers": {
                    "apikey": supabase_key,
                    "Authorization": f"Bearer {token}",
                }
            },
        )
        if response.status in (401, 403):
            raise HTTPException(status_code=401, detail="Your session has expired. Please sign in again.")
        user = await _response_json(response)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Authentication is temporarily unavailable. Please try again.") from exc

    if not user.get("id") or not user.get("email"):
        raise HTTPException(status_code=401, detail="Please sign in with your email account.")
    metadata = user.get("user_metadata") or {}
    return {
        "id": str(user["id"]),
        "email": str(user["email"]),
        "name": str(metadata.get("name") or str(user["email"]).split("@", 1)[0]),
    }


async def groq_response(prompt: str, request: Request) -> str:
    api_key = _env(request.scope.get("env", {}), "GROQ_API_KEY").strip()
    if not api_key:
        return "❌ Groq Error: GROQ_API_KEY is not set"
    try:
        response = await fetch(
            "https://api.groq.com/openai/v1/chat/completions",
            {
                "method": "POST",
                "headers": {
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                "body": json.dumps({
                    "model": "openai/gpt-oss-20b",
                    "messages": [{"role": "user", "content": prompt}],
                }),
            },
        )
        payload = await _response_json(response)
        if not response.ok:
            return f"❌ Groq Error: {payload.get('error', {}).get('message', 'request failed')}"
        return str(payload["choices"][0]["message"]["content"])
    except Exception as exc:
        return f"❌ Groq Error: {exc}"


class PromptRequest(BaseModel):
    prompt: str


class HealthTipsRequest(BaseModel):
    age: int
    bmi: float
    glucose: float
    blood_pressure: float
    risk_score: float


class HealthPlanRequest(BaseModel):
    glucose: float
    bmi: float
    blood_pressure: float
    age: int


class PatientFeatures(BaseModel):
    model_config = ConfigDict(strict=True, allow_inf_nan=False, extra="forbid")
    Pregnancies: int = Field(ge=0, le=17)
    Glucose: float = Field(ge=44, le=199)
    BloodPressure: float = Field(ge=24, le=122)
    SkinThickness: float = Field(ge=7, le=99)
    Insulin: float = Field(ge=14, le=846)
    BMI: float = Field(ge=18.2, le=67.1)
    DiabetesPedigreeFunction: float = Field(ge=0.078, le=2.42)
    Age: int = Field(ge=21, le=81)


# This is the checked-in model's StandardScaler + LogisticRegression represented as
# small Python constants, avoiding pandas, SciPy, scikit-learn and native wheels.
_MODEL_COEFFICIENTS = [
    0.21624195036346033, 1.06932995986968, -0.2586764134334748,
    0.047203288584428994, -0.19899822128050051, 0.7923708581214282,
    0.22709402843914425, 0.43036183874204115,
]
_MODEL_MEANS = [
    3.8450520833333335, 120.89453125, 69.10546875, 20.536458333333332,
    79.79947916666667, 31.992578124999998, 0.47187630208333325, 33.240885416666664,
]
_MODEL_SCALES = [
    3.3673836124089958, 31.95179590820272, 19.343201628981696, 15.941828626496939,
    115.16894926467262, 7.87902573154013, 0.3311128160286291, 11.752572645994181,
]
_MODEL_INTERCEPT = -0.8559494150701517


def risk_score(features: PatientFeatures) -> dict[str, Any]:
    values = [
        features.Pregnancies, features.Glucose, features.BloodPressure,
        features.SkinThickness, features.Insulin, features.BMI,
        features.DiabetesPedigreeFunction, features.Age,
    ]
    logit = _MODEL_INTERCEPT + sum(
        coefficient * ((float(value) - mean) / scale)
        for coefficient, value, mean, scale in zip(_MODEL_COEFFICIENTS, values, _MODEL_MEANS, _MODEL_SCALES)
    )
    probability = 1 / (1 + math.exp(-max(-60, min(60, logit))))
    score = round(probability, 3)
    return {"risk_score": score, "risk_level": "Low Risk" if score < 0.30 else "Moderate Risk" if score < 0.70 else "High Risk"}


@app.get("/")
async def root():
    return {"message": "Welcome to MedPrompt+ backend!"}


@app.post("/ml/predict")
async def predict(features: PatientFeatures, _: dict[str, str] = Depends(current_user)):
    return risk_score(features)


@app.post("/openrouter/ask")
@app.post("/groq/ask")
async def ask(req: PromptRequest, request: Request, _: dict[str, str] = Depends(current_user)):
    return {"response": await groq_response(req.prompt, request)}


@app.post("/openrouter/generate-health-tips")
async def generate_health_tips(req: HealthTipsRequest, request: Request, _: dict[str, str] = Depends(current_user)):
    prompt = f"""
A {req.age}-year-old person has BMI {req.bmi}, glucose {req.glucose} mg/dL,
diastolic pressure {req.blood_pressure} mmHg, and an experimental model output
of {req.risk_score}. Do not diagnose or recommend medication. Encourage clinical
review. Give concise diet, activity, and preventive lifestyle tips as bullets.
"""
    return {"tips": await groq_response(prompt, request)}


@app.post("/openrouter/generate-plan")
async def generate_plan(data: HealthPlanRequest, request: Request, _: dict[str, str] = Depends(current_user)):
    prompt = (
        f"Create a 7-day health improvement plan for a person with glucose {data.glucose} mg/dL, "
        f"BMI {data.bmi}, diastolic pressure {data.blood_pressure} mmHg, and age {data.age}. "
        "Do not diagnose, infer systolic pressure or recommend medication. Write exactly seven sections, "
        "each beginning with Day N:, with concise bullet lists and no introduction."
    )
    return {"plan": await groq_response(prompt, request)}


_DAILY_TIPS = [
    {"tip": "Drink water regularly throughout the day.", "source": "WHO"},
    {"tip": "Regular walking can support cardiovascular health.", "source": "Healthline"},
    {"tip": "Add a variety of vegetables to your meals.", "source": "Nutrition.org"},
    {"tip": "Practice slow, comfortable breathing when you need a reset.", "source": "Mayo Clinic"},
]


@app.get("/api/tips/daily")
async def daily_tip(_: dict[str, str] = Depends(current_user)):
    return random.choice(_DAILY_TIPS)


Default = asgi.entrypoint(app)
# Cloudflare Python Worker entrypoint.
