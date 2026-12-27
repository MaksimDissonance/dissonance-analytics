"""Тесты Excel-шаблона, чтения/валидации книги и CLI-расчёта (engine/excel_io.py, engine/cli.py)."""

from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

import openpyxl
import pytest

from engine.calc import calculate_audit
from engine.excel_io import POOL_COLUMNS, SALES_COLUMNS, read_workbook, write_template
from engine.models import PARAMS_COLUMNS, ValidationError

ROOT = Path(__file__).resolve().parents[2]


# ---------------------------------------------------------------------------
# Вспомогательные функции
# ---------------------------------------------------------------------------

def run_cli(*args: str) -> subprocess.CompletedProcess:
    env = {**os.environ, "PYTHONIOENCODING": "utf-8"}
    return subprocess.run(
        [sys.executable, "-m", "engine.cli", *args],
        cwd=str(ROOT),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=env,
    )


def make_template(path: Path) -> Path:
    write_template(path)
    return path


@pytest.fixture()
def template(tmp_path: Path) -> Path:
    return make_template(tmp_path / "template.xlsx")


def load_wb(path: Path):
    return openpyxl.load_workbook(path)


def col_index(ws, column_name: str) -> int:
    for cell in ws[1]:
        if cell.value == column_name:
            return cell.column
    raise AssertionError(f"Колонка {column_name} не найдена на листе {ws.title}")


def find_row(ws, column_name: str, value) -> int:
    idx = col_index(ws, column_name)
    for row in range(2, ws.max_row + 1):
        if ws.cell(row=row, column=idx).value == value:
            return row
    raise AssertionError(f"Значение {value!r} не найдено в колонке {column_name} на листе {ws.title}")


def set_cell(ws, row: int, column_name: str, value) -> None:
    # Важно: openpyxl.cell(..., value=None) не очищает ячейку, поэтому присваиваем .value явно
    ws.cell(row=row, column=col_index(ws, column_name)).value = value


def delete_header(ws, column_name: str) -> None:
    ws.cell(row=1, column=col_index(ws, column_name)).value = None


def mutate(template: Path, tmp_path: Path, mutate_fn, name: str = "mutated.xlsx") -> Path:
    wb = load_wb(template)
    mutate_fn(wb)
    out = tmp_path / name
    wb.save(out)
    return out


def error_text(exc: pytest.ExceptionInfo) -> str:
    return str(exc.value)


# ---------------------------------------------------------------------------
# Шаблон
# ---------------------------------------------------------------------------

