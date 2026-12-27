# «Диссонанс Analytics» — дизайн MVP

Дата: 2026-12-26. Статус: согласовано с пользователем.

## 1. Цель

Локальное веб-приложение для собственника оптовой/дистрибьюторской компании: показывает реальную прибыльность SKU после распределения склада, сборки, доставки, комиссий и возвратов, объясняет цифру и даёт сценарии «что если».

Первый сегмент: опт/дистрибуция, свой склад, 2–8 тыс. SKU, 1С:УТ/УНФ, выручка 150–800 млн ₽/год. Покупатель — собственник/CEO.

Первый коммерческий продукт — аудит за 49 000 ₽ на 3 недели. Этот MVP — витрина и рабочий инструмент для такого аудита, а не полноценный многопользовательский SaaS.

## 2. Границы MVP

### Входит

- Локальный запуск на Windows: Next.js 16 + React 19 + TypeScript + Tailwind v4; Python-движок для расчёта и Excel.
- Один рабочий стол без логина: активный аудит хранится в `data/audit-current.json`.
- Демо-набор «ООО «Вектор», III квартал 2026» на 36 SKU, загружается сразу.
- Загрузка своего Excel по шаблону: листы `Инструкция`, `Параметры`, `Продажи`, `Расходы`.
- Экран «Обзор», «Товары», «Карточка SKU», «Сценарии», «Отчёт», «Данные».
- Печатный отчёт (кнопка «Скачать PDF» вызывает печать браузера).
- Сценарии: цена, закупка, доставка, исключение выбранных SKU. Без прогноза спроса.
- Дизайн в стиле приложения «Соберёмся»: одна тема `clean-blue`, Onest, синий акцент, крупные скругления, карточки, капсулы, кольцо достоверности данных, мобильная нижняя навигация.

### Не входит

- Авторизация, роли, оплата, онлайн-хостинг.
- Интеграции с 1С/МойСклад, банками, ОФД.
- Бухгалтерия, склад, CRM, BI-конструктор.
- AI-чат, алерты, дайджесты, мультипериодное сравнение.
- Прогноз эластичности спроса и автоматическое изменение ассортимента.

## 3. Расчёт

Три слоя:

1. `revenue` (выручка нетто) = `gross_revenue - discount - returns_amount`.
2. `grossProfit = revenue - cogs_total`; `grossMargin = grossProfit / revenue`.
3. `variableCosts = packaging_cost + pick_pack_min * minute_cost + delivery_cost + commission_amount + return_processing_cost + other_variable_cost`.
4. `contributionProfit = grossProfit - variableCosts`; маржа аналогично.
5. Распределяемые пулы: пул с `driver=area_days` распределяется по `area_days`, пул с `driver=pick_pack_min` — по минутам; пул с `driver=unallocated` не распределяется на SKU.
   - `area_days = storage_m2 * days_in_stock`; если `storage_m2 <= 0`, используется прокси `volume_l * avg_stock_qty * days_in_stock / 1000`, SKU помечается как оценка.
   - Если сумма драйверов = 0, пул остаётся нераспределённым.
6. `fullProfit = contributionProfit - storageCost - fixedLaborCost`; `fullMargin = fullProfit / revenue`.
7. `unitPrice = revenue / qtySold`; `unitFullCost = (cogs_total + variableCosts + allocatedIndirect) / qtySold`; `breakevenPrice = unitFullCost`.
8. `top10ProfitShare` = сумма топ-10 положительных `fullProfit` / сумма всех положительных `fullProfit`.

Статусы:

- `ballast`: `contributionProfit < 0`.
- `risk`: `contributionProfit >= 0` и `fullProfit < 0`.
- `star`: `fullProfit >= 0` и `fullMargin >= 0.15`.
- `donor`: `fullProfit >= 0`, не star, `fullMargin < 0.08` и `revenueShare >= 0.04`.
- `stable`: остальные.

Подписи: `star` — «Звезда», `donor` — «Донор», `stable` — «Стабильный», `risk` — «Съедает прибыль», `ballast` — «Балласт».

Действия SKU:

- `risk`: «Поднять цену или снизить затраты», эффект = `-fullProfit`.
- `ballast`: «Вывести или сменить закупку», эффект = `-contributionProfit`.
- `star`: «Растить: расширять полку и канал», эффект = `contributionProfit * 0.1`.
- `donor`: «Пересмотреть цену и закупку», эффект = `revenue * 0.03`.
- `stable`: «Сохранять и контролировать маржу», эффект = 0.

`priceLiftToBreakeven = max(0, -fullProfit / revenue)`.

Глобальные действия (3, по приоритету):

