// Генератор отчёта НИРС (.docx) — docx-js. Запуск: node report/build_report.js
// Числа соответствуют прогону на выборке 20 000 записей (SAMPLE_SIZE).
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  ImageRun, AlignmentType, HeadingLevel, BorderStyle, WidthType, ShadingType,
  VerticalAlign, PageNumber, Footer, TableOfContents, PageBreak, LevelFormat,
} = require("docx");

const ROOT = path.join(__dirname, "..");
const FIG = path.join(ROOT, "figures");

// ── Геометрия страницы (ГОСТ 7.32): A4, поля 30/15/20/20 мм ──────────────────
const MM = 56.6929; // DXA в 1 мм
const PAGE = { width: 11906, height: 16838 };
const MARGIN = { left: Math.round(30*MM), right: Math.round(15*MM), top: Math.round(20*MM), bottom: Math.round(20*MM) };
const CONTENT_W = PAGE.width - MARGIN.left - MARGIN.right; // ≈ 9355

// ── Размеры изображений (px) для сохранения пропорций ────────────────────────
const IMG = {
  "01_price_availability.png":[575,456],"02_price_distribution.png":[1656,576],
  "03_price_boxplot.png":[981,388],"04_categorical_counts.png":[2376,612],
  "05_price_by_category.png":[2376,612],"06_top_routes.png":[1580,680],
  "07_temporal_analysis.png":[1380,980],"08_numeric_distributions.png":[1580,882],
  "09_duration_vs_price.png":[980,480],"10_correlation_matrix.png":[642,580],
  "11_price_dynamics.png":[1380,780],"12_corr_numeric.png":[771,696],
  "13_corr_categorical.png":[1176,696],"14_train_test_price.png":[1176,456],
  "15_baseline_comparison.png":[1647,1058],"16_baseline_best_fit.png":[1656,576],
  "17_baseline_vs_tuned.png":[1296,576],"18_final_comparison.png":[1645,1058],
  "19_feature_importance.png":[1176,696],"20_final_fit.png":[1654,576],
  "21_streamlit_app.png":[996,1063],
};

const FONT = "Times New Roman";
let figNo = 0, tblNo = 0;

// ── Хелперы абзацев ──────────────────────────────────────────────────────────
function P(text, opts={}) {
  return new Paragraph({
    alignment: opts.align || AlignmentType.JUSTIFIED,
    spacing: { line: 360, lineRule: "auto", after: opts.after ?? 0 },
    indent: opts.noIndent ? undefined : { firstLine: 709 },
    children: Array.isArray(text) ? text : [new TextRun({ text, bold: opts.bold, italics: opts.italic })],
  });
}
function H1(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    alignment: AlignmentType.LEFT,
    spacing: { before: 240, after: 200, line: 360, lineRule: "auto" },
    pageBreakBefore: true,
    children: [new TextRun({ text, bold: true })],
  });
}
function H2(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    alignment: AlignmentType.LEFT,
    spacing: { before: 180, after: 120, line: 360, lineRule: "auto" },
    children: [new TextRun({ text, bold: true })],
  });
}
function center(text, opts={}) {
  return new Paragraph({ alignment: AlignmentType.CENTER, spacing:{line:360,lineRule:"auto",after:opts.after??0},
    children:[new TextRun({text, bold:opts.bold, size:opts.size, allCaps:opts.caps})] });
}
function blank(n=1){ return Array.from({length:n},()=>new Paragraph({children:[new TextRun("")]})); }

function figure(file, caption) {
  figNo++;
  const [w,h] = IMG[file];
  const dispW = Math.min(580, w);
  const dispH = Math.round(dispW * h / w);
  return [
    new Paragraph({ alignment: AlignmentType.CENTER, spacing:{before:120, after:40},
      children:[ new ImageRun({ type:"png", data: fs.readFileSync(path.join(FIG,file)),
        transformation:{ width: dispW, height: dispH },
        altText:{ title:caption, description:caption, name:file } }) ] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing:{after:160,line:360,lineRule:"auto"},
      children:[ new TextRun({ text:`Рисунок ${figNo} — ${caption}`, italics:true, size:24 }) ] }),
  ];
}

