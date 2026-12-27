"""Excel-шаблон «Диссонанс Analytics» и чтение загруженной книги (spec §5).

Шаблон: листы «Инструкция», «Параметры», «Продажи», «Расходы».
Чтение: pandas + openpyxl, строгая валидация с русскими сообщениями
(лист, строка, колонка). Лист «Инструкция» игнорируется.
"""

from __future__ import annotations

import io
import math
from numbers import Real
from pathlib import Path
from typing import Any

import pandas as pd
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

from .calc import format_decimal_amount, net_revenue_decimal
from .io_utils import atomic_write_bytes
from .models import (
    BASIS_VALUES,
    DRIVERS,
    PARAMS_COLUMNS,
    POOL_COLUMNS,
    QUALITY_VALUES,
    REQUIRED_PARAMS,
    SALES_COLUMNS,
    AuditInput,
    CostPoolInput,
    SalesRow,
    ValidationError,
)

__all__ = [
    "PARAMS_COLUMNS",
    "POOL_COLUMNS",
    "SALES_COLUMNS",
    "SHEET_INSTRUCTION",
    "SHEET_PARAMS",
    "SHEET_SALES",
    "SHEET_POOLS",
    "REQUIRED_SHEETS",
    "read_workbook",
    "write_template",
    "build_template",
    "EXAMPLE_PARAMS",
    "EXAMPLE_SALES",
    "EXAMPLE_POOLS",
]

SHEET_INSTRUCTION = "Инструкция"
SHEET_PARAMS = "Параметры"
SHEET_SALES = "Продажи"
SHEET_POOLS = "Расходы"
REQUIRED_SHEETS: tuple[str, ...] = (SHEET_PARAMS, SHEET_SALES, SHEET_POOLS)

TEMPLATE_COMPANY = "ООО «Ромашка»"
TEMPLATE_PERIOD = "IV квартал 2026"
TEMPLATE_MINUTE_COST = 24

EXAMPLE_PARAMS: tuple[tuple[str, Any], ...] = (
    ("company", TEMPLATE_COMPANY),
    ("period", TEMPLATE_PERIOD),
    ("minute_cost", TEMPLATE_MINUTE_COST),
)

EXAMPLE_SALES: tuple[tuple[Any, ...], ...] = (
    (
        "SKU-001",
        "Куртка зимняя",
        "Одежда",
        "Опт",
        120,
        360000,
        18000,
        4,
        12000,
        210000,
        14000,
        0,
        5000,
        1500,
        0,
        180,
        12,
        60,
        80,
        45,
        "факт",
    ),
    (
        "SKU-002",
        "Лампа настольная LED",
        "Электроника",
        "Маркетплейс",
        300,
        240000,
        12000,
        15,
        10500,
        132000,
        18000,
        40000,
        6000,
        3500,
        1000,
        150,
        0,
        8,
        120,
        30,
        "оценка",
    ),
)

EXAMPLE_POOLS: tuple[tuple[Any, ...], ...] = (
    (
        "warehouse",
        "Склад (аренда и содержание)",
        45000,
        "area_days",
        "факт",
        "Аренда, коммунальные расходы и охрана склада за период",
    ),
    (
        "warehouse_labor",
        "Складской персонал (сборка и упаковка)",
        12000,
        "pick_pack_min",
        "оценка",
        "Распределяется по минутам сборки; стоимость минуты — в параметре minute_cost",
    ),
    (
        "admin_it",
        "Администрирование и ИТ",
        30000,
        "unallocated",
        "политика",
        "Не распределяется на товары, показывается отдельно как расходы периода",
    ),
)

# ---------------------------------------------------------------------------
# Оформление шаблона
# ---------------------------------------------------------------------------

HEADER_FILL = PatternFill("solid", fgColor="2563EB")
HEADER_FONT = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
HEADER_ALIGNMENT = Alignment(horizontal="center", vertical="center", wrap_text=True)
HEADER_BORDER = Border(bottom=Side(style="thin", color="1E40AF"))
BODY_FONT = Font(name="Calibri", size=11, color="101114")
THIN_BORDER = Border(bottom=Side(style="hair", color="E4E7EC"))