1. Цена для зоны риска: SKU со статусом `risk`; `effect = sum(-fullProfit)`; title «Поднять цену для N SKU из зоны риска», owner «Коммерческий директор», confidence «средняя».
2. Логистика/склад: из SKU со статусами `risk`/`donor` считаем `0.1 * deliveryCost` и `0.1 * (storageCost + fixedLaborCost)`; выбираем больший пул. Title «Снизить стоимость доставки на 10%» или «Сократить складские расходы на 10%», owner «Логистика» / «Склад», confidence «средняя».
3. Вывод балласта: SKU `ballast`; `effect = sum(-contributionProfit)`; title «Вывести N SKU с отрицательным вкладом», owner «Коммерческий директор», confidence «высокая».

Если SKU для действия нет — действие не создаётся. `priority` = 1..3.

## 4. JSON-контракт

Файл `data/audit-current.json` и ответ Python должны соответствовать типу `AuditData` в `src/lib/audit-types.ts` (создаётся до реализации). Ключевые поля:

- `meta`: `id`, `company`, `period`, `createdAt`, `source` (`demo`|`upload`), `currency` (`RUB`), `skuCount`, `methodologyVersion`.
- `summary`: `revenue`, `cogs`, `grossProfit`, `grossMargin`, `variableCosts`, `contributionProfit`, `contributionMargin`, `allocatedIndirect`, `fullProfit`, `fullMargin`, `unallocatedIndirect`, `skuCount`, `riskCount`, `negativeContributionCount`, `counts {stars,donors,stable,risk,ballast}`, `top10ProfitShare`, `totalDiscount`, `totalReturns`, `totalReturnsAmount`.
- `pools[]`: `id`, `name`, `amount`, `driver` (`area_days`|`pick_pack_min`|`unallocated`), `driverLabel`, `allocated`, `method`, `basis` (`факт`|`оценка`|`политика`).
- `skus[]`: см. типы; обязательны `sku`, `name`, `category`, `channel`, `status`, `statusLabel`, `qtySold`, `returnsQty`, `grossRevenue`, `discount`, `returnsAmount`, `revenue`, `cogs`, `grossProfit`, `grossMargin`, `packagingCost`, `assemblyCost`, `deliveryCost`, `commission`, `returnsCost`, `variableCosts`, `contributionProfit`, `contributionMargin`, `storageCost`, `fixedLaborCost`, `allocatedIndirect`, `fullProfit`, `fullMargin`, `unitPrice`, `unitFullCost`, `breakevenPrice`, `revenueShare`, `profitShare`, `areaDays`, `minutes`, `returnRate`, `topDriver {key,label,amount,shareOfRevenue}`, `insight`, `actionTitle`, `actionDetail`, `actionType`, `actionEffect`, `priceLiftToBreakeven`, `dataQuality`, `qualityEstimated`.
- `actions[]`: `id`, `priority`, `title`, `description`, `effect`, `effectLabel`, `owner`, `skuIds`, `confidence`, `icon` (`price`|`truck`|`exit`|`grow`|`layers`).
- `quality`: `score`, `status` (`high`|`medium`|`low`), `coverage[] {key,label,value,detail}`, `issues[] {severity,title,description,skuIds}`, `assumptions[] {title,description,basis}`, `checks[] {name,status,detail}`.

`quality.score`: `round(100 * (0.4 * cogsCoverage + 0.25 * factDriverShare + 0.2 * allocatedPoolShare + 0.15 * checksPassShare))`, где `cogsCoverage` — доля выручки с `cogs_total > 0`; `factDriverShare` — доля выручки SKU с `data_quality == "факт"`; `allocatedPoolShare = allocatedIndirect / (allocatedIndirect + unallocatedIndirect)`; `checksPassShare` — доля пройденных проверок. `status`: high ≥ 85, medium ≥ 65, иначе low.

## 5. Excel-шаблон

Лист `Инструкция` — краткое описание. Лист `Параметры`: `key,value` — `company`, `period`, `minute_cost`. Лист `Продажи`: колонки `sku`, `name`, `category`, `channel`, `qty_sold`, `gross_revenue`, `discount`, `returns_qty`, `returns_amount`, `cogs_total`, `delivery_cost`, `commission_amount`, `packaging_cost`, `return_processing_cost`, `other_variable_cost`, `pick_pack_min`, `storage_m2`, `volume_l`, `avg_stock_qty`, `days_in_stock`, `data_quality`. Лист `Расходы`: `pool`, `name`, `amount`, `driver`, `basis`, `comment`; `driver` — `area_days`, `pick_pack_min` или `unallocated`; `basis` — `факт`, `оценка`, `политика`.

