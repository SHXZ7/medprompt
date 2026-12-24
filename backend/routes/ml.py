from fastapi import APIRouter
from pydantic import BaseModel, ConfigDict, Field

from services.ml_model import predict_risk_score


router = APIRouter()


class PatientFeatures(BaseModel):
    # Observed input limits in diabetes.csv, excluding zero-coded missing measurements.
    model_config = ConfigDict(strict=True, allow_inf_nan=False, extra="forbid")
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
