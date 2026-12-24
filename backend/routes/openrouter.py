from fastapi import APIRouter, Depends, UploadFile, File, HTTPException
from pydantic import BaseModel
from services.openrouter_client import get_groq_response
from services.ml_model import predict_risk_score
from utils.parse_pdf import extract_pdf_text, extract_vitals
from utils.ocr_parser import extract_text_from_image
from services.auth_service import require_user
import re
import tempfile
import traceback

router = APIRouter()

class PromptRequest(BaseModel):
    prompt: str

class HealthTipsRequest(BaseModel):
    age: int
    bmi: float
    glucose: float
    blood_pressure: float
    risk_score: float  # From your model

class HealthPlanRequest(BaseModel):
    glucose: float
    bmi: float
    blood_pressure: float
    age: int

class ChatRequest(BaseModel):
    history: list[str]
    user_message: str

@router.post("/ask")
def ask_openrouter(req: PromptRequest):
    response = get_groq_response(req.prompt)
    return {"response": response}

@router.post("/parse-pdf")
async def parse_and_summarize_pdf(file: UploadFile = File(...), user: dict = Depends(require_user)):
    try:
        import traceback
        # Save the uploaded file to a temp location
        with tempfile.NamedTemporaryFile(delete=False, suffix=".pdf") as tmp:
            tmp.write(await file.read())
            tmp_path = tmp.name

        # Step 1: Extract raw text
        extracted_text = extract_pdf_text(tmp_path)
        paragraphs = extracted_text.split("\n\n")
        from utils.rag import add_texts_to_index
        add_texts_to_index(paragraphs, user_id=user["id"])

        # Step 2: Extract vitals
        vitals = extract_vitals(extracted_text)
        print("Extracted Vitals:", vitals)

        # Step 3: Fill in default values for missing fields
        features = {
            "Pregnancies": 0,
            "Glucose": vitals.get("glucose", 120),
            "BloodPressure": vitals.get("blood_pressure", 70),
            "SkinThickness": 20,
            "Insulin": 85,
            "BMI": vitals.get("bmi", 26.5),
            "DiabetesPedigreeFunction": 0.35,
            "Age": vitals.get("age", 45),
        }
        print("Final ML Input Features:", features)

        risk_score = predict_risk_score(features)

        # Step 4: Generate summary via Groq
        summary_prompt = f"""
        Summarize the following medical document for a patient in simple language:

        {extracted_text[:3000]}
        """
        summary = get_groq_response(summary_prompt)

        return {
            "summary": summary,
            "risk_score": risk_score,
            "extracted_text": extracted_text[:1000]  # Optional for debug
        }

    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/explain-risk")
def explain_risk(prompt: PromptRequest, user: dict = Depends(require_user)):
    # Step 1: Retrieve context
    from utils.rag import search_verified_chunks
    relevant_chunks = search_verified_chunks(prompt.prompt, get_groq_response, user_id=user["id"])
    context = "\n\n".join(relevant_chunks)

    # Step 2: Extract vitals → Predict
    vitals = extract_vitals(context)
    risk = predict_risk_score(vitals)

    # Step 3: Ask LLM to explain based on data
    full_prompt = f"""
    Patient medical context:
    {context}

    Risk score: {risk}

    Please explain in simple terms why this patient may be at risk.
    Mention key contributing factors (e.g., glucose, BMI, age).
    """

    explanation = get_groq_response(full_prompt)
    return {
        "risk_score": risk,
        "explanation": explanation,
        "context_used": context
    }

@router.post("/ask-rag")
def ask_rag(prompt: PromptRequest, user: dict = Depends(require_user)):
    from utils.rag import answer_with_verification
    result = answer_with_verification(prompt.prompt, get_groq_response, top_k=3, user_id=user["id"])
    return {
        "response": result["response"],
        "context_used": result["context"],
        "verification": result["verification"],
        "confidence": result["confidence"],
    }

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
        result = get_groq_response(prompt)
        return {"tips": result}

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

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

    response = get_groq_response(prompt)
    return {"plan": response}

def extract_vitals_from_text(text: str):
    def find(pattern, default=None):
        match = re.search(pattern, text, re.IGNORECASE)
        if match:
            print(f"✅ Match for '{pattern}':", match.groups())
            return float(match.group(1))
        return default

    return {
        "glucose": find(r"glucose[:\-]?\s*(\d+(\.\d+)?)"),
        "bmi": find(r"bmi[:\-]?\s*(\d+(\.\d+)?)"),
        "blood_pressure": find(r"(?:bp|blood pressure)[:\-]?\s*(\d+(\.\d+)?)"),
        "age": find(r"age[:\-]?\s*(\d+)")
    }


def _as_number(value, default: float) -> float:
    """Return a numeric value, falling back when OCR extraction is missing/invalid."""
    if value is None:
        return float(default)
    try:
        numeric = float(value)
    except (TypeError, ValueError):
        return float(default)
    if numeric != numeric:  # NaN check
        return float(default)
    return numeric

@router.post("/parse-image")
async def parse_and_analyze_image(file: UploadFile = File(...)):
    try:
        import traceback

        with tempfile.NamedTemporaryFile(delete=False, suffix=".png") as tmp:
            tmp.write(await file.read())
            tmp_path = tmp.name

        raw_text = extract_text_from_image(tmp_path)
        print("📄 OCR Extracted Text:\n", raw_text)

        vitals = extract_vitals_from_text(raw_text)
        print("🔍 Extracted Vitals:", vitals)

        # Fill missing fields with defaults
        features = {
            "Pregnancies": 0,
            "Glucose": _as_number(vitals.get("glucose"), 120),
            "BloodPressure": _as_number(vitals.get("blood_pressure"), 75),
            "SkinThickness": 20,
            "Insulin": 85,
            "BMI": _as_number(vitals.get("bmi"), 26.0),
            "DiabetesPedigreeFunction": 0.3,
            "Age": _as_number(vitals.get("age"), 40),
        }

        risk = predict_risk_score(features)
        print("📈 Risk Prediction:", risk)

        # Avoid KeyErrors by using .get()
        prompt = f"""
        Given this lab report text:\n{raw_text}\n
        And detected values:\n
        - Age: {features['Age']}
        - BMI: {features['BMI']}
        - Glucose: {features['Glucose']}
        - Blood Pressure: {features['BloodPressure']}
        - Risk Score: {risk['risk_score']} ({risk['risk_level']})

        Provide a clear, beginner-friendly explanation of what this report indicates and any health risks.
        """

        explanation = get_groq_response(prompt)

        return {
            "raw_text": raw_text,
            "vitals": vitals,
            "risk_score": risk,
            "ai_explanation": explanation
        }

    except Exception as e:
        print("=== OCR Route Exception ===")
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/chat")
def chat_with_memory(data: ChatRequest):
    # Build prompt from history
    chat_history = "\n".join(data.history)
    full_prompt = f"""You are a helpful medical assistant. This is the conversation:

{chat_history}
User: {data.user_message}
Assistant:"""

    response = get_groq_response(full_prompt)
    return {"response": response}