Валидация при импорте: обязательные листы и колонки; числовые поля не NaN; `gross_revenue >= 0`, `qty_sold > 0`, `cogs_total >= 0`, `days_in_stock >= 0`, `data_quality` из {`факт`,`оценка`}; `revenue = gross_revenue - discount - returns_amount >= 0`. Ошибки возвращаются понятным текстом, аудит не перезаписывается.

## 6. Дизайн и экраны

Токены из приложения «Соберёмся»: шрифт Onest, фон `#F7F8FA`, surface `#FFFFFF`, ink `#101114`, muted `#667085`, border `#E4E7EC`, accent `#2563EB`, accent-soft `#EAF1FF`, success `#067647`, warning `#9A5B00`, danger `#B42318`; радиус карточек 24 px, hero 32 px, controls 14 px; кнопки-капсулы; карточки с мягкой тенью; hero с голубым градиентом; кольцо прогресса; мобильная нижняя навигация. Одна тема, без аватаров, свайпов, соцмеханик и пяти тем.

Страницы:

- `/` — лендинг: hero «Где деньги в ассортименте?», превью-карточка итога, 3 боли, 3 экрана, оффер пилота 49 000 ₽, CTA «Открыть демо-аудит» → `/app`, «Загрузить выгрузку» → `/app/import`.
- `/app` — Обзор: hero с итогом и кольцом данных, 4 метрики, 3 действия, карта прибыльности (scatter), топ проблемных SKU, качество данных.
- `/app/products` — таблица SKU с поиском, фильтрами по статусу/категории/каналу и сортировкой; на мобильном — карточки.
- `/app/products/[sku]` — карточка SKU: полная прибыль, маржа, цена безубыточности, водопад, «Почему так», 3 драйвера, мини-сценарий «что если», основание расчёта.
- `/app/scenarios` — сценарии: цена, закупка, доставка, выбор SKU для исключения; результат Δ полной и маржинальной прибыли, число убыточных SKU, сравнение с базой. Все изменения показывают, что спрос не меняется.
- `/app/report` — отчёт для печати: титул, резюме, мост прибыли, топ-12 проблемных и топ-10 прибыльных, действия, сценарий, качество данных, методика, полный список SKU; кнопка «Скачать PDF» (`window.print()`).
- `/app/data` — данные и допущения: качество, покрытие, проблемы, пулы, проверки, ссылка на шаблон, кнопка «Сбросить демо».
- `/app/import` — загрузка: скачать шаблон, drag&drop/выбор файла, понятные ошибки, кнопка «Загрузить демо».

Шапка: логотип «маржа», компания/период, вкладки «Обзор», «Товары», «Сценарии», «Отчёт»; чип «Данные N%» → `/app/data`. На мобильных — нижняя навигация: Обзор, Товары, Сценарии, Отчёт. На `/app/import` навигация скрыта.

## 7. API и запуск

- Next.js route handlers: `POST /api/import` (multipart `file` → Python `engine.cli calculate` → атомарно записать `data/audit-current.json`), `POST /api/demo` (Python `engine.cli demo` → записать `data/audit-current.json`).
- Python CLI: `python -m engine.cli demo --out <json>`, `python -m engine.cli template --out <xlsx>`, `python -m engine.cli calculate --in <xlsx> --out <json>`. Все команды печатают JSON-ошибку в stderr и выходят с ненулевым кодом при ошибке.
- `scripts/setup-python.mjs`: создаёт `.venv`, ставит `engine/requirements.txt` (pandas, openpyxl, pytest). Идемпотентно. `npm run setup` и автоматический `predev`.
- `npm run dev` запускает Next.js на `http://localhost:3000`; Python вызывается из route handlers через `.venv` (fallback `python`).
- Шаблон `public/template-dissonance.xlsx` и демо `data/audit-current.json` генерируются Python-движком и коммитятся, чтобы приложение работало сразу после установки.

## 8. Критерии готовности

- `npm run test` (Python pytest) — все тесты проходят.
- `npm run lint`, `npm run typecheck`, `npm run build` — без ошибок.
- `npm run dev` открывает демо-аудит без дополнительных действий.
- Загрузка сгенерированного шаблона с изменёнными данными обновляет аудит; битый файл не ломает текущий и показывает понятную ошибку.
- Страницы открываются на 360 px и 1440 px, без горизонтального скролла; есть фокус-стили и aria-подписи.
- Все числа в демо согласованы: суммы SKU = summary, пулы распределены или показаны как нераспределённые.
- В README — запуск, структура, что входит, ограничения.