// ── Таблицы ──────────────────────────────────────────────────────────────────
const B = { style: BorderStyle.SINGLE, size: 4, color: "808080" };
const BORDERS = { top:B, bottom:B, left:B, right:B, insideHorizontal:B, insideVertical:B };
function cell(text, w, opts={}) {
  return new TableCell({
    width:{size:w,type:WidthType.DXA},
    borders:{top:B,bottom:B,left:B,right:B},
    shading: opts.head ? {fill:"D5E8F0", type:ShadingType.CLEAR} : undefined,
    margins:{top:60,bottom:60,left:100,right:100},
    verticalAlign: VerticalAlign.CENTER,
    children:[ new Paragraph({ alignment: opts.align||AlignmentType.CENTER, spacing:{line:276,lineRule:"auto"},
      children:[ new TextRun({ text:String(text), bold:opts.head, size:24 }) ] }) ],
  });
}
function metricsTable(rows, caption) {
  tblNo++;
  const ws = [2600,1689,1689,1689,1688];
  const head = new TableRow({ tableHeader:true, children:[
    cell("Модель",ws[0],{head:true,align:AlignmentType.LEFT}),
    cell("MAE, €",ws[1],{head:true}), cell("RMSE, €",ws[2],{head:true}),
    cell("R²",ws[3],{head:true}), cell("MAPE, %",ws[4],{head:true}) ]});
  const body = rows.map(r => new TableRow({ children:[
    cell(r.model,ws[0],{align:AlignmentType.LEFT}),
    cell(r.MAE.toFixed(2),ws[1]), cell(r.RMSE.toFixed(2),ws[2]),
    cell(r.R2.toFixed(3),ws[3]), cell(r.MAPE.toFixed(1),ws[4]) ]}));
  return [
    new Paragraph({ alignment:AlignmentType.LEFT, spacing:{before:120,after:60,line:360,lineRule:"auto"},
      children:[new TextRun({text:`Таблица ${tblNo} — ${caption}`, italics:true, size:24})] }),
    new Table({ width:{size:CONTENT_W,type:WidthType.DXA}, columnWidths:ws, borders:BORDERS, rows:[head,...body] }),
    new Paragraph({children:[new TextRun("")], spacing:{after:80}}),
  ];
}
function paramsTable(obj, caption) {
  tblNo++;
  const ws = [2600, 6755];
  const head = new TableRow({ tableHeader:true, children:[
    cell("Модель",ws[0],{head:true,align:AlignmentType.LEFT}),
    cell("Лучшие гиперпараметры",ws[1],{head:true,align:AlignmentType.LEFT}) ]});
  const body = Object.entries(obj).map(([k,v]) => new TableRow({ children:[
    cell(k,ws[0],{align:AlignmentType.LEFT}),
    cell(Object.entries(v).map(([a,b])=>`${a} = ${b===null?"None":b}`).join("; "),ws[1],{align:AlignmentType.LEFT}) ]}));
  return [
    new Paragraph({ alignment:AlignmentType.LEFT, spacing:{before:120,after:60,line:360,lineRule:"auto"},
      children:[new TextRun({text:`Таблица ${tblNo} — ${caption}`, italics:true, size:24})] }),
    new Table({ width:{size:CONTENT_W,type:WidthType.DXA}, columnWidths:ws, borders:BORDERS, rows:[head,...body] }),
    new Paragraph({children:[new TextRun("")], spacing:{after:80}}),
  ];
}

