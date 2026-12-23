"""Trained XGBoost Heart Disease Risk Predictor (UCI Real Dataset) + TreeSHAP Service."""

import json
import os
from pathlib import Path
from typing import Any

os.environ.setdefault("KMP_DUPLICATE_LIB_OK", "TRUE")

import joblib
import numpy as np
import pandas as pd
import shap

from app.core.config import settings

FEATURE_COLUMNS = [
    "age",
    "sex",
    "cp",
    "trestbps",
    "chol",
    "fbs",
    "restecg",
    "thalach",
    "exang",
    "oldpeak",
]

_MODEL: Any = None
_EXPLAINER: Any = None
_METRICS: dict[str, Any] | None = None


def _load_artifacts() -> tuple[Any, Any, dict[str, Any]]:
    global _MODEL, _EXPLAINER, _METRICS
    if _MODEL is None:
        models_dir = Path(settings.SAVED_MODELS_DIR)
        model_path = models_dir / "heart_disease_xgb.joblib"
        metrics_path = models_dir / "heart_disease_metrics.json"
        if not model_path.exists():
            raise FileNotFoundError(
                f"Trained model not found at {model_path}. Run `python backend/ml/train_disease.py`."
            )
        _MODEL = joblib.load(model_path)
        _EXPLAINER = shap.TreeExplainer(_MODEL)
        _METRICS = (
            json.loads(metrics_path.read_text(encoding="utf-8"))
            if metrics_path.exists()
            else {"model_name": "XGBoost Cardiology Classifier (UCI)"}
        )
    return _MODEL, _EXPLAINER, _METRICS or {}


def _map_to_uci_row(features: dict[str, Any]) -> dict[str, float]:
    """Map clinical inputs (or friendly aliases) into the 10 UCI Heart Disease features."""
    chest_pain = float(features.get("chest_pain_exertional") or 0)
    cp_raw = features.get("cp")
    exang_raw = features.get("exang")
    restecg_raw = features.get("restecg")
    oldpeak_raw = features.get("oldpeak")
    fbs_raw = features.get("fbs")

    cp_val = float(cp_raw if cp_raw is not None else (4.0 if chest_pain >= 1 else 2.0))
    exang_val = float(exang_raw if exang_raw is not None else (1.0 if chest_pain >= 1 else 0.0))
    fasting_glucose = float(features.get("fasting_glucose") or 100.0)
    fbs_val = float(fbs_raw if fbs_raw is not None else (1.0 if fasting_glucose > 120.0 else 0.0))

    return {
        "age": float(features.get("age") or 52),
        "sex": float(features.get("sex") if features.get("sex") is not None else (features.get("sex_male") or 1)),
        "cp": cp_val,
        "trestbps": float(features.get("trestbps") if features.get("trestbps") is not None else (features.get("systolic_bp") or 130)),
        "chol": float(features.get("chol") if features.get("chol") is not None else (features.get("cholesterol_ldl") or 210)),
        "fbs": fbs_val,
        "restecg": float(restecg_raw if restecg_raw is not None else 1.0),
        "thalach": float(features.get("thalach") if features.get("thalach") is not None else (features.get("heart_rate") or 140)),
        "exang": exang_val,
        "oldpeak": float(oldpeak_raw if oldpeak_raw is not None else (1.2 if chest_pain >= 1 else 0.2)),
    }


def _format_feature_label(col: str, val: float) -> str:
    cp_names = {1: "Typical Angina", 2: "Atypical Angina", 3: "Non-Anginal Pain", 4: "Asymptomatic/Severe CP"}
    labels = {
        "age": f"Patient Age ({int(val)} yrs)",
        "sex": "Sex (Male)" if val >= 1 else "Sex (Female)",
        "cp": f"Chest Pain ({cp_names.get(int(val), 'Type ' + str(int(val)))})",
        "trestbps": f"Resting BP ({int(val)} mmHg)",
        "chol": f"Serum Cholesterol ({int(val)} mg/dL)",
        "fbs": "Fasting Sugar >120 mg/dL" if val >= 1 else "Normal Fasting Sugar",
        "restecg": "Abnormal Resting ECG" if val >= 1 else "Normal Resting ECG",
        "thalach": f"Peak Heart Rate ({int(val)} bpm)",
        "exang": "Exercise-Induced Angina" if val >= 1 else "No Exercise Angina",
        "oldpeak": f"ST Depression ({val:.1f} mm)",
    }
    return labels.get(col, col)


def predict_heart_disease(features: dict[str, Any]) -> dict[str, Any]:
    """Run trained UCI XGBoost inference and compute exact TreeSHAP local attributions."""
    model, explainer, metrics = _load_artifacts()

    row = _map_to_uci_row(features)
    df = pd.DataFrame([row], columns=FEATURE_COLUMNS)

    prob = float(model.predict_proba(df)[0, 1])
    risk_tier = "HIGH" if prob >= 0.60 else "MEDIUM" if prob >= 0.30 else "LOW"
    predicted_condition = (
        "Coronary Artery / Heart Disease Risk"
        if prob >= 0.50
        else "Borderline Cardiovascular Risk"
        if prob >= 0.30
        else "Low Cardiovascular Risk"
    )

    shap_vals = explainer.shap_values(df)
    if isinstance(shap_vals, list):
        shap_arr = np.asarray(shap_vals[1][0], dtype=float)
    else:
        arr = np.asarray(shap_vals, dtype=float)
        shap_arr = arr[0, :, 1] if arr.ndim == 3 else arr[0]

    contributions = []
    for col, sv in zip(FEATURE_COLUMNS, shap_arr, strict=True):
        val = round(float(sv), 3)
        contributions.append(
            {
                "feature": _format_feature_label(col, row[col]),
                "raw_feature": col,
                "impact": val,
                "type": "risk" if val >= 0 else "protective",
            }
        )
    contributions.sort(key=lambda x: abs(x["impact"]), reverse=True)

    return {
        "risk_probability": round(prob, 4),
        "risk_percent": round(prob * 100, 1),
        "risk_tier": risk_tier,
        "predicted_condition": predicted_condition,
        "shap_contributions": contributions[:6],
        "model_metrics": {
            "model_name": metrics.get("model_name", "XGBoost Cardiology Classifier (UCI)"),
            "dataset": metrics.get("dataset", "UCI ML Repository Heart Disease"),
            "n_total": metrics.get("n_total"),
            "n_train": metrics.get("n_train"),
            "n_test": metrics.get("n_test"),
            "cv_roc_auc": metrics.get("cv_roc_auc"),
            "test_roc_auc": metrics.get("test_roc_auc"),
            "test_accuracy": metrics.get("test_accuracy"),
            "test_f1": metrics.get("test_f1"),
        },
    }
