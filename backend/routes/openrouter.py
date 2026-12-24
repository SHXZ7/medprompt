from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from services.openrouter_client import get_groq_response


router = APIRouter()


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


@router.post("/ask")
def ask_openrouter(req: PromptRequest):
    return {"response": get_groq_response(req.prompt)}


@router.post("/generate-health-tips")
def generate_health_tips(req: HealthTipsRequest):
    try:
        prompt = f"""
        A {req.age}-year-old person has:
        - BMI: {req.bmi}
        - Two-hour oral glucose tolerance test: {req.glucose} mg/dL
        - Diastolic pressure only: {req.blood_pressure} mmHg
        - Experimental diabetes model output: {req.risk_score} (uncalibrated; do not interpret as probability)
        Do not diagnose, recommend medication or infer systolic pressure. Encourage clinical review.

        Based on this data, provide friendly, personalized lifestyle improvement tips, including:
        - Diet recommendations
        - Physical activity suggestions
        - Any other preventive steps
        Format as bullet points.
        """
        return {"tips": get_groq_response(prompt)}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/generate-plan")
def generate_health_plan(data: HealthPlanRequest):
    prompt = (
        f"Create a 7-day health improvement plan for a person with:\n"
        f"- Two-hour oral glucose tolerance test: {data.glucose} mg/dL\n"
        f"- BMI: {data.bmi}\n"
        f"- Diastolic pressure only: {data.blood_pressure} mmHg\n"
        f"- Age: {data.age}\n\n"
        "Do not diagnose, infer systolic pressure or recommend medication. Include daily diet suggestions, physical activity recommendations, and general lifestyle tips. "
        "Keep it concise, practical, and beginner-friendly. "
        "Write exactly seven sections, each starting with a line 'Day N:' (N from 1 to 7). "
        "Use short bullet lists, with no tables and no introduction."
    )
    return {"plan": get_groq_response(prompt)}