def test_template_has_required_sheets_columns_and_formatting(template: Path):
    wb = load_wb(template)
    assert wb.sheetnames == ["Инструкция", "Параметры", "Продажи", "Расходы"]

    params = wb["Параметры"]
    sales = wb["Продажи"]
    expenses = wb["Расходы"]

    assert [c.value for c in params[1]] == list(PARAMS_COLUMNS)
    assert [c.value for c in sales[1]] == list(SALES_COLUMNS)
    assert [c.value for c in expenses[1]] == list(POOL_COLUMNS)

    # Закреплена шапка
    assert params.freeze_panes == "A2"
    assert sales.freeze_panes == "A2"
    assert expenses.freeze_panes == "A2"

    # Синие заголовки с белым жирным шрифтом
    for ws in (params, sales, expenses):
        header = ws.cell(row=1, column=1)
        assert header.font.bold is True
        rgb = (header.fill.fgColor.rgb or "").upper()
        assert "2563EB" in rgb or "1F4E" in rgb or "2F5597" in rgb, f"Заголовок не синий: {rgb}"

    # Понятные ширины колонок
    for ws in (params, sales, expenses):
        for col_letter, dim in ws.column_dimensions.items():
            assert dim.width and dim.width >= 10, f"Колонка {col_letter} на листе {ws.title} слишком узкая"

    # Примеры: 2 строки продаж и 3 пула расходов
    sales_skus = [sales.cell(row=r, column=1).value for r in range(2, sales.max_row + 1)]
    assert len([s for s in sales_skus if s]) == 2
    expense_drivers = {expenses.cell(row=r, column=col_index(expenses, "driver")).value for r in range(2, expenses.max_row + 1)}
    assert expense_drivers == {"area_days", "pick_pack_min", "unallocated"}
    expense_bases = {expenses.cell(row=r, column=col_index(expenses, "basis")).value for r in range(2, expenses.max_row + 1)}
    assert expense_bases <= {"факт", "оценка", "политика"}
    assert "политика" in expense_bases

    # Параметры заполнены
    param_keys = [params.cell(row=r, column=1).value for r in range(2, params.max_row + 1)]
    assert {"company", "period", "minute_cost"} <= set(param_keys)

    # Валидация значений в выпадающих списках
    sales_validations = " ".join(str(dv.formula1) for dv in sales.data_validations.dataValidation)
    assert "факт" in sales_validations and "оценка" in sales_validations
    expense_validations = " ".join(str(dv.formula1) for dv in expenses.data_validations.dataValidation)
    assert "area_days" in expense_validations and "pick_pack_min" in expense_validations and "unallocated" in expense_validations
    assert "факт" in expense_validations and "политика" in expense_validations

    # Инструкция содержит ключевые правила
    instruction = "\n".join(
        str(cell.value) for row in wb["Инструкция"].iter_rows() for cell in row if cell.value is not None
    )
    assert "без НДС" in instruction
    assert "cogs_total" in instruction and "себестоимость нетто" in instruction.lower()
    assert "area_days" in instruction and "pick_pack_min" in instruction and "unallocated" in instruction
    assert "факт" in instruction and "оценка" in instruction and "политика" in instruction
    assert "gross_revenue" in instruction and "returns_amount" in instruction
    assert "storage_m2" in instruction
    assert "Пример" in instruction or "пример" in instruction

    # Пользовательские пояснения — простым языком; технические имена колонок остаются.
    lowered = instruction.lower()
    assert "аудит" not in lowered
    assert "драйвер" not in lowered
    assert "маржинальн" not in lowered
    assert "полная маржа" not in lowered
    assert "вклад" not in lowered
    assert "SKU" not in instruction  # допустима только колонка sku в нижнем регистре
    assert "sku" in instruction and "driver" in instruction
    assert "area_days" in instruction and "pick_pack_min" in instruction and "unallocated" in instruction


# ---------------------------------------------------------------------------
# Чтение и расчёт
# ---------------------------------------------------------------------------

def test_template_reads_and_calculates_exact_numbers(template: Path):
    data = read_workbook(template)
    assert data.company == "ООО «Ромашка»"
    assert data.period == "IV квартал 2026"
    assert data.minute_cost == 24
    assert data.source == "upload"
    assert [row.sku for row in data.sales] == ["SKU-001", "SKU-002"]
    assert len(data.pools) == 3

    audit = calculate_audit(data)
    assert audit["meta"]["source"] == "upload"
    assert audit["meta"]["id"].startswith("upload-")
    assert audit["meta"]["createdAt"].endswith("Z")
    assert audit["meta"]["currency"] == "RUB"
    assert audit["meta"]["skuCount"] == 2

    s1, s2 = audit["skus"]
    # SKU-001: точные драйверы, стабильный
    assert s1["sku"] == "SKU-001"
    assert s1["revenue"] == 330000
    assert s1["cogs"] == 210000
    assert s1["grossProfit"] == 120000
    assert s1["assemblyCost"] == 4320
    assert s1["variableCosts"] == 24820
    assert s1["contributionProfit"] == 95180
    assert s1["areaDays"] == 540
    assert s1["minutes"] == 180
    # 45000 * 540 / 568.8 = 42721.52 -> 42722 (метод наибольших остатков)
    assert s1["storageCost"] == 42722
    # 12000 * 180 / 330 = 6545.45 -> 6545
    assert s1["fixedLaborCost"] == 6545
    assert s1["allocatedIndirect"] == 49267
    assert s1["fullProfit"] == 45913
    assert s1["status"] == "stable"
    assert s1["dataQuality"] == "факт"

    # SKU-002: прокси по объёму (8 * 120 * 30 / 1000 = 28.8), оценка, донор
    assert s2["sku"] == "SKU-002"
    assert s2["revenue"] == 217500
    assert s2["grossProfit"] == 85500
    assert s2["assemblyCost"] == 3600
    assert s2["variableCosts"] == 72100
    assert s2["contributionProfit"] == 13400
    assert s2["areaDays"] == 28.8
    assert s2["minutes"] == 150
    assert s2["storageCost"] == 2278
    assert s2["fixedLaborCost"] == 5455
    assert s2["allocatedIndirect"] == 7733
    assert s2["fullProfit"] == 5667
    assert s2["status"] == "donor"
    assert s2["dataQuality"] == "оценка"
    assert s2["qualityEstimated"] is True

    summary = audit["summary"]
    assert summary["revenue"] == 547500
    assert summary["cogs"] == 342000
    assert summary["grossProfit"] == 205500
    assert summary["variableCosts"] == 96920
    assert summary["contributionProfit"] == 108580
    assert summary["allocatedIndirect"] == 57000
    assert summary["fullProfit"] == 51580
    assert summary["unallocatedIndirect"] == 30000
    assert summary["fullProfit"] == summary["contributionProfit"] - summary["allocatedIndirect"]
    assert summary["counts"] == {"stars": 0, "donors": 1, "stable": 1, "risk": 0, "ballast": 0}

    pools = {p["id"]: p for p in audit["pools"]}
    assert pools["warehouse"]["allocated"] == 45000
    assert pools["warehouse_labor"]["allocated"] == 12000
    assert pools["admin_it"]["allocated"] == 0
    assert pools["warehouse"]["driver"] == "area_days" and pools["warehouse"]["basis"] == "факт"
    assert pools["warehouse_labor"]["driver"] == "pick_pack_min" and pools["warehouse_labor"]["basis"] == "оценка"
    assert pools["admin_it"]["driver"] == "unallocated" and pools["admin_it"]["basis"] == "политика"

    # Действие: донор SKU-002, доставка 18000 -> 10% = 1800 против склада 773 -> 773
    assert len(audit["actions"]) == 1
    action = audit["actions"][0]
    assert action["id"] == "reduce-delivery-10"
    assert action["priority"] == 1
    assert action["effect"] == 1800
    assert action["skuIds"] == ["SKU-002"]
    assert action["effectLabel"] == "+1,8 тыс. ₽ к прибыли после склада и постоянных зарплат за период"

    json.dumps(audit, allow_nan=False)


