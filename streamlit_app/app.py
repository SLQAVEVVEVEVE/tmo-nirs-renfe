"""
streamlit_app/app.py
--------------------
Интерактивное приложение для демонстрации модели прогнозирования цен RENFE.
Реализует требование методички (п. 12): изменение гиперпараметра в реальном
времени с переобучением модели и немедленным отображением метрик.

Запуск:  streamlit run streamlit_app/app.py
"""

import sys
from pathlib import Path

# Делаем пакет src/ импортируемым
ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT / "src"))

import numpy as np
import pandas as pd
import streamlit as st
import plotly.express as px
import plotly.graph_objects as go

from sklearn.linear_model import Ridge
from sklearn.tree import DecisionTreeRegressor
from sklearn.neighbors import KNeighborsRegressor
from sklearn.ensemble import RandomForestRegressor
from xgboost import XGBRegressor

from features import (
    build_preprocessor, add_temporal_features, sample_for_modeling,
    temporal_train_test_split, NUMERIC_COLS, CATEGORICAL_COLS, FEATURE_COLS, TARGET,
)
from models import make_pipeline, evaluate
from preprocessing import drop_no_price, basic_clean

RANDOM_STATE = 42
DATA_DIR = ROOT / "data" / "processed"
ASSETS = Path(__file__).parent / "assets"

# ── Конфигурация страницы ─────────────────────────────────────────────────────
st.set_page_config(page_title="RENFE Price Predictor", page_icon="🚄", layout="wide")


def load_css():
    css = ASSETS / "style.css"
    if css.exists():
        st.markdown(f"<style>{css.read_text(encoding='utf-8')}</style>", unsafe_allow_html=True)


# ── Загрузка данных (кэшируется) ──────────────────────────────────────────────
@st.cache_data(show_spinner=True)
def load_data():
    """Грузим train/test из processed; если их нет — собираем из renfe_clean.parquet."""
    train_p, test_p = DATA_DIR / "train.parquet", DATA_DIR / "test.parquet"
    if train_p.exists() and test_p.exists():
        train = pd.read_parquet(train_p)
        test = pd.read_parquet(test_p)
        return train, test, "train.parquet / test.parquet"

    clean_p = DATA_DIR / "renfe_clean.parquet"
    if clean_p.exists():
        df = pd.read_parquet(clean_p)
        if "days_to_departure" not in df.columns:
            df = add_temporal_features(df)
        df = df.dropna(subset=FEATURE_COLS + [TARGET])
        df = sample_for_modeling(df, n=50_000, random_state=RANDOM_STATE)
        train, test = temporal_train_test_split(df, test_ratio=0.2)
        return train, test, "renfe_clean.parquet (выборка)"

    return None, None, None


# ── Сборка модели по выбранным гиперпараметрам ────────────────────────────────
def build_model(name: str, params: dict):
    if name == "Ridge":
        return Ridge(alpha=params["alpha"])
    if name == "Decision Tree":
        return DecisionTreeRegressor(max_depth=params["max_depth"], random_state=RANDOM_STATE)
    if name == "k-NN":
        return KNeighborsRegressor(n_neighbors=params["n_neighbors"], weights=params["weights"], n_jobs=-1)
    if name == "Random Forest":
        return RandomForestRegressor(n_estimators=params["n_estimators"], max_depth=params["max_depth"],
                                     random_state=RANDOM_STATE, n_jobs=-1)
    if name == "XGBoost":
        return XGBRegressor(n_estimators=params["n_estimators"], max_depth=params["max_depth"],
                            learning_rate=params["learning_rate"], subsample=0.8,
                            random_state=RANDOM_STATE, n_jobs=-1, verbosity=0)
    raise ValueError(name)


@st.cache_resource(show_spinner=False)
def train_model(name: str, params_key: tuple, n_train: int):
    """Обучаем конвейер. Кэш по (модель, гиперпараметры, размер train)."""
    params = dict(params_key)
    train, test, _ = load_data()
    train = train.iloc[:n_train]
    X_train, y_train = train[FEATURE_COLS], train[TARGET]
    X_test, y_test = test[FEATURE_COLS], test[TARGET]
    pipe = make_pipeline(build_model(name, params), build_preprocessor())
    pipe.fit(X_train, y_train)
    pred = pipe.predict(X_test)
    metrics = evaluate(y_test.values, pred, name)
    return pipe, metrics, y_test.values, pred


# ══════════════════════════════════════════════════════════════════════════════
load_css()
st.markdown(
    '<div class="hero"><h1>🚄 RENFE — прогнозирование цены билета</h1>'
    '<p>НИРС · Технологии машинного обучения · интерактивная демонстрация модели регрессии</p></div>',
    unsafe_allow_html=True,
)

train, test, source = load_data()
if train is None:
    st.error(
        "Не найдены данные в `data/processed/`. Сначала запустите ноутбуки "
        "`01_eda` и `02_feature_engineering`, чтобы создать `train.parquet`/`test.parquet`.",
        icon="🚫",
    )
    st.stop()

# ── Сайдбар: выбор модели и гиперпараметров ───────────────────────────────────
st.sidebar.header("⚙️ Модель и гиперпараметры")
model_name = st.sidebar.selectbox(
    "Модель", ["Ridge", "Decision Tree", "k-NN", "Random Forest", "XGBoost"], index=3
)

params = {}
if model_name == "Ridge":
    params["alpha"] = st.sidebar.slider("alpha (L2-регуляризация)", 0.01, 100.0, 1.0, 0.01)
elif model_name == "Decision Tree":
    params["max_depth"] = st.sidebar.slider("max_depth", 2, 40, 16, 1)