PARAMS_WIDTHS = {"key": 24, "value": 36}
SALES_WIDTHS = {
    "sku": 14,
    "name": 34,
    "category": 20,
    "channel": 15,
    "qty_sold": 11,
    "gross_revenue": 15,
    "discount": 12,
    "returns_qty": 12,
    "returns_amount": 15,
    "cogs_total": 15,
    "delivery_cost": 14,
    "commission_amount": 15,
    "packaging_cost": 14,
    "return_processing_cost": 16,
    "other_variable_cost": 16,
    "pick_pack_min": 13,
    "storage_m2": 12,
    "volume_l": 11,
    "avg_stock_qty": 13,
    "days_in_stock": 13,
    "data_quality": 14,
}
POOL_WIDTHS = {"pool": 20, "name": 40, "amount": 16, "driver": 16, "basis": 13, "comment": 66}

SALES_NUMBER_FORMATS = {
    "qty_sold": "0",
    "gross_revenue": "#,##0",
    "discount": "#,##0",
    "returns_qty": "0",
    "returns_amount": "#,##0",
    "cogs_total": "#,##0",
    "delivery_cost": "#,##0",
    "commission_amount": "#,##0",
    "packaging_cost": "#,##0",
    "return_processing_cost": "#,##0",
    "other_variable_cost": "#,##0",
    "pick_pack_min": "0.00",
    "storage_m2": "0.00",
    "volume_l": "0.00",
    "avg_stock_qty": "0.00",
    "days_in_stock": "0",
}

INSTRUCTION_LINES: tuple[tuple[str, str], ...] = (
    ("title", "Диссонанс Analytics — шаблон для загрузки данных"),
    (
        "subtitle",
        "Заполните листы «Параметры», «Продажи» и «Расходы». Этот лист не загружается и нужен только как подсказка.",
    ),
    ("heading", "Как заполнить"),
    (
        "text",
        "1. «Параметры» — строки key / value: company (название компании), period (период расчёта), "
        "minute_cost (стоимость минуты сборки и упаковки, ₽/мин).",
    ),
    (
        "text",
        "2. «Продажи» — одна строка = один товар. Колонки: sku (код товара), name (название), category "
        "(категория), channel (канал продаж), qty_sold (продано штук), gross_revenue (выручка до скидки и "
        "возвратов), discount (скидка), returns_qty (возвращено штук), returns_amount (сумма возвратов), "
        "cogs_total (себестоимость нетто), delivery_cost (доставка), commission_amount (комиссия), "
        "packaging_cost (упаковка), return_processing_cost (обработка возвратов), other_variable_cost (прочие "
        "переменные расходы), pick_pack_min (минуты сборки и упаковки), storage_m2 (площадь хранения, м²), "
        "volume_l (объём, л), avg_stock_qty (средний остаток, шт.), days_in_stock (дни запаса), data_quality "
        "(качество данных: факт или оценка).",
    ),
    (
        "text",
        "Полностью пустые строки пропускаются. Если в строке есть другие данные, а sku пуст — это ошибка. "
        "Все колонки обязательны, числовые ячейки не должны быть пустыми или содержать NaN.",
    ),
    ("heading", "Правила и определения"),
    ("bullet", "Выручка нетто: revenue = gross_revenue − discount − returns_amount. Все суммы — без НДС, в рублях."),
    ("bullet", "cogs_total — себестоимость нетто проданных товаров после возвратов."),
    (
        "bullet",
        "qty_sold > 0. gross_revenue, discount, returns_amount, cogs_total и остальные затраты и дни запаса "
        "не могут быть отрицательными. Выручка нетто не может быть отрицательной.",
    ),
    ("bullet", "data_quality: «факт» (точные данные из учёта) или «оценка» (приближение)."),
    (
        "bullet",
        "Склад: area_days = storage_m2 × days_in_stock. Если площадь хранения не заполнена (storage_m2 = 0), "
        "она считается по объёму: area_days = volume_l × avg_stock_qty × days_in_stock / 1000, а товар "
        "автоматически помечается как «оценка».",
    ),
    (
        "bullet",
        "Сборка и упаковка: assemblyCost = pick_pack_min × minute_cost; минуты сборки и упаковки указываются "
        "на весь объём продаж товара.",
    ),
    ("heading", "Лист «Расходы» — группы косвенных расходов периода"),
    (
        "text",
        "Колонки: pool (код группы расходов), name (название), amount (сумма, ₽), driver (показатель "
        "распределения расходов), basis (основание), comment (комментарий).",
    ),
    (
        "bullet",
        "driver = area_days — расходы распределяются между товарами пропорционально площади и дням хранения "
        "(area_days = storage_m2 × days_in_stock).",
    ),
    (
        "bullet",
        "driver = pick_pack_min — расходы распределяются пропорционально минутам сборки и упаковки.",
    ),
    (
        "bullet",
        "driver = unallocated — расходы не распределяются на товары и показываются отдельно как расходы периода "
        "(например, администрирование и ИТ).",
    ),
    ("bullet", "basis: «факт», «оценка» или «политика»."),
    ("heading", "Как считается прибыль"),
    ("bullet", "Прибыль после закупки (grossProfit) = revenue − cogs_total."),
    (
        "bullet",
        "Прибыль после переменных расходов (contributionProfit) = прибыль после закупки − упаковка − сборка − "
        "доставка − комиссия − обработка возвратов − прочие переменные расходы; это то, что товар приносит до склада.",
    ),
    (
        "bullet",
        "Прибыль после склада и постоянных зарплат (fullProfit) = прибыль после переменных расходов − расходы "
        "хранения − постоянные зарплаты склада.",
    ),
    ("heading", "Подсказки"),
    (
        "text",
        "В листах «Продажи» и «Расходы» уже есть примеры строк — замените их своими данными или удалите. "
        "Перед загрузкой проверьте, что примерные товары не остались в файле.",
    ),
    ("text", "Цифры в «Диссонанс Analytics» — управленческая оценка для решений, а не бухгалтерская отчётность."),
)