def test_modified_cogs_changes_calculation(template: Path, tmp_path: Path):
    def change(wb):
        ws = wb["Продажи"]
        row = find_row(ws, "sku", "SKU-001")
        set_cell(ws, row, "cogs_total", 230000)

    path = mutate(template, tmp_path, change)
    audit = calculate_audit(read_workbook(path))
    s1 = next(s for s in audit["skus"] if s["sku"] == "SKU-001")
    assert s1["cogs"] == 230000
    assert s1["grossProfit"] == 100000
    assert s1["contributionProfit"] == 75180
    assert s1["fullProfit"] == 25913
    assert audit["summary"]["cogs"] == 362000
    assert audit["summary"]["fullProfit"] == 31580


def test_modified_minute_cost_changes_assembly_and_profit(template: Path, tmp_path: Path):
    def change(wb):
        ws = wb["Параметры"]
        row = find_row(ws, "key", "minute_cost")
        set_cell(ws, row, "value", 30)

    path = mutate(template, tmp_path, change)
    audit = calculate_audit(read_workbook(path))
    s1, s2 = audit["skus"]
    assert s1["assemblyCost"] == 5400  # 180 * 30
    assert s2["assemblyCost"] == 4500  # 150 * 30
    assert audit["summary"]["variableCosts"] == 96920 + 1080 + 900
    assert audit["summary"]["contributionProfit"] == 108580 - 1980
    assert audit["summary"]["allocatedIndirect"] == 57000
    assert audit["summary"]["fullProfit"] == 51580 - 1980


def test_fully_empty_rows_are_skipped_and_new_row_is_read(template: Path, tmp_path: Path):
    def change(wb):
        ws = wb["Продажи"]
        # Строка 4 полностью пустая (между примерами и новой строкой) — должна пропускаться
        new_row = ws.max_row + 2
        values = {
            "sku": "SKU-003",
            "name": "Термос 1 л",
            "category": "Кухня и стол",
            "channel": "Розница",
            "qty_sold": 100,
            "gross_revenue": 150000,
            "discount": 5000,
            "returns_qty": 2,
            "returns_amount": 3000,
            "cogs_total": 90000,
            "delivery_cost": 5000,
            "commission_amount": 0,
            "packaging_cost": 2000,
            "return_processing_cost": 500,
            "other_variable_cost": 0,
            "pick_pack_min": 50,
            "storage_m2": 4,
            "volume_l": 0,
            "avg_stock_qty": 0,
            "days_in_stock": 20,
            "data_quality": "факт",
        }
        for key, value in values.items():
            set_cell(ws, new_row, key, value)

    path = mutate(template, tmp_path, change)
    data = read_workbook(path)
    assert [row.sku for row in data.sales] == ["SKU-001", "SKU-002", "SKU-003"]
    audit = calculate_audit(data)
    assert audit["summary"]["skuCount"] == 3
    assert next(s for s in audit["skus"] if s["sku"] == "SKU-003")["revenue"] == 142000


