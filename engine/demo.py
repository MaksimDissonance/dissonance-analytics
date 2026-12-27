"""Демо-набор «ООО «Вектор», III квартал 2026»: 36 товаров, 7 категорий, 3 канала.

Набор детерминирован: все параметры заданы явными спецификациями, дата создания
и id фиксированы. Расчёт выполняется тем же ядром (calculate_audit), что и для
загруженного Excel, поэтому демо и загрузка считаются одинаково.

Сценарий набора:
- 6 лидеров по прибыли (2 крупных + 4 средних) дают около половины положительной
  прибыли после склада и постоянных зарплат;
- 4 товара с малой прибылью при большой выручке (4–7% после склада);
- 14 стабильных товаров с прибыльностью после склада 10–12%;
- 9 товаров из зоны риска: у части высокая прибыльность после закупки, но доставка/хранение
  съедают прибыль (в т.ч. низкооборачиваемый плед и ящик для инструментов на складе);
- 3 убыточных до склада товара с отрицательной прибылью после переменных расходов
  (маркетплейс, возвраты, доставка);
- 4 товара с оценкой показателей (в т.ч. площадь по объёму), группа admin_it не распределяется.
"""

from __future__ import annotations

from dataclasses import dataclass

from .calc import calculate_audit
from .models import AuditInput, CostPoolInput, SalesRow

DEMO_COMPANY = "ООО «Вектор»"
DEMO_PERIOD = "III квартал 2026"
DEMO_AUDIT_ID = "demo-vector-q3-2026"
DEMO_CREATED_AT = "2026-12-26T09:00:00.000Z"
DEMO_MINUTE_COST = 28

# Расходы хранения и складского персонала распределяются по показателям; admin_it — политика.
DEMO_POOLS: tuple[CostPoolInput, ...] = (
    CostPoolInput(
        pool="warehouse",
        name="Склад (аренда, коммуналка, охрана)",
        amount=5_400_000,
        driver="area_days",
        basis="факт",
        comment="Распределяется пропорционально площади хранения × дням в запасе",
    ),
    CostPoolInput(
        pool="warehouse_labor",
        name="Складской персонал (сборка и упаковка)",
        amount=2_100_000,
        driver="pick_pack_min",
        basis="оценка",
        comment="Распределяется пропорционально минутам сборки и упаковки",
    ),
    CostPoolInput(
        pool="admin_it",
        name="Администрирование и ИТ",
        amount=1_400_000,
        driver="unallocated",
        basis="политика",
        comment="Не распределяется на товары, показан отдельно как расходы периода",
    ),
)


@dataclass(frozen=True)
class _DemoSku:
    sku: str
    name: str
    category: str
    channel: str
    revenue: int  # выручка нетто, ₽
    unit_price: float  # ориентир цены за шт. для расчёта количества
    discount_share: float  # скидка / gross_revenue
    returns_rate: float  # возвраты / проданное количество
    returns_share: float  # сумма возвратов / gross_revenue
    delivery_share: float  # доставка / revenue
    commission_share: float  # комиссия / revenue
    packaging_per_unit: float  # упаковка, ₽/шт.
    return_process_per_unit: float  # обработка одного возврата, ₽
    other_share: float  # прочие переменные / revenue
    minutes_per_unit: float  # минуты сборки и упаковки на шт.
    days_in_stock: float
    contribution_margin: float | None = None  # целевая маржа вклада (себестоимость подбирается)
    cogs_share: float | None = None  # явная доля себестоимости (для логистически тяжёлых SKU)
    area_days: float | None = None  # м²·дни для точных SKU
    proxy_volume_l: float | None = None  # литров на шт. для прокси по объёму
    proxy_avg_stock_qty: float | None = None
    data_quality: str = "факт"


