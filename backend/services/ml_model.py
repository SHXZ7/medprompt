import pandas as pd
import numpy as np
from pathlib import Path
from functools import lru_cache
from sklearn.impute import SimpleImputer
from sklearn.pipeline import make_pipeline
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler

DATA_PATH = Path(__file__).resolve().parents[1] / 'data' / 'diabetes.csv'
MISSING_ZERO = ['Glucose', 'BloodPressure', 'SkinThickness', 'Insulin', 'BMI']

@lru_cache(maxsize=1)
def train_diabetes_model():
    data = pd.read_csv(DATA_PATH)
    target = data.pop('Outcome')
    data[MISSING_ZERO] = data[MISSING_ZERO].replace(0, np.nan)
    train, _, labels, _ = train_test_split(data, target, test_size=0.2, random_state=42, stratify=target)
    pipeline = make_pipeline(SimpleImputer(strategy='median'), StandardScaler(), LogisticRegression())
    return pipeline.fit(train, labels)

def predict_risk_score(features: dict):
    model = train_diabetes_model()

    # Ensure the same input order as dataset
    input_order = ["Pregnancies", "Glucose", "BloodPressure", "SkinThickness",
                   "Insulin", "BMI", "DiabetesPedigreeFunction", "Age"]
    defaults = {
        "Pregnancies": 0,
        "Glucose": 120,
        "BloodPressure": 75,
        "SkinThickness": 20,
        "Insulin": 85,
        "BMI": 26.0,
        "DiabetesPedigreeFunction": 0.3,
        "Age": 40,
    }

    cleaned = {}
    for feat in input_order:
        value = features.get(feat, defaults[feat])
        try:
            numeric = float(value)
        except (TypeError, ValueError):
            numeric = float(defaults[feat])
        if np.isnan(numeric):
            numeric = float(defaults[feat])
        cleaned[feat] = numeric

    input_df = pd.DataFrame([cleaned], columns=input_order)
    input_df[MISSING_ZERO] = input_df[MISSING_ZERO].replace(0, np.nan)
    probability = model.predict_proba(input_df)[0][1]
    risk_score = round(float(probability), 3)

    # Map to risk level
    if risk_score < 0.30:
        risk_label = "Low Risk"
    elif risk_score < 0.70:
        risk_label = "Moderate Risk"
    else:
        risk_label = "High Risk"

    return {"risk_score": risk_score, "risk_level": risk_label}