# ---------------------------------------------------------------------------
# Регрессии ревью: строки без sku/pool, десятичная выручка нетто
# ---------------------------------------------------------------------------

@pytest.mark.parametrize(
    "fields",
    [
        {"name": "Это примечание, не товар"},
        {"qty_sold": 10},
        {"category": "Одежда", "channel": "Опт"},
        {"name": "Забыли код", "gross_revenue": 1000, "data_quality": "факт"},
    ],
)
def test_sales_row_with_any_data_but_empty_sku_is_error(template: Path, tmp_path: Path, fields):
    def change(wb):
        ws = wb["Продажи"]
        row = ws.max_row + 1  # строка 4
        for column, value in fields.items():
            set_cell(ws, row, column, value)

    path = mutate(template, tmp_path, change, f"sales-no-sku-{len(fields)}-{abs(hash(str(fields))) % 1000}.xlsx")
    with pytest.raises(ValidationError) as exc:
        read_workbook(path)
    message = error_text(exc)
    assert "Продажи" in message
    assert "строка 4" in message
    assert "sku" in message
    assert "не заполнен код товара" in message


@pytest.mark.parametrize(
    "fields",
    [
        {"name": "Скрытый пул", "amount": 50000, "driver": "unallocated", "basis": "политика"},
        {"amount": 1000},
        {"driver": "pick_pack_min"},
        {"name": "Только название"},
        {"comment": "примечание к строке"},
    ],
)
def test_expense_row_with_any_data_but_empty_pool_is_error(template: Path, tmp_path: Path, fields):
    def change(wb):
        ws = wb["Расходы"]
        row = ws.max_row + 1  # строка 5
        for column, value in fields.items():
            set_cell(ws, row, column, value)

    path = mutate(template, tmp_path, change, f"expense-no-pool-{abs(hash(str(fields))) % 1000}.xlsx")
    with pytest.raises(ValidationError) as exc:
        read_workbook(path)
    message = error_text(exc)
    assert "Расходы" in message
    assert "строка 5" in message
    assert "pool" in message
    assert "не заполнен код группы расходов" in message


def test_fully_empty_rows_in_expenses_are_skipped(template: Path, tmp_path: Path):
    def change(wb):
        ws = wb["Расходы"]
        # Строка 5 пустая, строка 6 — новый корректный пул
        row = ws.max_row + 2
        values = {
            "pool": "warehouse_bonus",
            "name": "Премии складской команды",
            "amount": 5000,
            "driver": "pick_pack_min",
            "basis": "оценка",
            "comment": "",
        }
        for column, value in values.items():
            set_cell(ws, row, column, value)

    path = mutate(template, tmp_path, change)
    data = read_workbook(path)
    assert [pool.pool for pool in data.pools] == ["warehouse", "warehouse_labor", "admin_it", "warehouse_bonus"]
    audit = calculate_audit(data)
    assert audit["summary"]["allocatedIndirect"] == 45000 + 12000 + 5000
    assert audit["summary"]["unallocatedIndirect"] == 30000


def test_zero_net_revenue_with_decimal_fractions_is_accepted_from_excel(template: Path, tmp_path: Path):
    def change(wb):
        ws = wb["Продажи"]
        row = find_row(ws, "sku", "SKU-001")
        values = {
            "gross_revenue": 5132.15,
            "discount": 3745.02,
            "returns_qty": 0,
            "returns_amount": 1387.13,
            "cogs_total": 0,
            "delivery_cost": 0,
            "commission_amount": 0,
            "packaging_cost": 0,
            "return_processing_cost": 0,
            "other_variable_cost": 0,
            "pick_pack_min": 0,
            "storage_m2": 0,
            "volume_l": 0,
            "avg_stock_qty": 0,
            "days_in_stock": 0,
        }
        for column, value in values.items():
            set_cell(ws, row, column, value)

    path = mutate(template, tmp_path, change)
    data = read_workbook(path)
    audit = calculate_audit(data)
    s1 = next(s for s in audit["skus"] if s["sku"] == "SKU-001")
    # 5132.15 − 3745.02 − 1387.13 = 0 (математически), не отрицательная выручка
    assert s1["revenue"] == 0
    assert isinstance(s1["revenue"], int)
    assert s1["grossRevenue"] == 5132
    assert s1["discount"] == 3745
    assert s1["returnsAmount"] == 1387
    assert s1["grossProfit"] == 0
    assert s1["grossMargin"] == 0
    assert s1["fullProfit"] == 0
    assert s1["status"] == "stable"
    json.dumps(audit, allow_nan=False)