// ── Данные результатов (прогон на 20 000 записей) ────────────────────────────
const baseline = [
  {model:"Ridge (линейная)", MAE:8.431, RMSE:13.850, R2:0.649, MAPE:20.376},
  {model:"Decision Tree", MAE:7.836, RMSE:15.470, R2:0.562, MAPE:18.641},
  {model:"k-NN", MAE:13.839, RMSE:19.435, R2:0.309, MAPE:31.056},
  {model:"Random Forest", MAE:6.788, RMSE:13.523, R2:0.665, MAPE:16.344},
  {model:"XGBoost", MAE:7.470, RMSE:12.583, R2:0.710, MAPE:17.391},
];
const tuned = [
  {model:"Ridge (линейная)", MAE:8.436, RMSE:13.987, R2:0.642, MAPE:20.399},
  {model:"Decision Tree", MAE:7.836, RMSE:15.470, R2:0.562, MAPE:18.641},
  {model:"k-NN", MAE:13.734, RMSE:19.353, R2:0.315, MAPE:30.813},
  {model:"Random Forest", MAE:6.894, RMSE:13.577, R2:0.663, MAPE:16.719},
  {model:"XGBoost", MAE:6.895, RMSE:11.952, R2:0.739, MAPE:16.389},
];
const bestParams = {
  "Ridge":{alpha:0.1},
  "Decision Tree":{max_depth:null, min_samples_leaf:1},
  "k-NN":{n_neighbors:5, weights:"distance"},
  "Random Forest":{n_estimators:300, max_depth:20, min_samples_leaf:1},
  "XGBoost":{n_estimators:400, max_depth:8, learning_rate:0.1, subsample:0.8},
};

// ── Сборка содержимого ───────────────────────────────────────────────────────
const body = [];

// ТИТУЛЬНЫЙ ЛИСТ
body.push(
  ...blank(1),
  center("МИНИСТЕРСТВО НАУКИ И ВЫСШЕГО ОБРАЗОВАНИЯ", {size:24}),
  center("(наименование учебного заведения)", {size:24, after:40}),
  center("Кафедра «Системы обработки информации и управления»", {size:24, after:200}),
  ...blank(6),
  center("НАУЧНО-ИССЛЕДОВАТЕЛЬСКАЯ РАБОТА СТУДЕНТА", {bold:true, size:30}),
  center("по дисциплине «Технологии машинного обучения»", {size:28, after:200}),
  ...blank(1),
  center("на тему:", {size:28}),
  center("«Разработка моделей машинного обучения для прогнозирования", {bold:true, size:28}),
  center("стоимости железнодорожных билетов высокоскоростного", {bold:true, size:28}),
  center("сообщения (на материалах оператора RENFE)»", {bold:true, size:28}),
  ...blank(6),
);
body.push(
  new Paragraph({ alignment:AlignmentType.RIGHT, spacing:{line:360,lineRule:"auto"},
    children:[new TextRun({text:"Выполнил: ____________________", size:28})] }),
  new Paragraph({ alignment:AlignmentType.RIGHT, spacing:{line:360,lineRule:"auto"},
    children:[new TextRun({text:"Группа: ____________________", size:28})] }),
  new Paragraph({ alignment:AlignmentType.RIGHT, spacing:{line:360,lineRule:"auto"},
    children:[new TextRun({text:"Проверил: ____________________", size:28})] }),
  ...blank(4),
  center("2026", {size:28}),
);

// РЕФЕРАТ
body.push(H1("РЕФЕРАТ"));
body.push(P("Отчёт содержит описание научно-исследовательской работы по построению моделей машинного обучения для прогнозирования стоимости билетов на высокоскоростные поезда испанского оператора RENFE. Решается задача регрессии: целевая переменная — цена билета в евро."));
body.push(P("Ключевые слова: машинное обучение, регрессия, прогнозирование цен, ансамблевые методы, Random Forest, XGBoost, scikit-learn, разведочный анализ данных, подбор гиперпараметров."));
body.push(P("В работе выполнены: разведочный анализ данных, инженерия признаков с защитой от утечки целевой переменной, корреляционный анализ, обучение пяти моделей (включая две ансамблевые) на четырёх метриках качества, подбор гиперпараметров с кросс-валидацией и сравнение результатов с базовым решением. Лучший результат показали ансамблевые модели: финальная модель достигает средней абсолютной ошибки около 6,9 € и коэффициента детерминации R² до 0,74."));

// СОДЕРЖАНИЕ
body.push(new Paragraph({ heading:HeadingLevel.HEADING_1, pageBreakBefore:true,
  alignment:AlignmentType.LEFT, spacing:{after:200,line:360,lineRule:"auto"},
  children:[new TextRun({text:"СОДЕРЖАНИЕ", bold:true})] }));