def _style_header(ws, columns: tuple[str, ...], widths: dict[str, int]) -> None:
    for index, column in enumerate(columns, start=1):
        cell = ws.cell(row=1, column=index, value=column)
        cell.fill = HEADER_FILL
        cell.font = HEADER_FONT
        cell.alignment = HEADER_ALIGNMENT
        cell.border = HEADER_BORDER
        ws.column_dimensions[get_column_letter(index)].width = widths.get(column, 14)
    ws.row_dimensions[1].height = 30
    ws.freeze_panes = "A2"


def _write_instruction(ws) -> None:
    ws.sheet_view.showGridLines = False
    ws.column_dimensions["A"].width = 128
    ws.column_dimensions["B"].width = 3
    ws.sheet_properties.tabColor = "94A3B8"
    row = 1
    for style, text in INSTRUCTION_LINES:
        cell = ws.cell(row=row, column=1, value=text)
        cell.alignment = Alignment(wrap_text=True, vertical="top")
        if style == "title":
            cell.font = Font(name="Calibri", size=18, bold=True, color="101114")
            ws.row_dimensions[row].height = 28
        elif style == "subtitle":
            cell.font = Font(name="Calibri", size=11, color="667085")
            ws.row_dimensions[row].height = 34
        elif style == "heading":
            cell.font = Font(name="Calibri", size=12, bold=True, color="2563EB")
            ws.row_dimensions[row].height = 24
        elif style == "bullet":
            cell.value = "•  " + text
            cell.font = Font(name="Calibri", size=11, color="101114")
            lines = max(1, math.ceil(len(text) / 118))
            ws.row_dimensions[row].height = 16 * lines + 4
        else:
            cell.font = Font(name="Calibri", size=11, color="101114")
            lines = max(1, math.ceil(len(text) / 118))
            ws.row_dimensions[row].height = 16 * lines + 4
        row += 1