def test_tiny_negative_net_revenue_is_rejected_from_excel(template: Path, tmp_path: Path):
    # 100.30 − 40.10 − 60.21 = -0.01 — настоящая отрицательная выручка
    def change(wb):
        ws = wb["Продажи"]
        row = find_row(ws, "sku", "SKU-002")
        values = {
            "gross_revenue": 100.30,
            "discount": 40.10,
            "returns_qty": 0,
            "returns_amount": 60.21,
            "cogs_total": 0,
            "delivery_cost": 0,
            "commission_amount": 0,
            "packaging_cost": 0,
            "return_processing_cost": 0,
            "other_variable_cost": 0,
            "pick_pack_min": 0,
            "storage_m2": 0,
            "volume_l": 0,
            "avg_stock_qty": 0,
            "days_in_stock": 0,
        }
        for column, value in values.items():
            set_cell(ws, row, column, value)

    path = mutate(template, tmp_path, change)
    with pytest.raises(ValidationError) as exc:
        read_workbook(path)
    message = error_text(exc)
    assert "Продажи" in message and "строка 3" in message and "SKU-002" in message
    assert "выручка нетто отрицательная" in message.lower()
    assert "-0,01" in message


def test_instruction_sheet_is_ignored(template: Path, tmp_path: Path):
    def change(wb):
        wb["Инструкция"]["A1"] = "Произвольный текст"
        ws = wb.create_sheet("Черновик")
        ws["A1"] = "лишний лист"

    path = mutate(template, tmp_path, change)
    audit = calculate_audit(read_workbook(path))
    assert audit["summary"]["skuCount"] == 2


# ---------------------------------------------------------------------------
# Ошибки валидации: листы и колонки
# ---------------------------------------------------------------------------

def test_missing_required_sheet_error(template: Path, tmp_path: Path):
    path = mutate(template, tmp_path, lambda wb: wb.remove(wb["Расходы"]))
    with pytest.raises(ValidationError) as exc:
        read_workbook(path)
    message = error_text(exc)
    assert "Расходы" in message
    assert "Параметры" in message and "Продажи" in message

    path2 = mutate(template, tmp_path, lambda wb: wb.remove(wb["Продажи"]), "no-sales.xlsx")
    with pytest.raises(ValidationError) as exc2:
        read_workbook(path2)
    assert "Продажи" in error_text(exc2)


def test_missing_sales_column_error(template: Path, tmp_path: Path):
    def change(wb):
        delete_header(wb["Продажи"], "cogs_total")

    path = mutate(template, tmp_path, change)
    with pytest.raises(ValidationError) as exc:
        read_workbook(path)
    message = error_text(exc)
    assert "Продажи" in message
    assert "cogs_total" in message


def test_missing_expenses_column_error(template: Path, tmp_path: Path):
    def change(wb):
        delete_header(wb["Расходы"], "driver")

    path = mutate(template, tmp_path, change)
    with pytest.raises(ValidationError) as exc:
        read_workbook(path)
    message = error_text(exc)
    assert "Расходы" in message
    assert "driver" in message


def test_missing_params_column_error(template: Path, tmp_path: Path):
    def change(wb):
        delete_header(wb["Параметры"], "value")

    path = mutate(template, tmp_path, change)
    with pytest.raises(ValidationError) as exc:
        read_workbook(path)
    assert "Параметры" in error_text(exc) and "value" in error_text(exc)


# ---------------------------------------------------------------------------
# Ошибки валидации: значения
# ---------------------------------------------------------------------------