# fmt: off
_DEMO_SKU_SPECS: tuple[_DemoSku, ...] = (
    # ------------------------------------------------------------------ ЗВЁЗДЫ
    _DemoSku(
        "VEC-001", "Набор посуды с антипригарным покрытием, 3 предмета", "Кухня и стол", "Опт",
        15_800_000, 2900, 0.06, 0.015, 0.010, 0.025, 0.000, 55, 450, 0.003, 1.60, 20,
        contribution_margin=0.280, area_days=320,
    ),
    _DemoSku(
        "VEC-002", "Гель для стирки 3 л, канистра", "Бытовая химия", "Опт",
        13_200_000, 680, 0.05, 0.010, 0.008, 0.020, 0.000, 14, 220, 0.002, 0.35, 18,
        contribution_margin=0.265, area_days=360,
    ),
    _DemoSku(
        "VEC-003", "Наушники беспроводные TWS", "Электроника", "Маркетплейс",
        4_600_000, 2100, 0.07, 0.030, 0.020, 0.030, 0.120, 35, 350, 0.003, 1.20, 20,
        contribution_margin=0.270, area_days=120,
    ),
    _DemoSku(
        "VEC-004", "Бумага А4 80 г/м², 500 листов", "Канцелярия", "Опт",
        3_900_000, 340, 0.03, 0.005, 0.004, 0.020, 0.005, 18, 120, 0.002, 0.22, 18,
        contribution_margin=0.277, area_days=140,
    ),
    _DemoSku(
        "VEC-005", "Набор отвёрток 12 предметов", "Инструменты", "Маркетплейс",
        3_100_000, 720, 0.06, 0.025, 0.015, 0.040, 0.120, 28, 280, 0.003, 0.90, 25,
        contribution_margin=0.274, area_days=110,
    ),
    _DemoSku(
        "VEC-006", "Полотенце махровое 50×90, 2 шт.", "Текстиль и уход", "Розница",
        2_700_000, 520, 0.03, 0.020, 0.012, 0.030, 0.010, 22, 200, 0.003, 0.60, 30,
        contribution_margin=0.248, area_days=130,
    ),
    # ------------------------------------------------------------------ ДОНОРЫ
    _DemoSku(
        "VEC-007", "Средство для мытья посуды 5 л", "Бытовая химия", "Опт",
        6_900_000, 310, 0.04, 0.010, 0.008, 0.030, 0.000, 9, 160, 0.002, 0.25, 20,
        contribution_margin=0.083, area_days=160,
    ),
    _DemoSku(
        "VEC-008", "Кабель USB-C 2 м, оплётка", "Электроника", "Маркетплейс",
        6_300_000, 390, 0.06, 0.025, 0.015, 0.030, 0.130, 15, 140, 0.003, 0.30, 25,
        contribution_margin=0.092, area_days=150,
    ),
    _DemoSku(
        "VEC-009", "Папка-регистратор 70 мм", "Канцелярия", "Опт",
        5_800_000, 190, 0.03, 0.020, 0.012, 0.020, 0.005, 6, 60, 0.003, 0.15, 25,
        contribution_margin=0.090, proxy_volume_l=6.0, proxy_avg_stock_qty=2000, data_quality="оценка",
    ),
    _DemoSku(
        "VEC-010", "Контейнер для хранения 30 л", "Товары для дома", "Маркетплейс",
        5_400_000, 460, 0.06, 0.030, 0.020, 0.040, 0.130, 32, 190, 0.003, 0.45, 28,
        contribution_margin=0.097, area_days=150,
    ),
    # ------------------------------------------------------------------ РИСК (9 SKU)
    _DemoSku(
        "VEC-011", "Отбеливатель кислородный 1 кг", "Бытовая химия", "Маркетплейс",
        2_600_000, 240, 0.08, 0.060, 0.040, 0.070, 0.140, 12, 160, 0.003, 0.30, 45,
        contribution_margin=0.008, area_days=70,
    ),
    _DemoSku(
        "VEC-012", "Степлер офисный №24/6", "Канцелярия", "Маркетплейс",
        1_600_000, 180, 0.07, 0.050, 0.030, 0.060, 0.140, 10, 110, 0.003, 0.20, 40,
        contribution_margin=0.012, area_days=40,
    ),
    _DemoSku(
        # Доставка — главный драйвер: дешёвый тяжёлый коврик с доставкой за счёт продавца
        "VEC-013", "Коврик придверный 60×90", "Товары для дома", "Опт",
        2_200_000, 690, 0.05, 0.020, 0.020, 0.380, 0.005, 22, 180, 0.004, 0.80, 90,
        cogs_share=0.300, area_days=1800,
    ),
    _DemoSku(
        # Доставка — главный драйвер: объёмный зонт с дорогой доставкой
        "VEC-014", "Зонт-автомат чёрный", "Товары для дома", "Розница",
        1_900_000, 780, 0.03, 0.040, 0.030, 0.360, 0.010, 25, 250, 0.004, 0.70, 90,
        cogs_share=0.300, area_days=1800,
    ),
    _DemoSku(
        "VEC-015", "Термос 1 л", "Кухня и стол", "Маркетплейс",
        2_400_000, 1250, 0.05, 0.050, 0.030, 0.050, 0.120, 40, 220, 0.003, 0.90, 50,
        contribution_margin=0.008, area_days=900,
    ),
    _DemoSku(
        "VEC-016", "Колонка портативная Bluetooth", "Электроника", "Маркетплейс",
        3_200_000, 1980, 0.06, 0.060, 0.040, 0.050, 0.130, 45, 320, 0.003, 1.30, 40,
        contribution_margin=0.006, area_days=90,
    ),
    _DemoSku(
        # Хранение — главный драйвер: низкооборачиваемый объёмный плед (прокси площади)
        "VEC-017", "Плед-покрывало 150×200", "Текстиль и уход", "Маркетплейс",
        2_900_000, 1500, 0.05, 0.080, 0.030, 0.050, 0.120, 40, 250, 0.003, 1.20, 125,
        cogs_share=0.340, proxy_volume_l=13.0, proxy_avg_stock_qty=2800, data_quality="оценка",
    ),
    _DemoSku(
        "VEC-018", "Шуруповёрт аккумуляторный 18 В", "Инструменты", "Опт",
        2_100_000, 3200, 0.04, 0.030, 0.020, 0.060, 0.010, 60, 600, 0.003, 1.80, 35,
        contribution_margin=0.010, area_days=70,
    ),
    _DemoSku(
        # Хранение — главный драйвер: тяжёлый ящик для инструментов долго лежит на складе
        "VEC-019", "Ящик для инструментов 16 дюймов", "Инструменты", "Розница",
        2_000_000, 890, 0.03, 0.030, 0.020, 0.060, 0.015, 30, 200, 0.003, 1.10, 102,
        cogs_share=0.360, area_days=3264,
    ),
    # ------------------------------------------------------------------ БАЛЛАСТ (3 SKU)
    _DemoSku(
        "VEC-020", "Спрей для чистки кухни 500 мл", "Бытовая химия", "Маркетплейс",
        2_800_000, 290, 0.08, 0.070, 0.050, 0.060, 0.140, 14, 170, 0.003, 0.25, 35,
        contribution_margin=-0.045, area_days=80,
    ),
    _DemoSku(
        "VEC-021", "Блокнот на пружине А5", "Канцелярия", "Маркетплейс",
        2_700_000, 140, 0.08, 0.060, 0.045, 0.070, 0.150, 8, 90, 0.003, 0.12, 35,
        contribution_margin=-0.055, area_days=90,
    ),
    _DemoSku(
        # Доставка и возвраты съедают всё: халат на маркетплейсе с высокой долей возвратов
        "VEC-022", "Халат махровый женский", "Текстиль и уход", "Маркетплейс",
        3_000_000, 1100, 0.04, 0.350, 0.050, 0.360, 0.160, 45, 1000, 0.004, 0.70, 40,
        cogs_share=0.240, area_days=100,
    ),
    # ------------------------------------------------------------------ СТАБИЛЬНЫЕ (14 SKU)
    _DemoSku(
        "VEC-023", "Кондиционер для белья 1 л", "Бытовая химия", "Розница",
        2_200_000, 420, 0.04, 0.020, 0.012, 0.030, 0.010, 16, 170, 0.002, 0.35, 26,
        contribution_margin=0.150, area_days=110,
    ),
    _DemoSku(
        "VEC-024", "Ручка шариковая синяя, упаковка 50 шт.", "Канцелярия", "Опт",
        2_400_000, 95, 0.03, 0.010, 0.008, 0.020, 0.005, 5, 50, 0.002, 0.08, 20,
        contribution_margin=0.151, area_days=100,
    ),
    _DemoSku(
        "VEC-025", "Набор вешалок-плечиков 10 шт.", "Товары для дома", "Опт",
        2_600_000, 260, 0.04, 0.020, 0.012, 0.030, 0.005, 14, 130, 0.002, 0.25, 30,
        contribution_margin=0.156, area_days=130,
    ),
    _DemoSku(
        "VEC-026", "Органайзер для белья 6 секций", "Товары для дома", "Розница",
        1_700_000, 540, 0.04, 0.020, 0.012, 0.030, 0.010, 20, 150, 0.003, 0.50, 28,
        contribution_margin=0.150, area_days=100,
    ),
    _DemoSku(
        "VEC-027", "Контейнеры для еды 5 шт.", "Кухня и стол", "Маркетплейс",
        2_300_000, 380, 0.05, 0.030, 0.020, 0.040, 0.120, 18, 150, 0.003, 0.35, 27,
        contribution_margin=0.151, area_days=120,
    ),
    _DemoSku(
        "VEC-028", "Набор бокалов для вина 6 шт.", "Кухня и стол", "Розница",
        1_500_000, 890, 0.04, 0.030, 0.020, 0.040, 0.015, 35, 260, 0.004, 1.00, 22,
        contribution_margin=0.163, area_days=80,
    ),
    _DemoSku(
        "VEC-029", "Сковорода-гриль 28 см", "Кухня и стол", "Опт",
        2_400_000, 1350, 0.05, 0.020, 0.012, 0.030, 0.005, 35, 280, 0.003, 0.90, 24,
        contribution_margin=0.146, area_days=130,
    ),
    _DemoSku(
        "VEC-030", "Пауэрбанк 20 000 мА·ч", "Электроника", "Маркетплейс",
        3_400_000, 1790, 0.06, 0.030, 0.020, 0.030, 0.130, 30, 250, 0.003, 1.10, 25,
        contribution_margin=0.149, area_days=140, data_quality="оценка",
    ),
    _DemoSku(
        "VEC-031", "Лампа настольная LED с диммером", "Электроника", "Розница",
        1_900_000, 640, 0.04, 0.030, 0.020, 0.030, 0.010, 22, 200, 0.003, 0.70, 24,
        contribution_margin=0.150, area_days=95,
    ),
    _DemoSku(
        "VEC-032", "Термокружка электрическая 450 мл", "Электроника", "Маркетплейс",
        2_000_000, 750, 0.05, 0.040, 0.025, 0.040, 0.120, 25, 190, 0.003, 0.75, 25,
        contribution_margin=0.150, area_days=100, data_quality="оценка",
    ),
    _DemoSku(
        "VEC-033", "Набор постельного белья евро, сатин", "Текстиль и уход", "Опт",
        3_000_000, 2400, 0.05, 0.020, 0.012, 0.030, 0.005, 40, 300, 0.003, 1.40, 22,
        contribution_margin=0.152, area_days=130,
    ),
    _DemoSku(
        "VEC-034", "Скатерть водоотталкивающая 140×180", "Текстиль и уход", "Розница",
        1_800_000, 1100, 0.04, 0.030, 0.020, 0.030, 0.010, 30, 240, 0.003, 0.90, 26,
        contribution_margin=0.150, area_days=85,
    ),
    _DemoSku(
        "VEC-035", "Рулетка 5 м, ударопрочная", "Инструменты", "Опт",
        2_100_000, 260, 0.03, 0.015, 0.010, 0.020, 0.005, 12, 100, 0.002, 0.20, 30,
        contribution_margin=0.150, area_days=100,
    ),
    _DemoSku(
        "VEC-036", "Уровень пузырьковый 60 см", "Инструменты", "Опт",
        2_000_000, 310, 0.03, 0.020, 0.012, 0.030, 0.005, 14, 120, 0.002, 0.25, 32,
        contribution_margin=0.155, area_days=120,
    ),
)
# fmt: on