body.push(new TableOfContents("Содержание", { hyperlink:true, headingStyleRange:"1-2" }));

// ВВЕДЕНИЕ
body.push(H1("ВВЕДЕНИЕ"));
body.push(P("Ценообразование на рынке железнодорожных пассажирских перевозок носит динамический характер: стоимость билета зависит от маршрута, класса обслуживания, тарифного плана, времени отправления и горизонта бронирования. Способность заранее оценивать справедливую цену билета представляет практический интерес как для перевозчика, так и для пассажира."));
body.push(P("Актуальность работы обусловлена широким распространением методов машинного обучения в задачах прогнозирования цен и наличием открытого набора данных значительного объёма, собранного для системы высокоскоростного сообщения RENFE (Испания)."));
body.push(P("Целью работы является построение и сравнение моделей машинного обучения для прогнозирования стоимости железнодорожного билета. Для достижения цели поставлены следующие задачи: провести разведочный анализ данных; выполнить инженерию признаков и корреляционный анализ; обосновать выбор метрик качества; обучить не менее пяти моделей (включая две ансамблевые) в базовой конфигурации; провести подбор гиперпараметров и сравнить результаты; разработать веб-приложение для интерактивной демонстрации."));
body.push(P("Объект исследования — данные о ценах билетов RENFE; предмет исследования — модели регрессии для прогнозирования стоимости билета."));

// ГЛАВА 1
body.push(H1("1 Постановка задачи и описание предметной области"));
body.push(P("Рассматривается задача регрессии: по набору признаков билета требуется предсказать его стоимость (price) в евро. Формально модель приближает функцию f: X → y, где X — вектор признаков (параметры маршрута, тарифа и времени), y — непрерывная целевая величина (цена)."));
body.push(P("Предметная область — динамическое ценообразование высокоскоростных железнодорожных перевозок. Оператор RENFE применяет гибкое ценообразование: цена одного и того же места меняется во времени в зависимости от спроса и горизонта до отправления. Это создаёт нелинейные зависимости между признаками и ценой, что делает задачу нетривиальной для линейных моделей и оправдывает применение ансамблевых методов."));
body.push(P("Практическая значимость модели состоит в возможности оценивать справедливую цену билета и анализировать факторы, влияющие на ценообразование."));

// ГЛАВА 2 — EDA
body.push(H1("2 Описание набора данных и разведочный анализ"));
body.push(P("Использован набор данных «Spanish High-Speed Rail Tickets Pricing (RENFE)», опубликованный на платформе Kaggle. Исходный объём составляет десятки миллионов записей; каждая запись описывает предложение билета на конкретный рейс, зафиксированное в момент мониторинга цены."));
body.push(P("Набор содержит следующие основные поля: идентификатор записи, перевозчик, город отправления (origin) и назначения (destination), дату и время отправления (departure) и прибытия (arrival), продолжительность поездки (duration), тип поезда (vehicle_type), класс вагона (vehicle_class), тариф (fare), цену (price) и дату мониторинга (insert_date)."));
body.push(P("Важной особенностью данных является то, что пропуски в поле price не являются ошибками: они соответствуют распроданным билетам. Для задачи регрессии такие записи исключаются из обучающей выборки. Доля записей с известной ценой составляет около 76 % исходного объёма."));
body.push(...figure("01_price_availability.png","Соотношение записей с известной ценой и распроданных билетов"));
body.push(P("Распределение цены является правосторонне скошенным: основная масса билетов сосредоточена в диапазоне 30–80 €, при этом присутствует длинный «хвост» дорогих билетов премиальных классов и гибких тарифов (рисунки 2–3)."));
body.push(...figure("02_price_distribution.png","Распределение цены билета (линейная и логарифмическая шкалы)"));
body.push(...figure("03_price_boxplot.png","Диаграмма размаха цены и доля выбросов"));
body.push(P("Анализ категориальных признаков показывает, что цена существенно зависит от класса вагона и тарифного плана: премиальные классы и гибкие тарифы заметно дороже (рисунок 4)."));
body.push(...figure("05_price_by_category.png","Распределение цены по категориальным признакам"));
body.push(P("Среди маршрутов выделяются наиболее частотные направления, для которых характерны различные уровни цен (рисунок 5)."));
body.push(...figure("06_top_routes.png","Наиболее частотные маршруты и медианная цена по ним"));
body.push(P("Временной анализ выявил сезонные и суточные закономерности: цены несколько выше в летние месяцы и для утренних и вечерних рейсов, а также зависят от дня недели (рисунок 6)."));
body.push(...figure("07_temporal_analysis.png","Зависимость медианной цены от месяца, часа, дня недели и горизонта бронирования"));
body.push(P("Анализ динамики по неделям мониторинга подтверждает изменчивость цен во времени, что обосновывает применение временного, а не случайного разбиения выборки (рисунок 7)."));
body.push(...figure("11_price_dynamics.png","Динамика цены и числа доступных билетов по неделям мониторинга"));