def test_blank_or_nan_numeric_field_reports_sheet_row_column(template: Path, tmp_path: Path):
    def blank(wb):
        ws = wb["Продажи"]
        row = find_row(ws, "sku", "SKU-001")
        set_cell(ws, row, "delivery_cost", None)

    path = mutate(template, tmp_path, blank, "blank.xlsx")
    with pytest.raises(ValidationError) as exc:
        read_workbook(path)
    message = error_text(exc)
    assert "Продажи" in message
    assert "строка 2" in message
    assert "delivery_cost" in message
    assert "NaN" in message or "пустое" in message.lower()

    def nan_text(wb):
        ws = wb["Продажи"]
        row = find_row(ws, "sku", "SKU-002")
        set_cell(ws, row, "packaging_cost", "NaN")

    path2 = mutate(template, tmp_path, nan_text, "nan.xlsx")
    with pytest.raises(ValidationError) as exc2:
        read_workbook(path2)
    message2 = error_text(exc2)
    assert "строка 3" in message2 and "packaging_cost" in message2 and "Продажи" in message2

    def text_value(wb):
        ws = wb["Продажи"]
        row = find_row(ws, "sku", "SKU-002")
        set_cell(ws, row, "commission_amount", "нет данных")

    path3 = mutate(template, tmp_path, text_value, "text.xlsx")
    with pytest.raises(ValidationError) as exc3:
        read_workbook(path3)
    message3 = error_text(exc3)
    assert "commission_amount" in message3 and "нет данных" in message3


def test_negative_gross_revenue_error(template: Path, tmp_path: Path):
    def change(wb):
        ws = wb["Продажи"]
        row = find_row(ws, "sku", "SKU-001")
        set_cell(ws, row, "gross_revenue", -100)

    path = mutate(template, tmp_path, change)
    with pytest.raises(ValidationError) as exc:
        read_workbook(path)
    message = error_text(exc)
    assert "Продажи" in message and "строка 2" in message
    assert "gross_revenue" in message
    assert "отрицательн" in message


def test_negative_net_revenue_error(template: Path, tmp_path: Path):
    def change(wb):
        ws = wb["Продажи"]
        row = find_row(ws, "sku", "SKU-001")
        set_cell(ws, row, "discount", 350000)  # 360000 - 350000 - 12000 = -2000

    path = mutate(template, tmp_path, change)
    with pytest.raises(ValidationError) as exc:
        read_workbook(path)
    message = error_text(exc)
    assert "Продажи" in message and "строка 2" in message
    assert "SKU-001" in message
    assert "выручка нетто" in message.lower()
    assert "отрицательн" in message


@pytest.mark.parametrize(
    ("column", "value", "expected"),
    [
        ("qty_sold", 0, "qty_sold"),
        ("qty_sold", -5, "qty_sold"),
        ("cogs_total", -1, "cogs_total"),
        ("days_in_stock", -5, "days_in_stock"),
        ("discount", -1, "discount"),
        ("returns_qty", -1, "returns_qty"),
        ("packaging_cost", -10, "packaging_cost"),
        ("pick_pack_min", -1, "pick_pack_min"),
    ],
)
def test_invalid_numeric_constraints(template: Path, tmp_path: Path, column, value, expected):
    def change(wb):
        ws = wb["Продажи"]
        row = find_row(ws, "sku", "SKU-001")
        set_cell(ws, row, column, value)

    path = mutate(template, tmp_path, change, f"bad-{column}-{value}.xlsx".replace("-", "m"))
    with pytest.raises(ValidationError) as exc:
        read_workbook(path)
    message = error_text(exc)
    assert "Продажи" in message
    assert "строка 2" in message
    assert expected in message


def test_invalid_data_quality_error(template: Path, tmp_path: Path):
    def change(wb):
        ws = wb["Продажи"]
        row = find_row(ws, "sku", "SKU-001")
        set_cell(ws, row, "data_quality", "примерно")

    path = mutate(template, tmp_path, change)
    with pytest.raises(ValidationError) as exc:
        read_workbook(path)
    message = error_text(exc)
    assert "Продажи" in message and "строка 2" in message
    assert "data_quality" in message
    assert "факт" in message and "оценка" in message and "примерно" in message


