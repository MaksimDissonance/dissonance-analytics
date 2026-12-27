"""Расчёт прибыльности товаров по методологии «Диссонанс Analytics» (spec §3–4).

Три слоя прибыли:
1. Прибыль после закупки: revenue − cogs.
2. Прибыль после переменных расходов (contribution): после закупки − переменные
   расходы (включая сборку и упаковку).
3. Прибыль после склада и постоянных зарплат: после переменных расходов −
   распределённые косвенные группы расходов (хранение по area_days и складской
   персонал по pick_pack_min). Группа unallocated на товары не распределяется.

Все денежные величины округляются до целых рублей на уровне товара, после чего сводка
считается как сумма округлённых значений товаров — так summary сходится с skus до рубля.
Распределение расходов использует метод наибольших остатков, поэтому сумма распределения
равна сумме группы.
"""

from __future__ import annotations

import math
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from decimal import ROUND_HALF_UP, Decimal
from typing import Any

from .models import (
    BASIS_VALUES,
    DRIVER_LABELS,
    DRIVERS,
    METHODOLOGY_VERSION,
    QUALITY_VALUES,
    STATUS_LABELS,
    TOP_DRIVER_LABELS,
    AuditInput,
    CostPoolInput,
    SalesRow,
    ValidationError,
)


# ---------------------------------------------------------------------------
# Округление и форматирование
# ---------------------------------------------------------------------------

def _to_decimal(value: float | int | Decimal) -> Decimal:
    if isinstance(value, Decimal):
        return value
    if isinstance(value, int):
        return Decimal(value)
    return Decimal(repr(float(value)))