def _add_list_validation(
    ws,
    column_letter: str,
    first_row: int,
    last_row: int,
    options: tuple[str, ...],
    title: str,
    prompt: str,
) -> None:
    validation = DataValidation(
        type="list",
        formula1='"' + ",".join(options) + '"',
        allow_blank=False,
        showErrorMessage=True,
        showInputMessage=True,
        errorStyle="stop",
        errorTitle="Недопустимое значение",
        error=f"Допустимые значения: {', '.join(options)}.",
        promptTitle=title,
        prompt=prompt,
    )
    ws.add_data_validation(validation)
    validation.add(f"{column_letter}{first_row}:{column_letter}{last_row}")


def build_template() -> Workbook:
    """Собрать книгу-шаблон в памяти."""
    wb = Workbook()
    instructions = wb.active
    instructions.title = SHEET_INSTRUCTION
    _write_instruction(instructions)

    # --- Параметры ---
    params = wb.create_sheet(SHEET_PARAMS)
    params.sheet_properties.tabColor = "60A5FA"
    _style_header(params, PARAMS_COLUMNS, PARAMS_WIDTHS)
    for offset, (key, value) in enumerate(EXAMPLE_PARAMS, start=2):
        key_cell = params.cell(row=offset, column=1, value=key)
        key_cell.font = Font(name="Calibri", size=11, bold=True, color="101114")
        value_cell = params.cell(row=offset, column=2, value=value)
        value_cell.font = BODY_FONT
        value_cell.alignment = Alignment(horizontal="left")
        if key == "minute_cost":
            value_cell.number_format = "#,##0.00"

    # --- Продажи ---
    sales = wb.create_sheet(SHEET_SALES)
    sales.sheet_properties.tabColor = "2563EB"
    _style_header(sales, SALES_COLUMNS, SALES_WIDTHS)
    for row_offset, row_values in enumerate(EXAMPLE_SALES, start=2):
        for col_index, (column, value) in enumerate(zip(SALES_COLUMNS, row_values), start=1):
            cell = sales.cell(row=row_offset, column=col_index, value=value)
            cell.font = BODY_FONT
            cell.border = THIN_BORDER
            if column in SALES_NUMBER_FORMATS:
                cell.number_format = SALES_NUMBER_FORMATS[column]
                cell.alignment = Alignment(horizontal="right")
            elif column == "data_quality":
                cell.alignment = Alignment(horizontal="center")
    sales.auto_filter.ref = f"A1:{get_column_letter(len(SALES_COLUMNS))}{1 + len(EXAMPLE_SALES)}"
    _add_list_validation(
        sales,
        get_column_letter(SALES_COLUMNS.index("data_quality") + 1),
        2,
        500,
        QUALITY_VALUES,
        "data_quality",
        "Укажите «факт», если показатели точные, или «оценка», если это приближение.",
    )

    # --- Расходы ---
    pools = wb.create_sheet(SHEET_POOLS)
    pools.sheet_properties.tabColor = "2563EB"
    _style_header(pools, POOL_COLUMNS, POOL_WIDTHS)
    for row_offset, row_values in enumerate(EXAMPLE_POOLS, start=2):
        for col_index, (column, value) in enumerate(zip(POOL_COLUMNS, row_values), start=1):
            cell = pools.cell(row=row_offset, column=col_index, value=value)
            cell.font = BODY_FONT
            cell.border = THIN_BORDER
            if column == "amount":
                cell.number_format = "#,##0"
                cell.alignment = Alignment(horizontal="right")
            elif column in ("driver", "basis"):
                cell.alignment = Alignment(horizontal="center")
    pools.auto_filter.ref = f"A1:{get_column_letter(len(POOL_COLUMNS))}{1 + len(EXAMPLE_POOLS)}"
    _add_list_validation(
        pools,
        get_column_letter(POOL_COLUMNS.index("driver") + 1),
        2,
        200,
        DRIVERS,
        "driver",
        "Показатель распределения расходов: area_days, pick_pack_min или unallocated.",
    )
    _add_list_validation(
        pools,
        get_column_letter(POOL_COLUMNS.index("basis") + 1),
        2,
        200,
        BASIS_VALUES,
        "basis",
        "Основание: факт, оценка или политика.",
    )

    wb.active = 0
    return wb