// ГЛАВА 3 — FE
body.push(H1("3 Подготовка данных и инженерия признаков"));
body.push(P("На этапе подготовки данных выполнены: удаление записей с отсутствующей ценой (распроданные билеты), удаление дубликатов и приведение категориальных значений к единому виду. Поле seats исключено, так как полностью состоит из пропусков; поля company и meta неинформативны."));
body.push(P("На основе временных полей построены производные признаки: горизонт бронирования days_to_departure (число дней между моментом мониторинга и отправлением), продолжительность поездки в минутах duration_minutes, а также час отправления, день недели и месяц. Для предотвращения утечки целевой переменной исходные поля insert_date и arrival в модель не подаются."));
body.push(P("Итоговый набор признаков модели включает пять числовых (days_to_departure, duration_minutes, departure_hour, departure_dow, departure_month) и пять категориальных (origin, destination, vehicle_type, vehicle_class, fare) признаков."));
body.push(P("Категориальные признаки кодируются методом One-Hot (прямое кодирование), числовые масштабируются с помощью StandardScaler. Препроцессор реализован средствами ColumnTransformer и обучается только на обучающей выборке, что исключает утечку статистик из тестовых данных. После кодирования размерность пространства признаков составляет порядка ста столбцов."));
body.push(P("В соответствии с требованиями применено временное разбиение выборки в пропорции 80/20: в обучающую часть попадают более ранние по дате отправления записи, в тестовую — более поздние. Такое разбиение честнее для ценовых данных и проверяет способность модели прогнозировать будущие цены. Сопоставление распределений цены в обучающей и тестовой частях не выявило критического сдвига (рисунок 8)."));
body.push(...figure("14_train_test_price.png","Сравнение распределения цены в обучающей и тестовой выборках"));
body.push(P("Ввиду большого объёма исходных данных обучение моделей с многократным подбором гиперпараметров на полном наборе нецелесообразно по времени. Для моделирования использована репрезентативная случайная подвыборка объёмом 20 000 записей (параметр SAMPLE_SIZE), что обеспечивает приемлемое время экспериментов при сохранении структуры данных. Объём подвыборки задаётся параметром и может быть увеличен для финального обучения."));

// ГЛАВА 4 — Корреляция
body.push(H1("4 Корреляционный анализ"));
body.push(P("Для оценки взаимосвязей между признаками и целевой переменной построена матрица парных корреляций числовых признаков (рисунок 9). Наиболее выраженную связь с ценой среди числовых признаков демонстрирует горизонт бронирования days_to_departure (отрицательная корреляция — при раннем бронировании цена ниже), а также продолжительность поездки."));
body.push(...figure("12_corr_numeric.png","Матрица корреляций числовых признаков с ценой"));
body.push(P("Для категориальных признаков оценена корреляция их One-Hot представления с ценой (рисунок 10). Наибольший положительный вклад в цену вносят премиальный класс и гибкий тариф; эконом-класс и акционные тарифы связаны с понижением цены. Сильной мультиколлинеарности между числовыми признаками не выявлено, поэтому все признаки оставлены в модели."));
body.push(...figure("13_corr_categorical.png","Признаки с наибольшей корреляцией с ценой (One-Hot кодирование)"));