def round_money(value: float | int | Decimal) -> int:
    """Округлить сумму до целого рубля (половина — от нуля, детерминированно)."""
    return int(_to_decimal(value).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def round_ratio(value: float | int, digits: int = 6) -> float:
    """Округлить долю/коэффициент до ``digits`` знаков; -0.0 превращается в 0.0."""
    if value == 0 or not math.isfinite(value):
        return 0.0
    quant = Decimal(1).scaleb(-digits)
    result = float(_to_decimal(value).quantize(quant, rounding=ROUND_HALF_UP))
    return 0.0 if result == 0 else result


def round_int(value: float | int) -> int:
    return int(_to_decimal(value).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def net_revenue_decimal(
    gross_revenue: float | int | Decimal,
    discount: float | int | Decimal,
    returns_amount: float | int | Decimal,
) -> Decimal:
    """Выручка нетто ``gross_revenue − discount − returns_amount`` в точной десятичной арифметике.

    Float-вычитание даёт погрешность (например, 5132.15 − 3745.02 − 1387.13 = -1e-13),
    поэтому граничные значения (ровно 0) проверяются через Decimal.
    """
    return _to_decimal(gross_revenue) - _to_decimal(discount) - _to_decimal(returns_amount)


def format_decimal_amount(value: Decimal, digits: int = 2) -> str:
    """Десятичная сумма для сообщений об ошибках: «-0,01», «-2000,00»."""
    quant = Decimal(1).scaleb(-digits)
    return f"{value.quantize(quant, rounding=ROUND_HALF_UP):.{digits}f}".replace(".", ",")


def _safe_div(numerator: float, denominator: float) -> float:
    if not denominator:
        return 0.0
    return numerator / denominator


def _fmt_fixed(value: float | int, digits: int) -> str:
    quant = Decimal(1).scaleb(-digits)
    text = f"{_to_decimal(value).quantize(quant, rounding=ROUND_HALF_UP):.{digits}f}"
    return text.replace(".", ",")


def _fmt_money(value: float | int) -> str:
    """«1 234 567 ₽» — сумма без копеек, разряды разделены пробелом."""
    return f"{abs(round_money(value)):,}".replace(",", " ") + " ₽"


def _fmt_signed_money(value: float | int) -> str:
    amount = round_money(value)
    sign = "-" if amount < 0 else ""
    return f"{sign}{abs(amount):,}".replace(",", " ") + " ₽"


def _fmt_pct_auto(share: float) -> str:
    """Доля в процентах: ≥10% — целые, меньше — один знак после запятой."""
    percent = share * 100
    if percent >= 10:
        return _fmt_fixed(percent, 0) + "%"
    return _fmt_fixed(percent, 1) + "%"


def _fmt_pct1(share: float) -> str:
    return _fmt_fixed(share * 100, 1) + "%"


def _fmt_pct_plain(share: float, digits: int = 0) -> str:
    return _fmt_fixed(share * 100, digits) + "%"


def format_compact_amount(value: float | int) -> str:
    """Компактная сумма для подписи эффекта: «310 тыс.», «1,25 млн», «900»."""
    amount = abs(round_money(value))
    if amount >= 999_500:
        text = f"{amount / 1_000_000:.2f}".rstrip("0").rstrip(".").replace(".", ",")
        return f"{text} млн"
    if amount >= 1_000:
        thousands = amount / 1_000
        if thousands >= 100:
            text = f"{thousands:.0f}"
        else:
            text = f"{thousands:.1f}".rstrip("0").rstrip(".").replace(".", ",")
        return f"{text} тыс."
    return str(amount)


def format_effect_label(effect: int) -> str:
    return f"+{format_compact_amount(effect)} ₽ к прибыли после склада и постоянных зарплат за период"


def _plural(n: int, one: str, few: str, many: str) -> str:
    """Выбрать форму слова для числа n: 1 товар, 2 товара, 5 товаров."""
    n = abs(int(n))
    if 11 <= n % 100 <= 14:
        return many
    if n % 10 == 1:
        return one
    if 2 <= n % 10 <= 4:
        return few
    return many


def items_nominative(n: int) -> str:
    """«товар» / «товара» / «товаров» для числа n: 1 товар, 2 товара, 9 товаров."""
    return _plural(n, "товар", "товара", "товаров")


def items_genitive(n: int) -> str:
    """«товара» / «товаров» для числа n: для 1 товара, для 2 товаров, для 9 товаров."""
    return _plural(n, "товара", "товаров", "товаров")


def items_dative(n: int) -> str:
    """«товару» / «товарам» для числа n: по 1 товару, по 9 товарам."""
    return _plural(n, "товару", "товарам", "товарам")


def items_count(n: int) -> str:
    """«1 товар», «2 товара», «9 товаров»."""
    return f"{n} {items_nominative(n)}"


def items_count_genitive(n: int) -> str:
    """«1 товара» / «2 товаров» / «9 товаров» — для конструкций «для N ...»."""
    return f"{n} {items_genitive(n)}"


def _is_one(n: int) -> bool:
    n = abs(int(n))
    return n % 10 == 1 and n % 100 != 11


def _verb_for_count(n: int, singular: str, plural: str) -> str:
    return singular if _is_one(n) else plural


def _adjective_for_count(n: int, singular: str, plural: str) -> str:
    return singular if _is_one(n) else plural


# ---------------------------------------------------------------------------
# Валидация входа
# ---------------------------------------------------------------------------

_NON_NEGATIVE_ROW_FIELDS: tuple[tuple[str, str], ...] = (
    ("gross_revenue", "выручка брутто (gross_revenue)"),
    ("discount", "скидка (discount)"),
    ("returns_qty", "количество возвратов (returns_qty)"),
    ("returns_amount", "сумма возвратов (returns_amount)"),
    ("cogs_total", "себестоимость (cogs_total)"),
    ("delivery_cost", "доставка (delivery_cost)"),
    ("commission_amount", "комиссия (commission_amount)"),
    ("packaging_cost", "упаковка (packaging_cost)"),
    ("return_processing_cost", "обработка возвратов (return_processing_cost)"),
    ("other_variable_cost", "прочие переменные (other_variable_cost)"),
    ("pick_pack_min", "минуты сборки (pick_pack_min)"),
    ("storage_m2", "площадь хранения (storage_m2)"),
    ("volume_l", "объём (volume_l)"),
    ("avg_stock_qty", "средний остаток (avg_stock_qty)"),
    ("days_in_stock", "дни запаса (days_in_stock)"),
)


def _is_number(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def _validate_row(row: SalesRow, position: int) -> None:
    if not isinstance(row, SalesRow):
        raise ValidationError(f"Строка продаж №{position}: ожидается объект SalesRow.")
    sku = str(row.sku or "").strip()
    label = f"Товар «{sku}»" if sku else f"строка продаж №{position}"
    if not sku:
        raise ValidationError(f"Строка продаж №{position}: не заполнен код товара (sku).")
    for attr, title in (("name", "название"), ("category", "категория"), ("channel", "канал")):
        value = getattr(row, attr)
        if not isinstance(value, str) or not value.strip():
            raise ValidationError(f"{label}: не заполнено поле «{title}» ({attr}).")

    qty = row.qty_sold
    if not _is_number(qty) or not math.isfinite(float(qty)) or float(qty) <= 0:
        raise ValidationError(f"{label}: количество проданных единиц (qty_sold) должно быть числом больше 0.")

    for attr, title in _NON_NEGATIVE_ROW_FIELDS:
        value = getattr(row, attr)
        if not _is_number(value) or not math.isfinite(float(value)):
            raise ValidationError(f"{label}: поле «{title}» должно быть конечным числом.")
        if float(value) < 0:
            raise ValidationError(f"{label}: поле «{title}» не может быть отрицательным.")

    if row.data_quality not in QUALITY_VALUES:
        raise ValidationError(f"{label}: data_quality должна быть «факт» или «оценка», получено «{row.data_quality}».")

    revenue = net_revenue_decimal(row.gross_revenue, row.discount, row.returns_amount)
    if revenue < 0:
        raise ValidationError(
            f"{label}: выручка нетто отрицательная (gross_revenue − discount − returns_amount = "
            f"{format_decimal_amount(revenue)}). Уменьшите скидку или сумму возвратов."
        )


def _validate_pool(pool: CostPoolInput, position: int) -> None:
    if not isinstance(pool, CostPoolInput):
        raise ValidationError(f"Строка расходов №{position}: ожидается объект CostPoolInput.")
    pool_id = str(pool.pool or "").strip()
    label = f"Группа расходов «{pool_id}»" if pool_id else f"строка расходов №{position}"
    if not pool_id:
        raise ValidationError(f"Строка расходов №{position}: не заполнен код группы расходов (pool).")
    if not isinstance(pool.name, str) or not pool.name.strip():
        raise ValidationError(f"{label}: не заполнено название группы расходов (name).")
    if not _is_number(pool.amount) or not math.isfinite(float(pool.amount)) or float(pool.amount) < 0:
        raise ValidationError(f"{label}: сумма группы расходов (amount) должна быть неотрицательным числом.")
    if pool.driver not in DRIVERS:
        raise ValidationError(
            f"{label}: недопустимый показатель распределения «{pool.driver}» (колонка driver). "
            "Допустимо: area_days, pick_pack_min, unallocated."
        )
    if pool.basis not in BASIS_VALUES:
        raise ValidationError(
            f"{label}: недопустимое основание «{pool.basis}». Допустимо: факт, оценка, политика."
        )


def _validate_input(data: AuditInput) -> None:
    if not isinstance(data, AuditInput):
        raise ValidationError("Ожидается объект AuditInput.")
    if not isinstance(data.company, str) or not data.company.strip():
        raise ValidationError("Не заполнен параметр «company» (название компании).")
    if not isinstance(data.period, str) or not data.period.strip():
        raise ValidationError("Не заполнен параметр «period» (период расчёта).")
    if (
        not _is_number(data.minute_cost)
        or not math.isfinite(float(data.minute_cost))
        or float(data.minute_cost) < 0
    ):
        raise ValidationError("Параметр minute_cost (стоимость минуты сборки) должен быть неотрицательным числом.")
    if data.source not in ("demo", "upload"):
        raise ValidationError("Параметр source должен быть «demo» или «upload».")
    if not data.sales:
        raise ValidationError("Нет ни одной строки продаж: добавьте хотя бы один товар на лист «Продажи».")

    seen_skus: set[str] = set()
    for position, row in enumerate(data.sales, start=1):
        _validate_row(row, position)
        sku = row.sku.strip()
        if sku in seen_skus:
            raise ValidationError(f"Товар «{sku}» указан дважды — код товара (sku) должен быть уникальным.")
        seen_skus.add(sku)

    seen_pools: set[str] = set()
    for position, pool in enumerate(data.pools, start=1):
        _validate_pool(pool, position)
        pool_id = pool.pool.strip()
        if pool_id in seen_pools:
            raise ValidationError(f"Группа расходов «{pool_id}» указана дважды — код группы расходов (pool) должен быть уникальным.")
        seen_pools.add(pool_id)


# ---------------------------------------------------------------------------
# Аллокация
# ---------------------------------------------------------------------------

def allocate_pool(amount: int, weights: list[float]) -> list[int]:
    """Распределить целую сумму пропорционально весам методом наибольших остатков.

    Гарантии: результат состоит из целых чисел, сумма равна ``amount`` при
    положительной сумме весов, каждый элемент неотрицателен. Остаток отдаётся
    первым по порядку элементам с наибольшей дробной частью (детерминированно).
    """
    count = len(weights)
    if count == 0:
        return []
    total = sum(weights)
    if amount == 0:
        return [0] * count
    if total <= 0:
        raise ValueError("Нельзя распределить расходы с нулевой суммой показателей.")
    raw = [amount * weight / total for weight in weights]
    floors = [math.floor(value) for value in raw]
    remainder = amount - sum(floors)
    order = sorted(range(count), key=lambda i: (-(raw[i] - floors[i]), i))
    for index in order[:remainder]:
        floors[index] += 1
    return floors


# ---------------------------------------------------------------------------
# Статусы и действия товаров
# ---------------------------------------------------------------------------

def classify_status(
    contribution_profit: float,
    full_profit: float,
    full_margin: float,
    revenue_share: float,
) -> str:
    """Статус товара строго по spec §3."""
    if contribution_profit < 0:
        return "ballast"
    if full_profit < 0:
        return "risk"
    if full_margin >= 0.15:
        return "star"
    if full_margin < 0.08 and revenue_share >= 0.04:
        return "donor"
    return "stable"


_ACTION_BY_STATUS: dict[str, tuple[str, str]] = {
    "risk": ("Поднять цену или снизить затраты", "price_up"),
    "ballast": ("Вывести или сменить закупку", "exit"),
    "star": ("Растить: расширять полку и канал", "grow"),
    "donor": ("Пересмотреть цену и закупку", "rebalance"),
    "stable": ("Сохранять и контролировать прибыль", "keep"),
}


def _action_effect(status: str, revenue: int, contribution: int, full_profit: int) -> int:
    if status == "risk":
        return round_money(-full_profit)
    if status == "ballast":
        return round_money(-contribution)
    if status == "star":
        return round_money(contribution * 0.1)
    if status == "donor":
        return round_money(revenue * 0.03)
    return 0


def _sku_action_detail(
    status: str,
    full_profit: int,
    contribution: int,
    revenue: int,
    full_margin: float,
    revenue_share: float,
    breakeven_price: float,
    price_lift: float,
    effect: int,
) -> str:
    margin_text = _fmt_pct1(full_margin)
    if status == "risk":
        return (
            f"После склада и постоянных зарплат товар уходит в минус на {_fmt_money(full_profit)}. "
            f"Поднимите цену на {_fmt_pct1(price_lift)} (до {_fmt_money(breakeven_price)} за шт.) "
            "или на эту же сумму сократите закупку и доставку."
        )
    if status == "ballast":
        return (
            f"Прибыль после переменных расходов {_fmt_signed_money(contribution)}: товар убыточен ещё до склада. "
            f"Выведите его из ассортимента или смените закупку — это вернёт около {_fmt_money(effect)} прибыли."
        )
    if status == "star":
        return (
            f"После склада и постоянных зарплат остаётся {margin_text} выручки. Рост продаж на 10% даст около "
            f"+{_fmt_money(effect)} прибыли после переменных расходов за период."
        )
    if status == "donor":
        return (
            f"После склада и постоянных зарплат остаётся {margin_text} выручки при доле выручки "
            f"{_fmt_pct1(revenue_share)}. Повышение цены на 3% (около +{_fmt_money(effect)}) или эквивалентное "
            "снижение закупки вернёт товару нормальную прибыль."
        )
    return (
        f"После склада и постоянных зарплат остаётся {margin_text} выручки, {_fmt_money(full_profit)} прибыли. "
        "Держите цену и закупку под контролем."
    )


def _build_insight(
    driver_key: str,
    driver_share: float,
    status: str,
    full_profit: int,
    contribution: int,
    full_margin: float,
    revenue_share: float,
) -> str:
    label = TOP_DRIVER_LABELS[driver_key]
    prefix = f"{label} забирает {_fmt_pct_auto(driver_share)} выручки; "
    if status == "risk":
        return (
            prefix
            + f"после склада и постоянных зарплат товар уходит в минус на {_fmt_money(abs(full_profit))}."
        )
    if status == "ballast":
        return (
            prefix
            + f"товар теряет {_fmt_money(abs(contribution))} ещё до склада — "
            "прибыль после переменных расходов отрицательная."
        )
    if status == "star":
        return (
            prefix
            + f"после склада и постоянных зарплат остаётся {_fmt_pct1(full_margin)} выручки и "
            f"{_fmt_money(full_profit)} прибыли."
        )
    if status == "donor":
        return (
            prefix
            + f"после склада и постоянных зарплат остаётся всего {_fmt_pct1(full_margin)} выручки при доле "
            f"выручки {_fmt_pct1(revenue_share)} — товар кормит компанию, но зарабатывает мало."
        )
    return (
        prefix
        + f"после склада и постоянных зарплат остаётся {_fmt_pct1(full_margin)} выручки и "
        f"{_fmt_money(full_profit)} прибыли."
    )


# ---------------------------------------------------------------------------
# Основной расчёт
# ---------------------------------------------------------------------------

@dataclass
class _SkuRaw:
    row: SalesRow
    sku: str
    revenue: int
    gross_revenue: int
    discount: int
    returns_qty: float
    returns_amount: int
    cogs: int
    packaging: int
    assembly: int
    delivery: int
    commission: int
    returns_cost: int
    other_variable: int
    variable: int
    gross_profit: int
    contribution: int
    minutes: float
    area_days: float
    estimated: bool
    data_quality: str


@dataclass
class _PoolRaw:
    pool: CostPoolInput
    amount: int
    allocated: int
    allocations: list[int]
    method: str
    zero_driver: bool
    driver_label: str


def _build_sku_raw(row: SalesRow, minute_cost: float) -> _SkuRaw:
    sku = row.sku.strip()
    minute_cost = float(minute_cost)

    gross_revenue_i = round_money(row.gross_revenue)
    discount_i = round_money(row.discount)
    returns_amount_i = round_money(row.returns_amount)
    revenue_i = gross_revenue_i - discount_i - returns_amount_i
    if revenue_i < 0:
        # Редкий пограничный случай округления: сохраняем тождество и неотрицательность.
        revenue_i = 0
        returns_amount_i = gross_revenue_i - discount_i

    cogs_i = round_money(row.cogs_total)
    packaging_i = round_money(row.packaging_cost)
    delivery_i = round_money(row.delivery_cost)
    commission_i = round_money(row.commission_amount)
    returns_cost_i = round_money(row.return_processing_cost)
    other_i = round_money(row.other_variable_cost)
    minutes = float(row.pick_pack_min)
    assembly_i = round_money(minutes * minute_cost)

    variable_i = packaging_i + assembly_i + delivery_i + commission_i + returns_cost_i + other_i
    gross_profit_i = revenue_i - cogs_i
    contribution_i = gross_profit_i - variable_i

    if float(row.storage_m2) > 0:
        area_days = float(row.storage_m2) * float(row.days_in_stock)
        estimated = row.data_quality == "оценка"
    else:
        # Нет точной площади -> расчёт по объёму; товар помечается как оценка.
        area_days = float(row.volume_l) * float(row.avg_stock_qty) * float(row.days_in_stock) / 1000.0
        estimated = True

    return _SkuRaw(
        row=row,
        sku=sku,
        revenue=revenue_i,
        gross_revenue=gross_revenue_i,
        discount=discount_i,
        returns_qty=float(row.returns_qty),
        returns_amount=returns_amount_i,
        cogs=cogs_i,
        packaging=packaging_i,
        assembly=assembly_i,
        delivery=delivery_i,
        commission=commission_i,
        returns_cost=returns_cost_i,
        other_variable=other_i,
        variable=variable_i,
        gross_profit=gross_profit_i,
        contribution=contribution_i,
        minutes=minutes,
        area_days=area_days,
        estimated=estimated,
        data_quality="оценка" if estimated else "факт",
    )


def _allocate_pools(
    pools: list[CostPoolInput],
    area_weights: list[float],
    minute_weights: list[float],
    count: int,
) -> tuple[list[_PoolRaw], list[int], list[int]]:
    storage_alloc = [0] * count
    labor_alloc = [0] * count
    results: list[_PoolRaw] = []

    total_area = sum(area_weights)
    total_minutes = sum(minute_weights)

    for pool in pools:
        amount_i = round_money(pool.amount)
        driver = pool.driver
        allocations = [0] * count
        zero_driver = False

        if driver == "unallocated":
            method = "Не распределяется на товары: расходы периода на уровне компании"
        elif amount_i == 0:
            method = "Сумма группы расходов равна 0 ₽ — распределение не требуется"
        elif driver == "area_days":
            if total_area > 0:
                allocations = allocate_pool(amount_i, area_weights)
                storage_alloc = [a + b for a, b in zip(storage_alloc, allocations)]
                method = "Расходы склада делим пропорционально площади и дням хранения (area_days)"
            else:
                zero_driver = True
                method = "Не распределена: сумма площадей × дней хранения по всем товарам равна 0"
        else:  # pick_pack_min
            if total_minutes > 0:
                allocations = allocate_pool(amount_i, minute_weights)
                labor_alloc = [a + b for a, b in zip(labor_alloc, allocations)]
                method = "Расходы склада делим пропорционально минутам сборки и упаковки (pick_pack_min)"
            else:
                zero_driver = True
                method = "Не распределена: сумма минут сборки и упаковки по всем товарам равна 0"

        allocated_i = int(sum(allocations))
        results.append(
            _PoolRaw(
                pool=pool,
                amount=amount_i,
                allocated=allocated_i,
                allocations=allocations,
                method=method,
                zero_driver=zero_driver,
                driver_label=DRIVER_LABELS[driver],
            )
        )

    return results, storage_alloc, labor_alloc


def _now_iso() -> str:
    now = datetime.now(timezone.utc)
    return now.strftime("%Y-%m-%dT%H:%M:%S.") + f"{now.microsecond // 1000:03d}Z"


def _build_quality(
    skus: list[dict[str, Any]],
    raw_rows: list[_SkuRaw],
    pool_rows: list[_PoolRaw],
    summary: dict[str, Any],
    minute_cost: float,
) -> dict[str, Any]:
    count = len(skus)
    total_revenue = summary["revenue"]

    # Покрытие себестоимости считаем по исходному cogs_total > 0, а не по округлённому
    # до рублей значению: иначе cogs_total = 0.4 округлится в 0 ₽ и ложно попадёт в пропуски.
    source_cogs = {raw.sku: float(raw.row.cogs_total) for raw in raw_rows}
    has_source_cogs = {sku["sku"]: source_cogs[sku["sku"]] > 0 for sku in skus}

    revenue_with_cogs = sum(sku["revenue"] for sku in skus if has_source_cogs[sku["sku"]])
    revenue_fact = sum(sku["revenue"] for sku in skus if sku["dataQuality"] == "факт")
    missing_cogs = [sku for sku in skus if not has_source_cogs[sku["sku"]]]
    estimated = [sku for sku in skus if sku["qualityEstimated"]]

    cogs_coverage = _safe_div(revenue_with_cogs, total_revenue)
    fact_driver_share = _safe_div(revenue_fact, total_revenue)

    allocated_indirect = summary["allocatedIndirect"]
    unallocated_indirect = summary["unallocatedIndirect"]
    allocated_pool_share = _safe_div(allocated_indirect, allocated_indirect + unallocated_indirect)

    # ----- Проверки целостности (checks) -----
    checks: list[dict[str, Any]] = []

    sum_revenue = sum(s["revenue"] for s in skus)
    sum_contribution = sum(s["contributionProfit"] for s in skus)
    sum_full = sum(s["fullProfit"] for s in skus)
    sums_ok = (
        sum_revenue == summary["revenue"]
        and sum_contribution == summary["contributionProfit"]
        and sum_full == summary["fullProfit"]
    )
    checks.append(
        {
            "name": "Суммы по товарам сходятся со сводкой",
            "status": "pass" if sums_ok else "warning",
            "detail": (
                f"Выручка {_fmt_money(sum_revenue)}, прибыль после переменных расходов {_fmt_money(sum_contribution)}, "
                f"прибыль после склада и постоянных зарплат {_fmt_money(sum_full)} — совпадают с суммой по строкам "
                f"продаж ({items_count(count)})."
                if sums_ok
                else "Обнаружено расхождение между сводкой и суммой по товарам — проверьте расчёт."
            ),
        }
    )

    zero_driver_pools = [p for p in pool_rows if p.zero_driver]
    total_pools = allocated_indirect + unallocated_indirect
    if total_pools == 0:
        pools_detail = "Групп косвенных расходов нет — распределение не требуется."
    elif zero_driver_pools:
        names = ", ".join(f"«{p.pool.name.strip()}»" for p in zero_driver_pools)
        pools_detail = (
            f"Не распределены группы расходов с нулевым показателем: {names}. "
            f"Распределено {_fmt_money(allocated_indirect)} из {_fmt_money(total_pools)}; "
            f"нераспределено {_fmt_money(unallocated_indirect)}."
        )
    else:
        pools_detail = (
            f"Распределено {_fmt_money(allocated_indirect)} из {_fmt_money(total_pools)} косвенных расходов; "
            f"нераспределено {_fmt_money(unallocated_indirect)} — это расходы уровня компании."
        )
    checks.append(
        {
            "name": "Расходы распределены по понятным показателям",
            "status": "warning" if zero_driver_pools else "pass",
            "detail": pools_detail,
        }
    )

    volumes_ok = all(s["revenue"] >= 0 and s["qtySold"] > 0 for s in skus)
    checks.append(
        {
            "name": "Выручка и объёмы корректны",
            "status": "pass" if volumes_ok else "warning",
            "detail": (
                f"У всех товаров ({count}) выручка нетто неотрицательна, количество продаж больше 0."
                if volumes_ok
                else "Есть товары с отрицательной выручкой или нулевым количеством продаж."
            ),
        }
    )

    if estimated:
        estimated_revenue = sum(s["revenue"] for s in estimated)
        checks.append(
            {
                "name": "Показатели расходов подтверждены фактами",
                "status": "warning",
                "detail": (
                    f"Для {len(estimated)} из {items_count_genitive(count)} "
                    f"({_fmt_pct1(_safe_div(estimated_revenue, total_revenue))} выручки) показатели рассчитаны "
                    f"по оценке; по факту — {_fmt_pct1(fact_driver_share)} выручки."
                ),
            }
        )
    else:
        checks.append(
            {
                "name": "Показатели расходов подтверждены фактами",
                "status": "pass",
                "detail": f"Все показатели по {count} {items_dative(count)} подтверждены фактами.",
            }
        )

    passed = sum(1 for check in checks if check["status"] == "pass")
    checks_pass_share = _safe_div(passed, len(checks))

    score_value = 100 * (
        0.4 * cogs_coverage + 0.25 * fact_driver_share + 0.2 * allocated_pool_share + 0.15 * checks_pass_share
    )
    score = max(0, min(100, round_int(score_value)))
    status = "high" if score >= 85 else "medium" if score >= 65 else "low"

    coverage = [
        {
            "key": "cogs",
            "label": "Себестоимость",
            "value": round_ratio(cogs_coverage, 4),
            "detail": (
                f"Доля выручки товаров с заполненной себестоимостью (больше 0) — {_fmt_pct_plain(cogs_coverage)}."
                + (
                    f" Без себестоимости: {items_count(len(missing_cogs))}, "
                    f"{_fmt_money(sum(s['revenue'] for s in missing_cogs))} выручки."
                    if missing_cogs
                    else ""
                )
            ),
        },
        {
            "key": "drivers",
            "label": "Показатели по факту",
            "value": round_ratio(fact_driver_share, 4),
            "detail": (
                f"Доля выручки товаров с фактическими показателями расходов — {_fmt_pct_plain(fact_driver_share)}; "
                + (
                    f"для {items_count_genitive(len(estimated))} использована оценка."
                    if estimated
                    else "все показатели подтверждены фактами."
                )
            ),
        },
        {
            "key": "pools",
            "label": "Распределённые расходы",
            "value": round_ratio(allocated_pool_share, 4),
            "detail": (
                f"Распределено {_fmt_pct_plain(allocated_pool_share)} косвенных расходов "
                f"({_fmt_money(allocated_indirect)}); нераспределено {_fmt_money(unallocated_indirect)}."
            ),
        },
        {
            "key": "checks",
            "label": "Проверки данных",
            "value": round_ratio(checks_pass_share, 4),
            "detail": f"Пройдено {passed} из {len(checks)} проверок целостности.",
        },
    ]

    # ----- Проблемы (issues) -----
    issues: list[dict[str, Any]] = []

    if estimated:
        estimated_revenue = sum(s["revenue"] for s in estimated)
        est_count = len(estimated)
        issues.append(
            {
                "severity": "warning",
                "title": f"Для {est_count} {items_genitive(est_count)} часть расходов рассчитана по оценке",
                "description": (
                    f"Для {est_count} {items_genitive(est_count)} "
                    f"(доля выручки {_fmt_pct1(_safe_div(estimated_revenue, total_revenue))}) часть показателей "
                    "указана как оценка: если площадь хранения не заполнена, она считается по объёму "
                    "(volume_l × avg_stock_qty × days_in_stock / 1000). Прибыль после склада по таким товарам — ориентир."
                ),
                "skuIds": [s["sku"] for s in estimated],
            }
        )

    if missing_cogs:
        missing_count = len(missing_cogs)
        issues.append(
            {
                "severity": "warning",
                "title": f"Не заполнена себестоимость у {missing_count} {items_genitive(missing_count)}",
                "description": (
                    f"Для {missing_count} {items_genitive(missing_count)} себестоимость (cogs_total) равна 0 — "
                    "прибыль после переменных расходов по ним завышена. Проверьте закупочные цены."
                ),
                "skuIds": [s["sku"] for s in missing_cogs],
            }
        )

    for pool in zero_driver_pools:
        driver_name = DRIVER_LABELS.get(pool.pool.driver, pool.pool.driver)
        issues.append(
            {
                "severity": "warning",
                "title": f"Группа расходов «{pool.pool.name.strip()}» не распределена: нулевой показатель",
                "description": (
                    f"Сумма показателя «{driver_name}» по всем товарам равна 0, поэтому {_fmt_money(pool.amount)} "
                    "отнесены к нераспределённым расходам."
                ),
                "skuIds": [],
            }
        )

    if unallocated_indirect > 0:
        unallocated_names = [
            f"«{p.pool.name.strip()}»" for p in pool_rows if p.pool.driver == "unallocated" and p.amount > 0
        ]
        if unallocated_names:
            unallocated_text = (
                f"Это {_fmt_money(unallocated_indirect)} расходов периода: группы {', '.join(unallocated_names)} "
                "не относятся на товары. Они остаются на уровне компании и показаны отдельно, чтобы не искажать "
                "прибыль каждого товара. Прибыль после склада по товарам и сводка показаны до этих расходов."
            )
        else:
            unallocated_text = (
                f"Это {_fmt_money(unallocated_indirect)} расходов периода. Они остаются на уровне компании и "
                "показаны отдельно, чтобы не искажать прибыль каждого товара. Прибыль после склада по товарам "
                "и сводка показаны до этих расходов."
            )
        issues.append(
            {
                "severity": "info",
                "title": "Административные и IT-расходы не отнесены на товары",
                "description": unallocated_text,
                "skuIds": [],
            }
        )

    # ----- Допущения (assumptions) -----
    minute_cost_text = _fmt_fixed(minute_cost, 2).rstrip("0").rstrip(",")
    assumptions = [
        {
            "title": "Выручка без НДС",
            "description": (
                "Выручка = продажи − скидка − возвраты (revenue = gross_revenue − discount − returns_amount); "
                "все суммы указаны в рублях без НДС."
            ),
            "basis": "факт",
        },
        {
            "title": "Себестоимость нетто",
            "description": (
                "cogs_total — себестоимость нетто проданных товаров после возвратов; прибыль после закупки "
                "(grossProfit) = revenue − cogs_total."
            ),
            "basis": "факт",
        },
        {
            "title": "Сборка и упаковка по минутам",
            "description": (
                f"Сборка и упаковка = минуты сборки и упаковки (pick_pack_min) × {minute_cost_text} ₽/мин. "
                "Постоянные зарплаты склада — по минутам сборки."
            ),
            "basis": "оценка",
        },
        {
            "title": "Склад по площади и дням",
            "description": (
                "Склад распределяем по площади и дням хранения: storage_m2 × days_in_stock. Если площадь хранения "
                "не заполнена (storage_m2 ≤ 0), считаем её по объёму: volume_l × avg_stock_qty × days_in_stock / 1000 "
                "— с пометкой «оценка»."
            ),
            "basis": "оценка",
        },
        {
            "title": "Расходы уровня компании",
            "description": (
                "Административные и IT-расходы (driver = unallocated) не относим на товары: они остаются на уровне "
                "компании и показаны отдельно, чтобы не искажать прибыль каждого товара."
            ),
            "basis": "политика",
        },
        {
            "title": "Управленческая оценка",
            "description": (
                "Цифры — управленческая оценка для решений, а не бухгалтерская отчётность. В сценариях спрос "
                "не меняется."
            ),
            "basis": "оценка",
        },
    ]

    return {
        "score": score,
        "status": status,
        "coverage": coverage,
        "issues": issues,
        "assumptions": assumptions,
        "checks": checks,
    }


def _build_actions(skus: list[dict[str, Any]]) -> list[dict[str, Any]]:
    actions: list[dict[str, Any]] = []
    priority = 0

    risk_skus = sorted((s for s in skus if s["status"] == "risk"), key=lambda s: (s["fullProfit"], s["sku"]))
    if risk_skus:
        priority += 1
        effect = int(sum(-s["fullProfit"] for s in risk_skus))
        risk_revenue = sum(s["revenue"] for s in risk_skus)
        avg_lift = _safe_div(effect, risk_revenue)
        risk_count = len(risk_skus)
        actions.append(
            {
                "id": "price-risk-zone",
                "priority": priority,
                "title": f"Поднять цену для {items_count_genitive(risk_count)} из зоны риска",
                "description": (
                    f"{items_count(risk_count)} из зоны риска "
                    f"{_verb_for_count(risk_count, 'теряет', 'теряют')} {_fmt_money(effect)} после склада и постоянных "
                    f"зарплат. Чтобы выйти в ноль, цену в среднем нужно поднять на {_fmt_pct1(avg_lift)}. Это даст "
                    f"около +{_fmt_money(effect)} прибыли за период, если покупатели не изменят объём закупок. "
                    "Владелец — Коммерческий директор."
                ),
                "effect": effect,
                "effectLabel": format_effect_label(effect),
                "owner": "Коммерческий директор",
                "skuIds": [s["sku"] for s in risk_skus],
                "confidence": "средняя",
                "icon": "price",
            }
        )

    logistics_scope = [s for s in skus if s["status"] in ("risk", "donor")]
    if logistics_scope:
        delivery_base = sum(s["deliveryCost"] for s in logistics_scope)
        storage_base = sum(s["storageCost"] + s["fixedLaborCost"] for s in logistics_scope)
        delivery_saving = round_money(0.1 * delivery_base)
        storage_saving = round_money(0.1 * storage_base)
        if delivery_saving > 0 or storage_saving > 0:
            priority += 1
            if delivery_saving >= storage_saving:
                affected = sorted(
                    (s for s in logistics_scope if s["deliveryCost"] > 0),
                    key=lambda s: (-s["deliveryCost"], s["sku"]),
                )
                affected_count = len(affected)
                actions.append(
                    {
                        "id": "reduce-delivery-10",
                        "priority": priority,
                        "title": "Снизить стоимость доставки на 10%",
                        "description": (
                            f"Доставка для {affected_count} {items_genitive(affected_count)} из зоны риска и с низкой прибылью "
                            f"стоит {_fmt_money(delivery_base)}. Снижение стоимости доставки на 10% даст около "
                            f"+{_fmt_money(delivery_saving)} прибыли за период. Владелец — Логистика."
                        ),
                        "effect": delivery_saving,
                        "effectLabel": format_effect_label(delivery_saving),
                        "owner": "Логистика",
                        "skuIds": [s["sku"] for s in affected],
                        "confidence": "средняя",
                        "icon": "truck",
                    }
                )
            else:
                affected = sorted(
                    (s for s in logistics_scope if (s["storageCost"] + s["fixedLaborCost"]) > 0),
                    key=lambda s: (-(s["storageCost"] + s["fixedLaborCost"]), s["sku"]),
                )
                affected_count = len(affected)
                actions.append(
                    {
                        "id": "reduce-warehouse-10",
                        "priority": priority,
                        "title": "Сократить складские расходы на 10%",
                        "description": (
                            f"Склад и сборка забирают заметную долю выручки у {affected_count} "
                            f"{items_genitive(affected_count)} из зоны риска и с низкой прибылью ({_fmt_money(storage_base)}). "
                            f"Снижение этих расходов на 10% даст около +{_fmt_money(storage_saving)} прибыли за период. "
                            "Владелец — Склад."
                        ),
                        "effect": storage_saving,
                        "effectLabel": format_effect_label(storage_saving),
                        "owner": "Склад",
                        "skuIds": [s["sku"] for s in affected],
                        "confidence": "средняя",
                        "icon": "truck",
                    }
                )

    ballast_skus = sorted(
        (s for s in skus if s["status"] == "ballast"), key=lambda s: (s["contributionProfit"], s["sku"])
    )
    if ballast_skus:
        priority += 1
        effect = int(sum(-s["contributionProfit"] for s in ballast_skus))
        ballast_count = len(ballast_skus)
        actions.append(
            {
                "id": "exit-ballast",
                "priority": priority,
                "title": (
                    f"Вывести {items_count(ballast_count)}, "
                    f"{_adjective_for_count(ballast_count, 'убыточный', 'убыточных')} до склада"
                ),
                "description": (
                    f"{items_count(ballast_count)} с отрицательной прибылью после переменных расходов "
                    f"{_verb_for_count(ballast_count, 'теряет', 'теряют')} {_fmt_money(effect)} ещё до склада. "
                    "Вывод из ассортимента или смена закупки вернут около "
                    f"+{_fmt_money(effect)} прибыли за период. Владелец — Коммерческий директор."
                ),
                "effect": effect,
                "effectLabel": format_effect_label(effect),
                "owner": "Коммерческий директор",
                "skuIds": [s["sku"] for s in ballast_skus],
                "confidence": "высокая",
                "icon": "exit",
            }
        )

    return actions


def calculate_audit(data: AuditInput) -> dict[str, Any]:
    """Рассчитать полный разбор прибыльности (AuditData) из входных данных."""
    _validate_input(data)

    minute_cost = float(data.minute_cost)
    raw_rows = [_build_sku_raw(row, minute_cost) for row in data.sales]

    pool_rows, storage_alloc, labor_alloc = _allocate_pools(
        data.pools,
        [r.area_days for r in raw_rows],
        [r.minutes for r in raw_rows],
        len(raw_rows),
    )

    # --- Величины уровня компании ---
    total_revenue = sum(r.revenue for r in raw_rows)
    total_minutes = sum(r.minutes for r in raw_rows)
    calculated: list[dict[str, Any]] = []
    for index, raw in enumerate(raw_rows):
        storage = storage_alloc[index]
        labor = labor_alloc[index]
        allocated = storage + labor
        full_profit = raw.contribution - allocated
        calculated.append(
            {
                "raw": raw,
                "storage": storage,
                "labor": labor,
                "allocated": allocated,
                "full_profit": full_profit,
            }
        )

    positive_profit_total = sum(max(0, item["full_profit"]) for item in calculated)

    skus: list[dict[str, Any]] = []
    for item in calculated:
        raw: _SkuRaw = item["raw"]
        revenue = raw.revenue
        full_profit = item["full_profit"]
        storage = item["storage"]
        labor = item["labor"]
        allocated = item["allocated"]

        gross_margin = _safe_div(raw.gross_profit, revenue)
        contribution_margin = _safe_div(raw.contribution, revenue)
        full_margin = _safe_div(full_profit, revenue)
        revenue_share = _safe_div(revenue, total_revenue)
        profit_share = _safe_div(full_profit, positive_profit_total) if full_profit > 0 else 0.0
        return_rate = _safe_div(raw.returns_qty, float(raw.row.qty_sold) + raw.returns_qty)

        status = classify_status(raw.contribution, full_profit, full_margin, revenue_share)
        action_title, action_type = _ACTION_BY_STATUS[status]
        action_effect = _action_effect(status, revenue, raw.contribution, full_profit)
        price_lift = max(0.0, _safe_div(-full_profit, revenue)) if full_profit < 0 else 0.0

        unit_price = _safe_div(revenue, float(raw.row.qty_sold))
        unit_full_cost = _safe_div(raw.cogs + raw.variable + allocated, float(raw.row.qty_sold))
        breakeven_price = unit_full_cost

        driver_candidates = [
            ("cogs", raw.cogs),
            ("delivery", raw.delivery),
            ("storage", storage),
            ("assembly", raw.assembly),
            ("returns", raw.returns_cost),
        ]
        driver_key, driver_amount = max(driver_candidates, key=lambda pair: pair[1])
        driver_share = _safe_div(driver_amount, revenue)

        action_detail = _sku_action_detail(
            status=status,
            full_profit=full_profit,
            contribution=raw.contribution,
            revenue=revenue,
            full_margin=full_margin,
            revenue_share=revenue_share,
            breakeven_price=breakeven_price,
            price_lift=price_lift,
            effect=action_effect,
        )
        insight = _build_insight(
            driver_key=driver_key,
            driver_share=driver_share,
            status=status,
            full_profit=full_profit,
            contribution=raw.contribution,
            full_margin=full_margin,
            revenue_share=revenue_share,
        )

        row = raw.row
        skus.append(
            {
                "sku": raw.sku,
                "name": row.name.strip(),
                "category": row.category.strip(),
                "channel": row.channel.strip(),
                "status": status,
                "statusLabel": STATUS_LABELS[status],
                "qtySold": _clean_number(row.qty_sold),
                "returnsQty": _clean_number(row.returns_qty),
                "grossRevenue": raw.gross_revenue,
                "discount": raw.discount,
                "returnsAmount": raw.returns_amount,
                "revenue": revenue,
                "cogs": raw.cogs,
                "grossProfit": raw.gross_profit,
                "grossMargin": round_ratio(gross_margin),
                "packagingCost": raw.packaging,
                "assemblyCost": raw.assembly,
                "deliveryCost": raw.delivery,
                "commission": raw.commission,
                "returnsCost": raw.returns_cost,
                "variableCosts": raw.variable,
                "contributionProfit": raw.contribution,
                "contributionMargin": round_ratio(contribution_margin),
                "storageCost": storage,
                "fixedLaborCost": labor,
                "allocatedIndirect": allocated,
                "fullProfit": full_profit,
                "fullMargin": round_ratio(full_margin),
                "unitPrice": round_ratio(unit_price, 2),
                "unitFullCost": round_ratio(unit_full_cost, 2),
                "breakevenPrice": round_ratio(breakeven_price, 2),
                "revenueShare": round_ratio(revenue_share),
                "profitShare": round_ratio(profit_share),
                "areaDays": round_ratio(raw.area_days, 2),
                "minutes": round_ratio(raw.minutes, 2),
                "returnRate": round_ratio(return_rate),
                "topDriver": {
                    "key": driver_key,
                    "label": TOP_DRIVER_LABELS[driver_key],
                    "amount": driver_amount,
                    "shareOfRevenue": round_ratio(driver_share),
                },
                "insight": insight,
                "actionTitle": action_title,
                "actionDetail": action_detail,
                "actionType": action_type,
                "actionEffect": action_effect,
                "priceLiftToBreakeven": round_ratio(price_lift),
                "dataQuality": raw.data_quality,
                "qualityEstimated": raw.estimated,
            }
        )

    # --- Группы расходов в формате контракта ---
    pools_out = [
        {
            "id": p.pool.pool.strip(),
            "name": p.pool.name.strip(),
            "amount": p.amount,
            "driver": p.pool.driver,
            "driverLabel": p.driver_label,
            "allocated": p.allocated,
            "method": p.method,
            "basis": p.pool.basis,
        }
        for p in pool_rows
    ]

    # --- Сводка: строго как сумма округлённых значений товаров ---
    total_cogs = sum(s["cogs"] for s in skus)
    total_gross = sum(s["grossProfit"] for s in skus)
    total_variable = sum(s["variableCosts"] for s in skus)
    total_contribution = sum(s["contributionProfit"] for s in skus)
    total_allocated = sum(s["allocatedIndirect"] for s in skus)
    total_full = sum(s["fullProfit"] for s in skus)
    total_unallocated = sum(p["amount"] - p["allocated"] for p in pools_out)

    status_counts = {key: 0 for key in ("star", "donor", "stable", "risk", "ballast")}
    for sku in skus:
        status_counts[sku["status"]] += 1

    positive_full = sorted((s["fullProfit"] for s in skus if s["fullProfit"] > 0), reverse=True)
    sum_positive = sum(positive_full)
    top10_share = round_ratio(sum(positive_full[:10]) / sum_positive) if sum_positive > 0 else None

    summary: dict[str, Any] = {
        "revenue": total_revenue,
        "cogs": total_cogs,
        "grossProfit": total_gross,
        "grossMargin": round_ratio(_safe_div(total_gross, total_revenue)),
        "variableCosts": total_variable,
        "contributionProfit": total_contribution,
        "contributionMargin": round_ratio(_safe_div(total_contribution, total_revenue)),
        "allocatedIndirect": total_allocated,
        "fullProfit": total_full,
        "fullMargin": round_ratio(_safe_div(total_full, total_revenue)),
        "unallocatedIndirect": total_unallocated,
        "skuCount": len(skus),
        "riskCount": status_counts["risk"],
        "negativeContributionCount": sum(1 for s in skus if s["contributionProfit"] < 0),
        "counts": {
            "stars": status_counts["star"],
            "donors": status_counts["donor"],
            "stable": status_counts["stable"],
            "risk": status_counts["risk"],
            "ballast": status_counts["ballast"],
        },
        "top10ProfitShare": top10_share,
        "totalDiscount": sum(s["discount"] for s in skus),
        "totalReturns": sum(raw.returns_qty for raw in raw_rows),
        "totalReturnsAmount": sum(s["returnsAmount"] for s in skus),
    }
    # totalReturns — числовое значение; приводим к чистому int/float
    summary["totalReturns"] = _clean_number(summary["totalReturns"])

    # --- Действия ---
    actions = _build_actions(skus)

    # --- Качество данных ---
    quality = _build_quality(skus, raw_rows, pool_rows, summary, minute_cost)

    # --- Мета ---
    created_at = data.created_at or _now_iso()
    audit_id = data.audit_id or f"upload-{uuid.uuid4().hex[:12]}"
    meta = {
        "id": audit_id,
        "company": data.company.strip(),
        "period": data.period.strip(),
        "createdAt": created_at,
        "source": data.source,
        "currency": "RUB",
        "skuCount": len(skus),
        "methodologyVersion": METHODOLOGY_VERSION,
    }

    return {
        "meta": meta,
        "summary": summary,
        "pools": pools_out,
        "skus": skus,
        "actions": actions,
        "quality": quality,
    }


def _clean_number(value: float | int) -> int | float:
    """Привести число к обычному int (если целое) или float без потери смысла."""
    if isinstance(value, bool):
        return int(value)
    number = float(value)
    if number.is_integer():
        return int(number)
    return round(number, 6)