elif model_name == "k-NN":
    params["n_neighbors"] = st.sidebar.slider("n_neighbors", 1, 50, 10, 1)
    params["weights"] = st.sidebar.selectbox("weights", ["distance", "uniform"])
elif model_name == "Random Forest":
    params["n_estimators"] = st.sidebar.slider("n_estimators", 50, 400, 200, 10)
    params["max_depth"] = st.sidebar.slider("max_depth", 4, 40, 20, 1)
elif model_name == "XGBoost":
    params["n_estimators"] = st.sidebar.slider("n_estimators", 50, 600, 300, 10)
    params["max_depth"] = st.sidebar.slider("max_depth", 2, 12, 6, 1)
    params["learning_rate"] = st.sidebar.slider("learning_rate", 0.01, 0.4, 0.1, 0.01)

max_n = len(train)
n_train = st.sidebar.slider("Размер обучающей выборки", 2000, max_n, min(12000, max_n), 1000)
st.sidebar.caption(f"Источник данных: {source}")
st.sidebar.caption(f"Train: {max_n:,} · Test: {len(test):,}")

# ── Обучение (в реальном времени при изменении гиперпараметров) ───────────────
params_key = tuple(sorted(params.items()))
with st.spinner(f"Обучение модели «{model_name}»…"):
    pipe, metrics, y_true, y_pred = train_model(model_name, params_key, n_train)

# ── Метрики ───────────────────────────────────────────────────────────────────
st.subheader("📊 Качество на тестовой выборке")
c1, c2, c3, c4 = st.columns(4)
c1.metric("MAE", f"{metrics['MAE']:.2f} €")
c2.metric("RMSE", f"{metrics['RMSE']:.2f} €")
c3.metric("R²", f"{metrics['R2']:.3f}")
c4.metric("MAPE", f"{metrics['MAPE']:.1f} %")

# ── Графики ───────────────────────────────────────────────────────────────────
left, right = st.columns(2)
with left:
    st.markdown("**Прогноз против факта**")
    idx = np.random.RandomState(RANDOM_STATE).choice(len(y_true), min(3000, len(y_true)), replace=False)
    fig = px.scatter(x=y_true[idx], y=y_pred[idx], opacity=0.35,
                     labels={"x": "Факт, €", "y": "Прогноз, €"})
    lim = float(max(y_true.max(), y_pred.max()))
    fig.add_trace(go.Scatter(x=[0, lim], y=[0, lim], mode="lines",
                             line=dict(color="#6C2BD9", dash="dash"), showlegend=False))
    fig.update_layout(height=360, margin=dict(l=10, r=10, t=10, b=10),
                      paper_bgcolor="rgba(0,0,0,0)", plot_bgcolor="rgba(255,255,255,0.5)")
    st.plotly_chart(fig, use_container_width=True)

with right:
    st.markdown("**Важность признаков** (если поддерживается)")
    model = pipe.named_steps["model"]
    if hasattr(model, "feature_importances_"):
        names = pipe.named_steps["prep"].get_feature_names_out()
        imp = pd.Series(model.feature_importances_, index=names).sort_values(ascending=False).head(12)
        fig2 = px.bar(x=imp.values[::-1], y=imp.index[::-1], orientation="h",
                      labels={"x": "Важность", "y": ""}, color=imp.values[::-1],
                      color_continuous_scale="Purp")
        fig2.update_layout(height=360, margin=dict(l=10, r=10, t=10, b=10),
                           coloraxis_showscale=False, paper_bgcolor="rgba(0,0,0,0)",
                           plot_bgcolor="rgba(255,255,255,0.5)")
        st.plotly_chart(fig2, use_container_width=True)
    else:
        st.info(f"Модель «{model_name}» не предоставляет важность признаков.")

# ── Форма прогноза для одного билета ──────────────────────────────────────────
st.subheader("🎫 Прогноз цены для конкретного билета")
with st.form("predict"):
    cols = st.columns(3)
    inp = {}
    cat_choices = {c: sorted(train[c].dropna().unique().tolist()) for c in CATEGORICAL_COLS}
    with cols[0]:
        inp["origin"] = st.selectbox("Откуда (origin)", cat_choices["origin"])
        inp["destination"] = st.selectbox("Куда (destination)", cat_choices["destination"])
        inp["vehicle_type"] = st.selectbox("Тип поезда", cat_choices["vehicle_type"])
    with cols[1]:
        inp["vehicle_class"] = st.selectbox("Класс", cat_choices["vehicle_class"])
        inp["fare"] = st.selectbox("Тариф", cat_choices["fare"])
        inp["days_to_departure"] = st.number_input("Дней до отправления", 0, 120, 30)
    with cols[2]:
        inp["duration_minutes"] = st.number_input("Длительность (мин)", 30, 600, 150)
        inp["departure_hour"] = st.slider("Час отправления", 0, 23, 9)
        inp["departure_dow"] = st.selectbox("День недели", list(range(7)),
            format_func=lambda d: ["Пн","Вт","Ср","Чт","Пт","Сб","Вс"][d])
    inp["departure_month"] = st.slider("Месяц", 1, 12, 6)
    submitted = st.form_submit_button("Рассчитать цену")

if submitted:
    row = pd.DataFrame([{c: inp[c] for c in FEATURE_COLS}])
    price = float(pipe.predict(row)[0])
    st.markdown(
        f'<div class="predict-card"><span class="badge">{model_name}</span>'
        f'<div>Прогнозируемая стоимость билета</div>'
        f'<div class="big">{price:.2f} €</div></div>',
        unsafe_allow_html=True,
    )

st.divider()
st.caption("Модель переобучается автоматически при изменении гиперпараметров в боковой панели.")