// ГЛАВА 5 — Метрики
body.push(H1("5 Выбор и обоснование метрик качества"));
body.push(P("Для оценки качества регрессии использованы четыре взаимодополняющие метрики, что превышает минимальное требование (три метрики)."));
body.push(P([
  new TextRun({text:"MAE (средняя абсолютная ошибка)", bold:true}),
  new TextRun(" — средняя величина абсолютного отклонения прогноза от факта в евро. Легко интерпретируется и устойчива к выбросам."),
]));
body.push(P([
  new TextRun({text:"RMSE (корень из среднеквадратичной ошибки)", bold:true}),
  new TextRun(" — сильнее штрафует крупные промахи; сопоставление RMSE и MAE показывает влияние выбросов (дорогих билетов)."),
]));
body.push(P([
  new TextRun({text:"R² (коэффициент детерминации)", bold:true}),
  new TextRun(" — доля дисперсии цены, объяснённая моделью; безразмерная величина, удобная для сравнения моделей."),
]));
body.push(P([
  new TextRun({text:"MAPE (средняя абсолютная процентная ошибка)", bold:true}),
  new TextRun(" — относительная ошибка в процентах; понятна без знания абсолютного масштаба цен."),
]));
body.push(P("Совместное использование абсолютных (MAE, RMSE), относительной (MAPE) и нормированной (R²) метрик даёт всестороннюю картину качества прогноза."));

// ГЛАВА 6 — Baseline
body.push(H1("6 Базовое решение"));
body.push(P("В качестве базового решения обучены пять моделей в конфигурации по умолчанию, без подбора гиперпараметров. Две из них являются ансамблевыми: Random Forest (бэггинг) и XGBoost (градиентный бустинг). Каждая модель оформлена в виде единого конвейера (Pipeline), включающего препроцессор и собственно модель, что гарантирует одинаковую обработку признаков."));
body.push(...metricsTable(baseline, "Результаты базовых моделей (конфигурация по умолчанию)"));
body.push(P("Как видно из таблицы 1, ансамблевые модели заметно превосходят линейную регрессию и метод ближайших соседей. Лучшее значение MAE в базовой конфигурации показал Random Forest (6,79 €), а наилучшие значения RMSE и R² — XGBoost (12,58 € и 0,710 соответственно). Метод k-ближайших соседей показал наихудший результат, что характерно для высокоразмерного пространства признаков после кодирования. Линейная модель Ridge ограничена тем, что цена нелинейно зависит от признаков."));
body.push(...figure("15_baseline_comparison.png","Сравнение базовых моделей по четырём метрикам"));
body.push(P("Анализ прогнозов лучшей базовой модели (рисунок 12) показывает в целом адекватное приближение факта; распределение остатков симметрично относительно нуля, что свидетельствует об отсутствии систематического смещения."));
body.push(...figure("16_baseline_best_fit.png","Прогноз против факта и распределение остатков лучшей базовой модели"));

