"""Train an XGBoost Heart Disease Risk Predictor on the real UCI Heart Disease dataset."""

import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.metrics import accuracy_score, f1_score, roc_auc_score
from sklearn.model_selection import StratifiedKFold, cross_val_predict, train_test_split
from xgboost import XGBClassifier

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
RAW_DIR = ROOT_DIR / "data" / "raw"
PROCESSED_DIR = ROOT_DIR / "data" / "processed"
SAVED_MODELS_DIR = Path(__file__).resolve().parent / "saved_models"

UCI_COLUMNS = [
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
    "slope",
    "ca",
    "thal",
    "num",
]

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


def load_real_uci_dataset() -> tuple[pd.DataFrame, np.ndarray]:
    """Load and combine the 4 official UCI Heart Disease cohorts (920 real patients)."""
    frames: list[pd.DataFrame] = []
    for cohort in ("cleveland", "hungarian", "switzerland", "va"):
        fpath = RAW_DIR / f"uci_{cohort}.data"
        if not fpath.exists():
            raise FileNotFoundError(f"Missing UCI dataset file: {fpath}")
        df_part = pd.read_csv(fpath, names=UCI_COLUMNS, na_values="?")
        df_part["cohort"] = cohort
        frames.append(df_part)

    df = pd.concat(frames, ignore_index=True)
    # Replace invalid 0 cholesterol in Switzerland cohort with NaN (standard UCI cleaning)
    df.loc[df["chol"] == 0, "chol"] = np.nan
    df["target"] = (df["num"] > 0).astype(int)

    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    df.to_csv(PROCESSED_DIR / "heart_disease_uci_combined.csv", index=False)

    X = df[FEATURE_COLUMNS].astype(float)
    y = df["target"].to_numpy()
    return X, y


def train_and_save() -> dict[str, object]:
    """Train XGBClassifier on real UCI Heart Disease data with 5-fold stratified CV."""
    SAVED_MODELS_DIR.mkdir(parents=True, exist_ok=True)
    X, y = load_real_uci_dataset()

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, stratify=y, random_state=42
    )

    model = XGBClassifier(
        n_estimators=150,
        max_depth=3,
        learning_rate=0.05,
        subsample=0.85,
        colsample_bytree=0.85,
        reg_lambda=1.5,
        eval_metric="logloss",
        random_state=42,
    )

    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    cv_probs = cross_val_predict(model, X_train, y_train, cv=cv, method="predict_proba")[:, 1]
    cv_auc = float(roc_auc_score(y_train, cv_probs))

    model.fit(X_train, y_train)
    test_probs = model.predict_proba(X_test)[:, 1]
    test_preds = (test_probs >= 0.5).astype(int)

    metrics = {
        "model_name": "XGBoost Cardiology Heart Disease Classifier (UCI Real Dataset)",
        "dataset": "UCI ML Repository Heart Disease (Cleveland + Hungarian + Switzerland + VA)",
        "n_total": int(len(X)),
        "n_train": int(len(X_train)),
        "n_test": int(len(X_test)),
        "cv_roc_auc": round(cv_auc, 4),
        "test_roc_auc": round(float(roc_auc_score(y_test, test_probs)), 4),
        "test_accuracy": round(float(accuracy_score(y_test, test_preds)), 4),
        "test_f1": round(float(f1_score(y_test, test_preds)), 4),
        "features": FEATURE_COLUMNS,
    }

    model_path = SAVED_MODELS_DIR / "heart_disease_xgb.joblib"
    metrics_path = SAVED_MODELS_DIR / "heart_disease_metrics.json"
    joblib.dump(model, model_path)
    metrics_path.write_text(json.dumps(metrics, indent=2), encoding="utf-8")

    print(f"[SUCCESS] Trained on {metrics['n_total']} real UCI patients -> {model_path}")
    print(
        f"[METRICS] CV ROC-AUC={metrics['cv_roc_auc']} | "
        f"Test ROC-AUC={metrics['test_roc_auc']} | "
        f"Acc={metrics['test_accuracy']} | F1={metrics['test_f1']}"
    )
    return metrics


if __name__ == "__main__":
    train_and_save()
