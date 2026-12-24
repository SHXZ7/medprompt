from fastapi import APIRouter
from pydantic import BaseModel, ConfigDict, Field
from services.ml_model import predict_risk_score
from utils.visualization import generate_glucose_chart, save_bmi_chart, generate_bmi_chart
from fastapi.responses import FileResponse
import datetime

router = APIRouter()

class PatientData(BaseModel):
    age: int
    bmi: float
    glucose: float
    blood_pressure: float

class GlucoseData(BaseModel):
    glucose: list[float]
    timestamps: list[str]  # e.g. ["2025-06-20", "2025-06-21", ...]

class BMIData(BaseModel):
    bmi: list[float]
    timestamps: list[str]

class PatientFeatures(BaseModel):
    # Observed input limits in diabetes.csv, excluding zero-coded missing measurements.
    model_config = ConfigDict(strict=True, allow_inf_nan=False, extra='forbid')
    Pregnancies: int = Field(ge=0, le=17)
    Glucose: float = Field(ge=44, le=199)
    BloodPressure: float = Field(ge=24, le=122)
    SkinThickness: float = Field(ge=7, le=99)
    Insulin: float = Field(ge=14, le=846)
    BMI: float = Field(ge=18.2, le=67.1)
    DiabetesPedigreeFunction: float = Field(ge=0.078, le=2.42)
    Age: int = Field(ge=21, le=81)

@router.post("/predict")
def predict_risk(features: PatientFeatures):
    return predict_risk_score(features.model_dump())

@router.get("/visualize/glucose")
def get_glucose_chart():
    # Example data — replace with real from DB later
    glucose_readings = [110, 125, 140, 115, 130]
    timestamps = [
        (datetime.datetime.now() - datetime.timedelta(days=i)).strftime("%Y-%m-%d")
        for i in range(len(glucose_readings))
    ]
    chart_json = generate_glucose_chart(glucose_readings, timestamps)
    return {"chart": chart_json}

@router.post("/visualize/glucose")
def plot_dynamic_glucose(data: GlucoseData):
    chart_json = generate_glucose_chart(data.glucose, data.timestamps)
    return {"chart": chart_json}

@router.get("/visualize/bmi")
def get_bmi_chart():
    bmi_values = [22.5, 27.8, 31.2]
    labels = ["John", "Emma", "Ali"]
    chart_path = "bmi_chart.png"
    save_bmi_chart(bmi_values, labels, chart_path)
    return FileResponse(chart_path, media_type="image/png")

@router.post("/visualize/bmi")
def plot_dynamic_bmi(data: BMIData):
    chart_json = generate_bmi_chart(data.bmi, data.timestamps)
    return {"chart": chart_json}