def test_invalid_driver_and_basis_errors(template: Path, tmp_path: Path):
    def bad_driver(wb):
        ws = wb["Расходы"]
        row = find_row(ws, "pool", "warehouse")
        set_cell(ws, row, "driver", "volume")

    path = mutate(template, tmp_path, bad_driver, "bad-driver.xlsx")
    with pytest.raises(ValidationError) as exc:
        read_workbook(path)
    message = error_text(exc)
    assert "Расходы" in message and "строка 2" in message
    assert "driver" in message and "volume" in message
    assert "area_days" in message and "pick_pack_min" in message and "unallocated" in message

    def bad_basis(wb):
        ws = wb["Расходы"]
        row = find_row(ws, "pool", "admin_it")
        set_cell(ws, row, "basis", "примерно")

    path2 = mutate(template, tmp_path, bad_basis, "bad-basis.xlsx")
    with pytest.raises(ValidationError) as exc2:
        read_workbook(path2)
    message2 = error_text(exc2)
    assert "Расходы" in message2 and "строка 4" in message2
    assert "basis" in message2 and "примерно" in message2
    assert "факт" in message2 and "оценка" in message2 and "политика" in message2


def test_negative_pool_amount_error(template: Path, tmp_path: Path):
    def change(wb):
        ws = wb["Расходы"]
        row = find_row(ws, "pool", "warehouse")
        set_cell(ws, row, "amount", -100)

    path = mutate(template, tmp_path, change)
    with pytest.raises(ValidationError) as exc:
        read_workbook(path)
    message = error_text(exc)
    assert "Расходы" in message and "строка 2" in message and "amount" in message and "отрицательн" in message


def test_params_errors(template: Path, tmp_path: Path):
    def drop_minute_cost(wb):
        ws = wb["Параметры"]
        row = find_row(ws, "key", "minute_cost")
        ws.delete_rows(row)

    path = mutate(template, tmp_path, drop_minute_cost, "no-minute.xlsx")
    with pytest.raises(ValidationError) as exc:
        read_workbook(path)
    assert "Параметры" in error_text(exc) and "minute_cost" in error_text(exc)

    def bad_minute_cost(wb):
        ws = wb["Параметры"]
        row = find_row(ws, "key", "minute_cost")
        set_cell(ws, row, "value", "дорого")

    path2 = mutate(template, tmp_path, bad_minute_cost, "bad-minute.xlsx")
    with pytest.raises(ValidationError) as exc2:
        read_workbook(path2)
    message2 = error_text(exc2)
    assert "Параметры" in message2 and "minute_cost" in message2 and "дорого" in message2

    def negative_minute_cost(wb):
        ws = wb["Параметры"]
        row = find_row(ws, "key", "minute_cost")
        set_cell(ws, row, "value", -5)

    path3 = mutate(template, tmp_path, negative_minute_cost, "negative-minute.xlsx")
    with pytest.raises(ValidationError) as exc3:
        read_workbook(path3)
    assert "minute_cost" in error_text(exc3) and "Параметры" in error_text(exc3)

    def empty_company(wb):
        ws = wb["Параметры"]
        row = find_row(ws, "key", "company")
        set_cell(ws, row, "value", None)

    path4 = mutate(template, tmp_path, empty_company, "no-company.xlsx")
    with pytest.raises(ValidationError) as exc4:
        read_workbook(path4)
    assert "company" in error_text(exc4) and "Параметры" in error_text(exc4)


def test_duplicate_sku_and_pool_errors(template: Path, tmp_path: Path):
    def dup_sku(wb):
        ws = wb["Продажи"]
        row = find_row(ws, "sku", "SKU-002")
        set_cell(ws, row, "sku", "SKU-001")

    path = mutate(template, tmp_path, dup_sku, "dup-sku.xlsx")
    with pytest.raises(ValidationError) as exc:
        read_workbook(path)
    message = error_text(exc)
    assert "SKU-001" in message and "строка 3" in message and "строке 2" in message
    assert "указан дважды" in message

    def dup_pool(wb):
        ws = wb["Расходы"]
        row = find_row(ws, "pool", "admin_it")
        set_cell(ws, row, "pool", "warehouse")

    path2 = mutate(template, tmp_path, dup_pool, "dup-pool.xlsx")
    with pytest.raises(ValidationError) as exc2:
        read_workbook(path2)
    message2 = error_text(exc2)
    assert "warehouse" in message2 and "строка 4" in message2 and "строке 2" in message2
    assert "Расходы" in message2


