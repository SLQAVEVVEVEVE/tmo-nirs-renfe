"""
models.py
---------
Визначення моделей, метрик та хелперів для навчання.
"""

import numpy as np
import pandas as pd
import joblib
from pathlib import Path
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.linear_model import Ridge
from sklearn.tree import DecisionTreeRegressor
from sklearn.neighbors import KNeighborsRegressor
from sklearn.ensemble import RandomForestRegressor
from sklearn.pipeline import Pipeline
from xgboost import XGBRegressor

MODELS_DIR = Path(__file__).parent.parent / "models"
RANDOM_STATE = 42


# ── Каталог моделей ────────────────────────────────────────────────────────────
# 5 моделей, из них 2 ансамблевые: RandomForest (бэггинг) + XGBoost (бустинг)

BASELINE_MODELS: dict = {
    "Ridge": Ridge(),
    "DecisionTree": DecisionTreeRegressor(random_state=RANDOM_STATE),
    "KNN": KNeighborsRegressor(n_jobs=-1),
    "RandomForest": RandomForestRegressor(n_estimators=100, random_state=RANDOM_STATE, n_jobs=-1),
    "XGBoost": XGBRegressor(n_estimators=200, random_state=RANDOM_STATE, n_jobs=-1, verbosity=0),
}


# ── Сетки гиперпараметров для подбора (ключи с префиксом model__ для Pipeline) ──

PARAM_GRIDS: dict = {
    "Ridge": {
        "model__alpha": [0.1, 1.0, 10.0, 50.0, 100.0],
    },
    "DecisionTree": {
        "model__max_depth": [6, 10, 16, 24, None],
        "model__min_samples_leaf": [1, 5, 20, 50],
    },
    "KNN": {
        "model__n_neighbors": [5, 10, 20, 40],
        "model__weights": ["uniform", "distance"],
    },
    "RandomForest": {
        "model__n_estimators": [100, 200, 300],
        "model__max_depth": [12, 20, None],
        "model__min_samples_leaf": [1, 5, 20],
    },
    "XGBoost": {
        "model__n_estimators": [200, 400, 600],
        "model__max_depth": [4, 6, 8],
        "model__learning_rate": [0.05, 0.1, 0.2],
        "model__subsample": [0.8, 1.0],
    },
}


def make_pipeline(model, preprocessor) -> Pipeline:
    """Собрать sklearn Pipeline: препроцессор + модель.

    Шаг модели называется 'model' — под это заточены ключи PARAM_GRIDS.
    """
    return Pipeline([("prep", preprocessor), ("model", model)])


# ── Метрики ───────────────────────────────────────────────────────────────────

def mape(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    """Mean Absolute Percentage Error (без нулів у знаменнику)."""
    mask = y_true != 0
    return float(np.mean(np.abs((y_true[mask] - y_pred[mask]) / y_true[mask])) * 100)


def evaluate(y_true: np.ndarray, y_pred: np.ndarray, name: str = "") -> dict:
    """Повернути словник з чотирма метриками."""
    return {
        "model": name,
        "MAE": mean_absolute_error(y_true, y_pred),
        "RMSE": np.sqrt(mean_squared_error(y_true, y_pred)),
        "R2": r2_score(y_true, y_pred),
        "MAPE": mape(y_true, y_pred),
    }


# ── Серіалізація ──────────────────────────────────────────────────────────────

def save_model(model, name: str) -> Path:
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    path = MODELS_DIR / f"{name}.joblib"
    joblib.dump(model, path)
    return path


def load_model(name: str):
    return joblib.load(MODELS_DIR / f"{name}.joblib")