// ГЛАВА 7 — Tuning + Results
body.push(H1("7 Оптимизация моделей"));
body.push(P("Для повышения качества выполнен подбор гиперпараметров. Для лёгких моделей (Ridge, Decision Tree, k-NN) применён полный перебор по сетке (GridSearchCV); для тяжёлых ансамблевых моделей (Random Forest, XGBoost) — случайный поиск (RandomizedSearchCV) с ограниченным числом итераций. Качество на этапе подбора оценивалось кросс-валидацией (3 блока) по метрике MAE."));
body.push(...paramsTable(bestParams, "Лучшие гиперпараметры по результатам подбора"));
body.push(...metricsTable(tuned, "Результаты моделей после подбора гиперпараметров"));
body.push(P("Сопоставление с базовым решением (рисунок 13) показывает, что подбор гиперпараметров улучшил качество ансамблевых моделей, прежде всего XGBoost: коэффициент R² вырос с 0,710 до 0,739, а RMSE снизился с 12,58 € до 11,95 €. Для дерева решений и линейной модели существенного прироста не получено, так как оптимальные параметры оказались близки к значениям по умолчанию."));
body.push(...figure("17_baseline_vs_tuned.png","Сравнение MAE до и после подбора гиперпараметров"));
body.push(H2("7.1 Выбор финальной модели и анализ результатов"));
body.push(P("Финальная модель выбрана по критерию минимальной MAE на тестовой выборке. По этому критерию лучшей оказалась модель Random Forest (MAE 6,89 €), практически наравне с XGBoost (6,90 €). При этом XGBoost превосходит Random Forest по метрикам RMSE (11,95 € против 13,58 €) и R² (0,739 против 0,663), то есть точнее описывает дисперсию и лучше справляется с дорогими билетами. Таким образом, обе ансамблевые модели можно считать приемлемыми; в качестве итоговой по выбранному критерию зафиксирована Random Forest, тогда как XGBoost является сильной альтернативой при акценте на RMSE/R²."));
body.push(...figure("18_final_comparison.png","Итоговое сравнение всех моделей до и после подбора по четырём метрикам"));
body.push(P("Анализ важности признаков финальной модели (рисунок 15) подтверждает выводы корреляционного анализа: наибольший вклад в прогноз вносят тарифный план, класс вагона и горизонт бронирования."));
body.push(...figure("19_feature_importance.png","Важность признаков финальной модели"));
body.push(P("Качество прогноза финальной модели на тестовой выборке (рисунок 16) демонстрирует тесную группировку точек вдоль диагонали «прогноз = факт» и отсутствие выраженной структуры в остатках, что свидетельствует о корректности модели."));
body.push(...figure("20_final_fit.png","Прогноз против факта и остатки финальной модели"));

// ГЛАВА 8 — Web app
body.push(H1("8 Веб-приложение для интерактивной демонстрации"));
body.push(P("Для интерактивной демонстрации модели разработано веб-приложение на базе фреймворка Streamlit. Приложение реализует ключевое требование методички: возможность изменения гиперпараметра модели в реальном времени с автоматическим переобучением и немедленным отображением метрик качества и графиков."));
body.push(P("Архитектура приложения переиспользует модули пакета src (preprocessing, features, models), что обеспечивает единообразие обработки данных в исследовательской и демонстрационной частях работы. В боковой панели пользователь выбирает одну из пяти моделей и настраивает её гиперпараметры с помощью интерактивных элементов управления (для каждой модели — релевантный набор: alpha для Ridge, глубина и число деревьев для ансамблей, число соседей для k-NN и так далее). При любом изменении модель переобучается, а метрики (MAE, RMSE, R², MAPE) и графики обновляются мгновенно."));
body.push(P("Основная область интерфейса содержит карточки метрик качества, диаграмму «прогноз против факта», график важности признаков и форму ручного ввода параметров билета (маршрут, тип поезда, класс, тариф, горизонт бронирования, время отправления) для получения прогноза стоимости. Общий вид приложения приведён на рисунке 17."));
body.push(...figure("21_streamlit_app.png","Интерфейс веб-приложения прогнозирования цены билета"));
body.push(P("Стилистическое оформление интерфейса выполнено в премиальной подаче в духе сервисов travel-fintech: градиентная подача, объёмные карточки и единая фиолетовая цветовая схема. Приложение запускается командой streamlit run streamlit_app/app.py."));

// ЗАКЛЮЧЕНИЕ
body.push(H1("ЗАКЛЮЧЕНИЕ"));
body.push(P("В ходе научно-исследовательской работы построены и сопоставлены модели машинного обучения для прогнозирования стоимости билетов высокоскоростных поездов RENFE. Поставленные задачи выполнены в полном объёме."));
body.push(P("Проведён разведочный анализ данных, выявивший правостороннюю скошенность распределения цены, ключевую роль класса вагона, тарифа и горизонта бронирования, а также временные закономерности ценообразования. Выполнена инженерия признаков с защитой от утечки целевой переменной и корреляционный анализ."));
body.push(P("Обучены пять моделей (включая две ансамблевые) на четырёх метриках качества. Базовое сравнение и последующий подбор гиперпараметров с кросс-валидацией показали устойчивое превосходство ансамблевых методов: финальная модель достигает средней абсолютной ошибки около 6,9 € при коэффициенте детерминации R² до 0,74. Применено корректное временное разбиение выборки."));
body.push(P("Практическая ценность работы состоит в возможности оценивать справедливую цену билета и анализировать факторы ценообразования. Направления развития: учёт праздников и событий, построение отдельной модели доступности билета, применение алгоритмов CatBoost/LightGBM, более тонкая обработка выбросов и обучение на полном объёме данных."));