def write_template(path: str | Path) -> None:
    """Записать Excel-шаблон по пути ``path`` атомарно."""
    wb = build_template()
    buffer = io.BytesIO()
    wb.save(buffer)
    atomic_write_bytes(path, buffer.getvalue())


# ---------------------------------------------------------------------------
# Чтение книги
# ---------------------------------------------------------------------------

SALES_NUMERIC_COLUMNS: tuple[str, ...] = (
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
)

SALES_NUMERIC_LABELS: dict[str, str] = {
    "qty_sold": "количество проданных единиц",
    "gross_revenue": "выручка брутто",
    "discount": "скидка",
    "returns_qty": "количество возвратов",
    "returns_amount": "сумма возвратов",
    "cogs_total": "себестоимость",
    "delivery_cost": "стоимость доставки",
    "commission_amount": "комиссия",
    "packaging_cost": "упаковка",
    "return_processing_cost": "обработка возвратов",
    "other_variable_cost": "прочие переменные расходы",
    "pick_pack_min": "минуты сборки и упаковки",
    "storage_m2": "площадь хранения",
    "volume_l": "объём",
    "avg_stock_qty": "средний остаток",
    "days_in_stock": "дни запаса",
}


def _is_real(value: Any) -> bool:
    return isinstance(value, Real) and not isinstance(value, bool)


def _is_empty(value: Any) -> bool:
    if value is None:
        return True
    if isinstance(value, str):
        return value.strip() == ""
    if _is_real(value):
        try:
            return math.isnan(float(value))
        except (TypeError, ValueError):
            return False
    try:
        if value is pd.NA or value is pd.NaT:
            return True
    except (AttributeError, TypeError):
        pass
    return False


def _text(value: Any) -> str:
    if _is_empty(value):
        return ""
    if isinstance(value, str):
        return value.strip()
    if isinstance(value, bool):
        return "TRUE" if value else "FALSE"
    if _is_real(value):
        number = float(value)
        if number.is_integer():
            return str(int(number))
        return repr(number)
    return str(value).strip()


def _fmt_num(value: float) -> str:
    number = float(value)
    if math.isfinite(number) and number.is_integer():
        return str(int(number))
    return f"{number:.4f}".rstrip("0").rstrip(".").replace(".", ",")


class _Table:
    """Позиционный доступ к строкам листа с проверкой обязательных колонок."""

    def __init__(self, sheet: str, df: pd.DataFrame, required: tuple[str, ...]):
        self.sheet = sheet
        headers = ["" if _is_empty(col) else str(col).strip() for col in df.columns]
        missing = [column for column in required if column not in headers]
        if missing:
            raise ValidationError(
                f"Лист «{sheet}»: не хватает обязательных колонок: "
                + ", ".join(f"«{column}»" for column in missing)
                + "."
            )
        self.index: dict[str, int] = {}
        for position, header in enumerate(headers):
            if header in required and header not in self.index:
                self.index[header] = position
        # (номер строки Excel, значения строки) — шапка занимает строку 1
        self.rows: list[tuple[int, tuple[Any, ...]]] = [
            (position, tuple(values)) for position, values in enumerate(df.itertuples(index=False, name=None), start=2)
        ]


def _number(value: Any, sheet: str, row: int, column: str) -> float:
    where = f"Лист «{sheet}», строка {row}, колонка «{column}»"
    if _is_empty(value):
        raise ValidationError(f"{where}: пустое значение или NaN — ожидается число.")
    if isinstance(value, bool):
        raise ValidationError(f"{where}: ожидается число, получено логическое значение.")
    if _is_real(value):
        number = float(value)
    elif isinstance(value, str):
        cleaned = value.strip().replace("\u00a0", "").replace(" ", "").replace(",", ".")
        try:
            number = float(cleaned)
        except ValueError:
            raise ValidationError(f"{where}: ожидается число, получено «{value.strip()}».") from None
    else:
        raise ValidationError(f"{where}: ожидается число, получено «{value}».")
    if not math.isfinite(number):
        raise ValidationError(f"{where}: значение NaN или бесконечность недопустимо — ожидается конечное число.")
    return number


