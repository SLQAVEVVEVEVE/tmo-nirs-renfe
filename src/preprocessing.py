"""
preprocessing.py
----------------
Завантаження та первинна очистка датасету RENFE.
Використовується з ноутбуків та Streamlit-застосунку.
"""

import pandas as pd
import numpy as np
from pathlib import Path

RAW_PATH = Path(__file__).parent.parent / "data" / "raw" / "renfe.csv"
PROCESSED_PATH = Path(__file__).parent.parent / "data" / "processed"


def load_raw(path: Path = RAW_PATH) -> pd.DataFrame:
    """Завантажити оригінальний CSV."""
    df = pd.read_csv(path, parse_dates=["insert_date", "departure", "arrival"])
    return df


def drop_no_price(df: pd.DataFrame) -> pd.DataFrame:
    """Видалити рядки без ціни (розпродані місця — не пропуски)."""
    return df.dropna(subset=["price"]).copy()


DATE_COLS = ["insert_date", "departure", "arrival"]


def basic_clean(df: pd.DataFrame) -> pd.DataFrame:
    """Базова очистка: видалення дублікатів, нормалізація назв.

    Явно приводим дату-колонки к datetime ПЕРЕД нормализацией строк —
    на полном датасете pandas иногда оставляет их как object, что ломает
    последующее вычитание Timestamp - str.
    """
    df = df.drop_duplicates().copy()
    # Гарантируем datetime для дат независимо от того, как был загружен CSV
    for col in DATE_COLS:
        if col in df.columns:
            df[col] = pd.to_datetime(df[col], errors="coerce")
    # Применяем strip/upper только к настоящим строковым колонкам
    str_cols = [
        c for c in df.select_dtypes("object").columns
        if not pd.api.types.is_datetime64_any_dtype(df[c])
    ]
    df[str_cols] = df[str_cols].apply(lambda s: s.str.strip().str.upper())
    return df


def run_pipeline(path: Path = RAW_PATH) -> pd.DataFrame:
    """Повний пайплайн попередньої обробки."""
    df = load_raw(path)
    df = drop_no_price(df)
    df = basic_clean(df)
    return df


if __name__ == "__main__":
    df = run_pipeline()
    out = PROCESSED_PATH / "renfe_clean.parquet"
    PROCESSED_PATH.mkdir(parents=True, exist_ok=True)
    df.to_parquet(out, index=False)
    print(f"Saved {len(df):,} rows → {out}")
