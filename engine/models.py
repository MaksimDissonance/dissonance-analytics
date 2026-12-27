"""Типы и константы Python-ядра «Диссонанс Analytics».

Контракт результата расчёта: ``src/lib/audit-types.ts`` (AuditData).
"""

from __future__ import annotations

from dataclasses import dataclass, field

METHODOLOGY_VERSION = "1.0"

# Статусы товаров и их понятные подписи (spec §3)
STATUS_LABELS: dict[str, str] = {
    "star": "Лидер по прибыли",
    "donor": "Мало прибыли",
    "stable": "Стабильный",
    "risk": "Съедает прибыль",
    "ballast": "Убыток до склада",
}

# Допустимые значения полей ввода
DRIVERS: tuple[str, ...] = ("area_days", "pick_pack_min", "unallocated")
DRIVER_LABELS: dict[str, str] = {
    "area_days": "Площадь × дни хранения",
    "pick_pack_min": "Минуты сборки и упаковки",
    "unallocated": "Не распределяется на товары",
}
BASIS_VALUES: tuple[str, ...] = ("факт", "оценка", "политика")
QUALITY_VALUES: tuple[str, ...] = ("факт", "оценка")

# Подписи статей — кандидатов на topDriver
TOP_DRIVER_LABELS: dict[str, str] = {
    "cogs": "Закупка",
    "delivery": "Доставка",
    "storage": "Хранение",
    "assembly": "Сборка и упаковка",
    "returns": "Возвраты",
}

# Колонки листов Excel-шаблона (spec §5)
PARAMS_COLUMNS: tuple[str, ...] = ("key", "value")
SALES_COLUMNS: tuple[str, ...] = (
    "sku",
    "name",
    "category",
    "channel",
    "qty_sold",
    "gross_revenue",
    "discount",
    "returns_qty",
    "returns_amount",
    "cogs_total",
    "delivery_cost",
    "commission_amount",
    "packaging_cost",
    "return_processing_cost",
    "other_variable_cost",
    "pick_pack_min",
    "storage_m2",
    "volume_l",
    "avg_stock_qty",
    "days_in_stock",
    "data_quality",
)
POOL_COLUMNS: tuple[str, ...] = ("pool", "name", "amount", "driver", "basis", "comment")
REQUIRED_PARAMS: tuple[str, ...] = ("company", "period", "minute_cost")


class MargaError(Exception):
    """Базовая ошибка ядра с понятным пользователю русским сообщением."""


class ValidationError(MargaError):
    """Ошибка валидации входных данных (Excel, параметры, пулы, строки продаж)."""


@dataclass(frozen=True)
class SalesRow:
    """Одна строка листа «Продажи» — один SKU."""

    sku: str
    name: str
    category: str
    channel: str
    qty_sold: float
    gross_revenue: float
    discount: float
    returns_qty: float
    returns_amount: float
    cogs_total: float
    delivery_cost: float
    commission_amount: float
    packaging_cost: float
    return_processing_cost: float
    other_variable_cost: float
    pick_pack_min: float
    storage_m2: float
    volume_l: float
    avg_stock_qty: float
    days_in_stock: float
    data_quality: str = "факт"


@dataclass(frozen=True)
class CostPoolInput:
    """Пул косвенных расходов (строка листа «Расходы»)."""

    pool: str
    name: str
    amount: float
    driver: str
    basis: str
    comment: str = ""


@dataclass(frozen=True)
class AuditInput:
    """Полный вход расчёта: параметры, продажи и пулы расходов."""

    company: str
    period: str
    minute_cost: float
    sales: list[SalesRow] = field(default_factory=list)
    pools: list[CostPoolInput] = field(default_factory=list)
    source: str = "upload"
    audit_id: str | None = None
    created_at: str | None = None