def _required_text(value: Any, sheet: str, row: int, column: str, label: str) -> str:
    text = _text(value)
    if not text:
        raise ValidationError(
            f"Лист «{sheet}», строка {row}, колонка «{column}»: не заполнено обязательное поле ({label})."
        )
    return text


def _row_has_other_data(values: tuple[Any, ...], table: "_Table", primary_column: str) -> bool:
    """Заполнена ли в строке хотя бы одна значимая колонка, кроме ``primary_column``.

    Нужна, чтобы не пропускать молча строки без кода (sku / pool), в которых есть
    другие данные: иначе такая группа расходов или товар исчезли бы из расчёта и исказили прибыль.
    """
    for column, position in table.index.items():
        if column == primary_column:
            continue
        if not _is_empty(values[position]):
            return True
    return False


def _load_sheets(src: Path) -> dict[str, pd.DataFrame]:
    if not src.exists():
        raise ValidationError(f"Файл не найден: «{src}». Проверьте путь к выгрузке Excel.")
    if src.is_dir():
        raise ValidationError(f"Путь «{src}» указывает на папку, а не на файл Excel (.xlsx).")
    try:
        sheets = pd.read_excel(src, sheet_name=None, engine="openpyxl", dtype=object)
    except Exception as exc:  # noqa: BLE001 — любую ошибку чтения показываем по-русски
        raise ValidationError(
            "Не удалось открыть файл Excel (.xlsx). Убедитесь, что это корректная книга Excel, "
            "сохранённая в формате .xlsx, и что файл не повреждён."
        ) from exc
    return sheets


def _check_required_sheets(sheets: dict[str, pd.DataFrame]) -> None:
    missing = [name for name in REQUIRED_SHEETS if name not in sheets]
    if missing:
        listed = ", ".join(f"«{name}»" for name in missing)
        expected = ", ".join(f"«{name}»" for name in REQUIRED_SHEETS)
        word = "листа" if len(missing) == 1 else "листов"
        raise ValidationError(
            f"В файле нет обязательного {word}: {listed}. Ожидаются листы: {expected}. "
            "Скачайте шаблон «Диссонанс Analytics» и перенесите данные на его листы."
        )


def _read_params(sheets: dict[str, pd.DataFrame]) -> tuple[str, str, float]:
    table = _Table(SHEET_PARAMS, sheets[SHEET_PARAMS], PARAMS_COLUMNS)
    raw: dict[str, tuple[Any, int]] = {}
    for excel_row, values in table.rows:
        key = _text(values[table.index["key"]]).lower()
        if not key:
            continue
        raw[key] = (values[table.index["value"]], excel_row)

    labels = {
        "company": "название компании",
        "period": "период расчёта",
        "minute_cost": "стоимость минуты сборки, ₽",
    }
    for required in REQUIRED_PARAMS:
        if required not in raw:
            raise ValidationError(
                f"Лист «{SHEET_PARAMS}»: не найден обязательный параметр «{required}» ({labels[required]})."
            )

    texts: dict[str, str] = {}
    for key in ("company", "period"):
        value, excel_row = raw[key]
        text = _text(value)
        if not text:
            raise ValidationError(
                f"Лист «{SHEET_PARAMS}», строка {excel_row}, колонка «value»: не заполнен параметр "
                f"«{key}» ({labels[key]})."
            )
        texts[key] = text

    value, excel_row = raw["minute_cost"]
    try:
        minute_cost = _number(value, SHEET_PARAMS, excel_row, "value")
    except ValidationError as exc:
        raise ValidationError(f"Параметр «minute_cost»: {exc}") from None
    if minute_cost < 0:
        raise ValidationError(
            f"Лист «{SHEET_PARAMS}», строка {excel_row}, колонка «value»: minute_cost не может быть "
            f"отрицательным (сейчас {_fmt_num(minute_cost)})."
        )
    return texts["company"], texts["period"], minute_cost


