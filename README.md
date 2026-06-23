# НИРС — Прогнозирование стоимости железнодорожных билетов RENFE

**Дисциплина:** Технологии машинного обучения  
**Тип задачи:** Регрессия (целевая переменная — `price`)  
**Датасет:** [Spanish High-Speed Rail Tickets Pricing (RENFE)](https://www.kaggle.com/datasets/thegurusteam/spanish-high-speed-rail-system-ticket-pricing) — ~7 млн записей, апрель–август 2019

---

## Структура репозитория

```
nirs-renfe-pricing/
├── data/
│   ├── raw/          ← оригинальный CSV с Kaggle (не коммитить)
│   └── processed/    ← обработанные .parquet файлы
├── notebooks/
│   ├── 01_eda.ipynb                 ← EDA, распределения, пропуски, выбросы
│   ├── 02_feature_engineering.ipynb ← кодирование, масштабирование, новые признаки
│   ├── 03_baseline.ipynb            ← базовые модели без подбора гиперпараметров
│   ├── 04_tuning.ipynb              ← GridSearch / RandomizedSearch
│   └── 05_results.ipynb             ← итоговое сравнение и выводы
├── src/
│   ├── preprocessing.py  ← очистка данных, обработка пропусков
│   ├── features.py       ← feature engineering (переиспользуется в Streamlit)
│   └── models.py         ← обучение, метрики, хелперы для GridSearch
├── streamlit_app/
│   ├── app.py            ← основное Streamlit-приложение
│   ├── components/       ← UI-компоненты (графики, таблицы)
│   └── assets/           ← CSS, иконки (3D-corporate стиль)
├── models/               ← сериализованные .pkl / .joblib файлы
├── figures/              ← графики для отчёта (PNG/SVG)
├── report/               ← финальный PDF отчёт
├── CLAUDE.md
├── README.md
└── requirements.txt
```

---

## Быстрый старт

```bash
# 1. Установить зависимости
pip install -r requirements.txt

# 2. Положить датасет в data/raw/
#    Скачать с Kaggle: thegurusteam/spanish-high-speed-rail-system-ticket-pricing
#    Ожидаемый файл: data/raw/renfe.csv

# 3. Запустить Jupyter
jupyter notebook

# 4. Запустить Streamlit-приложение
streamlit run streamlit_app/app.py
```

---

## Модели

| Модель | Тип |
|--------|-----|
| Linear Regression / Ridge | Линейная |
| Decision Tree Regressor | Дерево решений |
| k-Nearest Neighbors | KNN |
| Random Forest Regressor | Ансамбль (бэггинг) |
| XGBoost Regressor | Ансамбль (бустинг) |

---

## Метрики качества

- **MAE** — средняя абсолютная ошибка (интерпретируемость)
- **RMSE** — среднеквадратичная ошибка (чувствительность к выбросам)
- **R²** — коэффициент детерминации (объяснённая дисперсия)
- **MAPE** — средняя абсолютная процентная ошибка (относительная точность)

---

## Особенности датасета

- `NaN` в `price` — **не пропуски**, а распроданные билеты. Исключаются из обучения регрессора.
- Train/test split — **временной** (по `start_date`), не случайный.
- Производный признак: `days_to_departure = start_date − insert_date`.
- Категориальные: `origin`, `destination`, `train_type`, `train_class`, `fare`.

---

## Структура отчёта

1. Постановка задачи и описание предметной области
2. Описание датасета и EDA
3. Подготовка данных и инженерия признаков
4. Корреляционный анализ
5. Выбор и обоснование метрик качества
6. Базовое решение (baseline)
7. Оптимизация моделей
8. Веб-приложение для интерактивной демонстрации