def _build_sales_row(spec: _DemoSku) -> SalesRow:
    """Превратить спецификацию в строку входа (как строка листа «Продажи»)."""
    revenue = int(spec.revenue)
    gross = int(round(revenue / (1.0 - spec.discount_share - spec.returns_share)))
    discount = int(round(gross * spec.discount_share))
    returns_amount = gross - discount - revenue
    if returns_amount < 0:  # страховка от округления
        discount += returns_amount
        returns_amount = 0

    qty = max(1, int(round(revenue / spec.unit_price)))
    returns_qty = int(round(qty * spec.returns_rate))

    packaging_cost = int(round(qty * spec.packaging_per_unit))
    return_processing_cost = int(round(returns_qty * spec.return_process_per_unit))
    delivery_cost = int(round(revenue * spec.delivery_share))
    commission_amount = int(round(revenue * spec.commission_share))
    other_variable_cost = int(round(revenue * spec.other_share))

    if spec.cogs_share is not None:
        cogs_share = spec.cogs_share
    else:
        assert spec.contribution_margin is not None, spec.sku
        # Себестоимость подбирается так, чтобы маржа вклада вышла на целевую.
        # В переменные расходы входят упаковка, сборка (минуты × ставка), возвраты и прочее.
        packaging_share = spec.packaging_per_unit / spec.unit_price
        returns_proc_share = spec.returns_rate * spec.return_process_per_unit / spec.unit_price
        assembly_share = spec.minutes_per_unit * DEMO_MINUTE_COST / spec.unit_price
        cogs_share = 1.0 - spec.contribution_margin - (
            spec.delivery_share
            + spec.commission_share
            + packaging_share
            + assembly_share
            + returns_proc_share
            + spec.other_share
        )
    cogs_total = int(round(revenue * cogs_share))

    if spec.area_days is not None:
        # Точные драйверы: площадь × дни = area_days
        storage_m2 = round(spec.area_days / spec.days_in_stock, 1)
        volume_l = 0
        avg_stock_qty = 0
        data_quality = spec.data_quality
    else:
        # Прокси по объёму: storage_m2 = 0, SKU помечается как оценка
        assert spec.proxy_volume_l is not None and spec.proxy_avg_stock_qty is not None, spec.sku
        storage_m2 = 0
        volume_l = spec.proxy_volume_l
        avg_stock_qty = spec.proxy_avg_stock_qty
        data_quality = "оценка"

    return SalesRow(
        sku=spec.sku,
        name=spec.name,
        category=spec.category,
        channel=spec.channel,
        qty_sold=qty,
        gross_revenue=gross,
        discount=discount,
        returns_qty=returns_qty,
        returns_amount=returns_amount,
        cogs_total=cogs_total,
        delivery_cost=delivery_cost,
        commission_amount=commission_amount,
        packaging_cost=packaging_cost,
        return_processing_cost=return_processing_cost,
        other_variable_cost=other_variable_cost,
        pick_pack_min=round(qty * spec.minutes_per_unit, 1),
        storage_m2=storage_m2,
        volume_l=volume_l,
        avg_stock_qty=avg_stock_qty,
        days_in_stock=spec.days_in_stock,
        data_quality=data_quality,
    )


def build_demo_input() -> AuditInput:
    """Вход демо-набора (то же, что дала бы загрузка Excel с этими данными)."""
    return AuditInput(
        company=DEMO_COMPANY,
        period=DEMO_PERIOD,
        minute_cost=DEMO_MINUTE_COST,
        sales=[_build_sales_row(spec) for spec in _DEMO_SKU_SPECS],
        pools=list(DEMO_POOLS),
        source="demo",
        audit_id=DEMO_AUDIT_ID,
        created_at=DEMO_CREATED_AT,
    )


def build_demo_audit() -> dict:
    """Собрать и рассчитать демо-разбор прибыльности (AuditData). Детерминированно."""
    return calculate_audit(build_demo_input())