def _read_sales(sheets: dict[str, pd.DataFrame]) -> list[SalesRow]:
    table = _Table(SHEET_SALES, sheets[SHEET_SALES], SALES_COLUMNS)
    rows: list[SalesRow] = []
    seen: dict[str, int] = {}

    for excel_row, values in table.rows:
        def cell(column: str, _values=values) -> Any:
            return _values[table.index[column]]

        sku = _text(cell("sku"))
        if not sku:
            if _row_has_other_data(values, table, "sku"):
                raise ValidationError(
                    f"Лист «{SHEET_SALES}», строка {excel_row}, колонка «sku»: не заполнен код товара, хотя в строке "
                    "есть другие данные. Заполните sku или очистите строку."
                )
            # Полностью пустые строки (все значимые колонки пусты) пропускаются
            continue
        if sku in seen:
            raise ValidationError(
                f"Лист «{SHEET_SALES}», строка {excel_row}: товар «{sku}» указан дважды — впервые в строке "
                f"{seen[sku]}. Код товара (sku) должен быть уникальным."
            )
        seen[sku] = excel_row

        name = _required_text(cell("name"), SHEET_SALES, excel_row, "name", "название товара")
        category = _required_text(cell("category"), SHEET_SALES, excel_row, "category", "категория")
        channel = _required_text(cell("channel"), SHEET_SALES, excel_row, "channel", "канал продаж")

        numbers = {
            column: _number(cell(column), SHEET_SALES, excel_row, column) for column in SALES_NUMERIC_COLUMNS
        }

        if numbers["qty_sold"] <= 0:
            raise ValidationError(
                f"Лист «{SHEET_SALES}», строка {excel_row}, колонка «qty_sold»: количество проданных единиц "
                f"должно быть больше 0 (сейчас {_fmt_num(numbers['qty_sold'])})."
            )
        for column in SALES_NUMERIC_COLUMNS:
            if column == "qty_sold":
                continue
            if numbers[column] < 0:
                raise ValidationError(
                    f"Лист «{SHEET_SALES}», строка {excel_row}, колонка «{column}»: значение не может быть "
                    f"отрицательным ({SALES_NUMERIC_LABELS[column]}: {_fmt_num(numbers[column])})."
                )

        data_quality = _required_text(cell("data_quality"), SHEET_SALES, excel_row, "data_quality", "качество данных")
        if data_quality not in QUALITY_VALUES:
            raise ValidationError(
                f"Лист «{SHEET_SALES}», строка {excel_row}, колонка «data_quality»: допустимы значения «факт» или "
                f"«оценка», получено «{data_quality}»."
            )

        # Точная десятичная проверка: 5132.15 − 3745.02 − 1387.13 математически равно 0,
        # хотя float-вычитание даёт -1e-13 и раньше ложно отклоняло такую строку.
        net_revenue = net_revenue_decimal(numbers["gross_revenue"], numbers["discount"], numbers["returns_amount"])
        if net_revenue < 0:
            raise ValidationError(
                f"Лист «{SHEET_SALES}», строка {excel_row} (товар «{sku}»): выручка нетто отрицательная: "
                f"gross_revenue − discount − returns_amount = {format_decimal_amount(net_revenue)} ₽. "
                "Уменьшите скидку или сумму возвратов."
            )

        rows.append(
            SalesRow(
                sku=sku,
                name=name,
                category=category,
                channel=channel,
                qty_sold=numbers["qty_sold"],
                gross_revenue=numbers["gross_revenue"],
                discount=numbers["discount"],
                returns_qty=numbers["returns_qty"],
                returns_amount=numbers["returns_amount"],
                cogs_total=numbers["cogs_total"],
                delivery_cost=numbers["delivery_cost"],
                commission_amount=numbers["commission_amount"],
                packaging_cost=numbers["packaging_cost"],
                return_processing_cost=numbers["return_processing_cost"],
                other_variable_cost=numbers["other_variable_cost"],
                pick_pack_min=numbers["pick_pack_min"],
                storage_m2=numbers["storage_m2"],
                volume_l=numbers["volume_l"],
                avg_stock_qty=numbers["avg_stock_qty"],
                days_in_stock=numbers["days_in_stock"],
                data_quality=data_quality,
            )
        )

    if not rows:
        raise ValidationError(
            f"Лист «{SHEET_SALES}» пуст: нет ни одной строки с заполненным sku. Добавьте хотя бы один товар."
        )
    return rows