def test_empty_sales_sheet_error(template: Path, tmp_path: Path):
    def clear(wb):
        ws = wb["Продажи"]
        ws.delete_rows(2, ws.max_row)

    path = mutate(template, tmp_path, clear)
    with pytest.raises(ValidationError) as exc:
        read_workbook(path)
    message = error_text(exc)
    assert "Продажи" in message and "пуст" in message.lower()


def test_corrupted_and_missing_file_errors(tmp_path: Path):
    broken = tmp_path / "broken.xlsx"
    broken.write_text("это не Excel, а просто текст", encoding="utf-8")
    with pytest.raises(ValidationError) as exc:
        read_workbook(broken)
    message = error_text(exc)
    assert "Excel" in message and ".xlsx" in message

    missing = tmp_path / "nope.xlsx"
    with pytest.raises(ValidationError) as exc2:
        read_workbook(missing)
    assert "не найден" in error_text(exc2).lower()


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------

def test_cli_template_and_calculate_roundtrip(tmp_path: Path):
    template_path = tmp_path / "cli-template.xlsx"
    result = run_cli("template", "--out", str(template_path))
    assert result.returncode == 0, result.stderr
    assert template_path.exists()

    # Сгенерированный CLI шаблон читается и даёт те же значения, что и напрямую
    direct = calculate_audit(read_workbook(template_path))
    assert direct["summary"]["revenue"] == 547500

    out_json = tmp_path / "audit.json"
    result2 = run_cli("calculate", "--in", str(template_path), "--out", str(out_json))
    assert result2.returncode == 0, result2.stderr
    assert out_json.exists()
    audit = json.loads(out_json.read_text(encoding="utf-8"))
    assert audit["meta"]["source"] == "upload"
    assert audit["meta"]["company"] == "ООО «Ромашка»"
    assert audit["meta"]["period"] == "IV квартал 2026"
    assert audit["meta"]["skuCount"] == 2
    assert audit["summary"]["revenue"] == 547500
    assert audit["summary"]["fullProfit"] == 51580
    assert len(audit["skus"]) == 2
    assert audit["skus"][0]["sku"] == "SKU-001"
    assert audit["quality"]["score"] == 79


def test_cli_calculate_failure_keeps_existing_output_and_leaves_no_temp_files(tmp_path: Path):
    broken = tmp_path / "broken.xlsx"
    broken.write_text("не excel", encoding="utf-8")
    out_json = tmp_path / "audit.json"
    out_json.write_text("СТАРОЕ СОДЕРЖИМОЕ", encoding="utf-8")

    result = run_cli("calculate", "--in", str(broken), "--out", str(out_json))
    assert result.returncode != 0
    payload = json.loads(result.stderr.strip().splitlines()[-1])
    assert "error" in payload and isinstance(payload["error"], str) and payload["error"]
    assert "Excel" in payload["error"]
    # Старый файл не тронут, временных файлов не осталось
    assert out_json.read_text(encoding="utf-8") == "СТАРОЕ СОДЕРЖИМОЕ"
    leftovers = [p.name for p in tmp_path.iterdir() if p.name.endswith(".tmp")]
    assert leftovers == []


def test_cli_calculate_validation_failure_does_not_create_output(tmp_path: Path):
    template_path = make_template(tmp_path / "template.xlsx")

    def change(wb):
        ws = wb["Продажи"]
        row = find_row(ws, "sku", "SKU-001")
        set_cell(ws, row, "qty_sold", 0)

    bad = mutate(template_path, tmp_path, change, "bad.xlsx")
    out_json = tmp_path / "out.json"
    result = run_cli("calculate", "--in", str(bad), "--out", str(out_json))
    assert result.returncode != 0
    payload = json.loads(result.stderr.strip().splitlines()[-1])
    assert "qty_sold" in payload["error"] and "строка 2" in payload["error"]
    assert not out_json.exists()


def test_cli_error_on_unwritable_output_path(tmp_path: Path):
    # Родительский путь — файл, а не папка: запись должна упасть без частичного файла
    blocker = tmp_path / "blocker"
    blocker.write_text("файл", encoding="utf-8")
    bad_out = blocker / "out.json"
    result = run_cli("demo", "--out", str(bad_out))
    assert result.returncode != 0
    payload = json.loads(result.stderr.strip().splitlines()[-1])
    assert payload["error"]
    assert blocker.is_file() and blocker.read_text(encoding="utf-8") == "файл"
    assert [p.name for p in tmp_path.iterdir()] == ["blocker"]