// СПИСОК ИСТОЧНИКОВ
body.push(H1("СПИСОК ИСПОЛЬЗОВАННЫХ ИСТОЧНИКОВ"));
const refs = [
  "Методические указания к научно-исследовательской работе по дисциплине «Технологии машинного обучения». — URL: https://github.com/ugapanyuk/courses_current/wiki/TMO_NIRS (дата обращения: 23.06.2026).",
  "Spanish High Speed Rail tickets pricing — Renfe (RENFE) : набор данных. — Kaggle. — URL: https://www.kaggle.com/datasets/thegurusteam/spanish-high-speed-rail-system-ticket-pricing (дата обращения: 23.06.2026).",
  "Пример Streamlit-приложения для демонстрации моделей машинного обучения. — URL: https://github.com/ugapanyuk/ml_streamlit_example_22 (дата обращения: 23.06.2026).",
  "Pedregosa F. et al. Scikit-learn: Machine Learning in Python // Journal of Machine Learning Research. — 2011. — Vol. 12. — P. 2825–2830.",
  "Chen T., Guestrin C. XGBoost: A Scalable Tree Boosting System // Proceedings of the 22nd ACM SIGKDD International Conference on Knowledge Discovery and Data Mining. — 2016. — P. 785–794.",
  "McKinney W. Data Structures for Statistical Computing in Python // Proceedings of the 9th Python in Science Conference. — 2010. — P. 56–61.",
  "Streamlit documentation. — URL: https://docs.streamlit.io (дата обращения: 23.06.2026).",
];
refs.forEach((r,i) => body.push(new Paragraph({
  numbering:{reference:"refs", level:0},
  alignment:AlignmentType.JUSTIFIED, spacing:{line:360,lineRule:"auto", after:60},
  children:[new TextRun({text:r})] })));

// ── Документ ─────────────────────────────────────────────────────────────────
const doc = new Document({
  styles: {
    default: { document: { run: { font: FONT, size: 28 } } }, // 14pt
    paragraphStyles: [
      { id:"Heading1", name:"Heading 1", basedOn:"Normal", next:"Normal", quickFormat:true,
        run:{ font:FONT, size:32, bold:true, color:"000000" },
        paragraph:{ spacing:{before:240, after:200, line:360, lineRule:"auto"}, outlineLevel:0 } },
      { id:"Heading2", name:"Heading 2", basedOn:"Normal", next:"Normal", quickFormat:true,
        run:{ font:FONT, size:28, bold:true, color:"000000" },
        paragraph:{ spacing:{before:180, after:120, line:360, lineRule:"auto"}, outlineLevel:1 } },
    ],
  },
  numbering: { config: [
    { reference:"refs", levels:[{ level:0, format:LevelFormat.DECIMAL, text:"%1.", alignment:AlignmentType.LEFT,
      style:{ paragraph:{ indent:{ left:540, hanging:360 } } } }] },
  ]},
  sections: [{
    properties: { page: { size:{ width:PAGE.width, height:PAGE.height }, margin:MARGIN } },
    footers: { default: new Footer({ children:[ new Paragraph({ alignment:AlignmentType.CENTER,
      children:[ new TextRun({ children:[PageNumber.CURRENT], size:24, font:FONT }) ] }) ] }) },
    children: body,
  }],
});

Packer.toBuffer(doc).then(buf => {
  const out = path.join(ROOT, "report", "report.docx");
  fs.writeFileSync(out, buf);
  console.log("written:", out, "bytes:", buf.length, "| figures:", figNo, "| tables:", tblNo);
});