def _read_pools(sheets: dict[str, pd.DataFrame]) -> list[CostPoolInput]:
    table = _Table(SHEET_POOLS, sheets[SHEET_POOLS], POOL_COLUMNS)
    pools: list[CostPoolInput] = []
    seen: dict[str, int] = {}

    for excel_row, values in table.rows:
        def cell(column: str, _values=values) -> Any:
            return _values[table.index[column]]

        pool_id = _text(cell("pool"))
        if not pool_id:
            if _row_has_other_data(values, table, "pool"):
                raise ValidationError(
                    f"Лист «{SHEET_POOLS}», строка {excel_row}, колонка «pool»: не заполнен код группы расходов, "
                    "хотя в строке есть другие данные. Заполните pool или очистите строку."
                )
            # Полностью пустые строки (все значимые колонки пусты) пропускаются
            continue
        if pool_id in seen:
            raise ValidationError(
                f"Лист «{SHEET_POOLS}», строка {excel_row}: группа расходов «{pool_id}» указана дважды — впервые "
                f"в строке {seen[pool_id]}. Код группы расходов (pool) должен быть уникальным."
            )
        seen[pool_id] = excel_row

        name = _required_text(cell("name"), SHEET_POOLS, excel_row, "name", "название группы расходов")
        amount = _number(cell("amount"), SHEET_POOLS, excel_row, "amount")
        if amount < 0:
            raise ValidationError(
                f"Лист «{SHEET_POOLS}», строка {excel_row}, колонка «amount»: значение не может быть отрицательным "
                f"(сумма группы расходов: {_fmt_num(amount)})."
            )

        driver = _required_text(cell("driver"), SHEET_POOLS, excel_row, "driver", "показатель распределения")
        if driver not in DRIVERS:
            raise ValidationError(
                f"Лист «{SHEET_POOLS}», строка {excel_row}, колонка «driver»: недопустимый показатель "
                f"распределения «{driver}». Допустимо: {', '.join(DRIVERS)}."
            )

        basis = _required_text(cell("basis"), SHEET_POOLS, excel_row, "basis", "основание")
        if basis not in BASIS_VALUES:
            raise ValidationError(
                f"Лист «{SHEET_POOLS}», строка {excel_row}, колонка «basis»: недопустимое основание «{basis}». "
                f"Допустимо: {', '.join(BASIS_VALUES)}."
            )

        comment = _text(cell("comment"))
        pools.append(
            CostPoolInput(
                pool=pool_id,
                name=name,
                amount=amount,
                driver=driver,
                basis=basis,
                comment=comment,
            )
        )
    return pools


def read_workbook(path: str | Path) -> AuditInput:
    """Прочитать и провалидировать Excel-книгу по шаблону «Диссонанс Analytics».

    Возвращает ``AuditInput`` с ``source="upload"``; id и createdAt будут
    сгенерированы расчётом. При любой проблеме бросает ``ValidationError``
    с русским сообщением, где указаны лист, строка и колонка.
    """
    src = Path(path)
    sheets = _load_sheets(src)
    _check_required_sheets(sheets)
    company, period, minute_cost = _read_params(sheets)
    sales = _read_sales(sheets)
    pools = _read_pools(sheets)
    return AuditInput(
        company=company,
        period=period,
        minute_cost=minute_cost,
        sales=sales,
        pools=pools,
        source="upload",
        audit_id=None,
        created_at=None,
    )
