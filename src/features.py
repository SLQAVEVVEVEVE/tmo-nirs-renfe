"""
features.py
-----------
Feature engineering для датасету RENFE.
Переиспользуется з ноутбуків та Streamlit-застосунку.
"""

import pandas as pd
import numpy as np
from sklearn.preprocessing import StandardScaler, OneHotEncoder
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline

CATEGORICAL_COLS = ["origin", "destination", "vehicle_type", "vehicle_class", "fare"]
# Числовые признаки модели (departure_* — циклические, но используем как числовые)
NUMERIC_COLS = [
    "days_to_departure",
    "duration_minutes",
    "departure_hour",
    "departure_dow",
    "departure_month",
]
# Полный список признаков, подаваемых в модель (без утечки: insert_date/arrival исключены)
FEATURE_COLS = NUMERIC_COLS + CATEGORICAL_COLS
TARGET = "price"
RANDOM_STATE = 42


def add_temporal_features(df: pd.DataFrame) -> pd.DataFrame:
    """Додати похідні ознаки часу.

    Реальні назви колонок у датасеті RENFE:
      departure   — дата/час відправлення
      arrival     — дата/час прибуття
      insert_date — дата вставки запису (момент моніторингу ціни)
      duration    — тривалість у годинах (вже є в CSV, float)
    """
    df = df.copy()
    # Страховка: явно приводим к datetime (на случай если пришли как строки)
    df["departure"] = pd.to_datetime(df["departure"], errors="coerce")
    df["insert_date"] = pd.to_datetime(df["insert_date"], errors="coerce")
    df["days_to_departure"] = (df["departure"] - df["insert_date"]).dt.days
    # duration вже є в годинах — переводимо в хвилини для однаковості
    df["duration_minutes"] = df["duration"] * 60
    df["departure_hour"] = df["departure"].dt.hour
    df["departure_dow"] = df["departure"].dt.dayofweek   # 0=Monday
    df["departure_month"] = df["departure"].dt.month
    return df


def sample_for_modeling(
    df: pd.DataFrame,
    n: int | None = 300_000,
    random_state: int = RANDOM_STATE,
) -> pd.DataFrame:
    """Репрезентативная случайная выборка для моделирования.

    Полный датасет RENFE — десятки млн строк, обучение 5 моделей с
    GridSearch на нём непрактично. Берём случайную подвыборку (по умолчанию
    300k). Для финального прогона можно передать n=None (весь датасет).
    Временной split выполняется уже ПОСЛЕ выборки — по дате `departure`.
    """
    if n is None or n >= len(df):
        return df.copy()
    return df.sample(n=n, random_state=random_state).copy()


def temporal_train_test_split(
    df: pd.DataFrame,
    test_ratio: float = 0.2,
) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Временной split: train — ранние даты, test — поздние (по `departure`)."""
    df_sorted = df.sort_values("departure")
    cut = int(len(df_sorted) * (1 - test_ratio))
    return df_sorted.iloc[:cut].copy(), df_sorted.iloc[cut:].copy()


def build_preprocessor() -> ColumnTransformer:
    """Sklearn ColumnTransformer: StandardScaler (числовые) + OneHotEncoder (категориальные).

    OneHotEncoder уместен, т.к. кардинальность категорий низкая
    (города ≤6, vehicle_type ≤10, class/fare ≤4) — итого ~30-40 столбцов.
    handle_unknown='ignore' защищает от категорий, не встреченных на train.
    """
    numeric_pipe = Pipeline([("scaler", StandardScaler())])
    categorical_pipe = Pipeline([
        ("encoder", OneHotEncoder(handle_unknown="ignore", sparse_output=False))
    ])
    return ColumnTransformer(
        transformers=[
            ("num", numeric_pipe, NUMERIC_COLS),
            ("cat", categorical_pipe, CATEGORICAL_COLS),
        ],
        remainder="drop",
    )
