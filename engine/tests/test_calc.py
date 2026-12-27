"""Тесты ядра расчёта прибыльности SKU (engine/calc.py)."""

from __future__ import annotations

import json
import math

import pytest

from engine.calc import (
    calculate_audit,
    classify_status,
    items_count,
    items_count_genitive,
    items_dative,
    items_genitive,
    items_nominative,
)
from engine.models import AuditInput, CostPoolInput, SalesRow, ValidationError


# ---------------------------------------------------------------------------
# Вспомогательные конструкторы
# ---------------------------------------------------------------------------

def make_row(**overrides) -> SalesRow:
    base = dict(
        sku="SKU-1",
        name="Товар 1",
        category="Категория",
        channel="Опт",
        qty_sold=100,
        gross_revenue=120000,
        discount=10000,
        returns_qty=10,
        returns_amount=10000,
        cogs_total=60000,
        delivery_cost=8000,
        commission_amount=0,
        packaging_cost=2000,
        return_processing_cost=1000,
        other_variable_cost=500,
        pick_pack_min=200,
        storage_m2=10,
        volume_l=0,
        avg_stock_qty=0,
        days_in_stock=30,
        data_quality="факт",
    )
    base.update(overrides)
    return SalesRow(**base)


def row_a() -> SalesRow:
    """Стабильный SKU с точными драйверами."""
    return make_row()


def row_b() -> SalesRow:
    """Рисковый SKU: площадь не задана -> прокси по объёму, dataQuality = оценка."""
    return make_row(
        sku="SKU-2",
        name="Товар Б",
        category="Категория 2",
        channel="Маркетплейс",
        qty_sold=50,
        gross_revenue=72000,
        discount=6000,
        returns_qty=5,
        returns_amount=6000,
        cogs_total=42000,
        delivery_cost=9000,
        commission_amount=3000,
        packaging_cost=1500,
        return_processing_cost=500,
        other_variable_cost=0,
        pick_pack_min=50,
        storage_m2=0,
        volume_l=40,
        avg_stock_qty=100,
        days_in_stock=25,
        data_quality="факт",
    )


def make_pools() -> list[CostPoolInput]:
    return [
        CostPoolInput(pool="warehouse", name="Склад", amount=10000, driver="area_days", basis="факт", comment=""),
        CostPoolInput(
            pool="warehouse_labor",
            name="Складской персонал",
            amount=3000,
            driver="pick_pack_min",
            basis="оценка",
            comment="",
        ),
        CostPoolInput(
            pool="admin_it",
            name="Администрирование и ИТ",
            amount=2000,
            driver="unallocated",
            basis="политика",
            comment="",
        ),
    ]


def make_input(sales=None, pools=None, minute_cost=20, **overrides) -> AuditInput:
    data = dict(
        company="ООО «Тест»",
        period="I квартал 2026",
        minute_cost=minute_cost,
        sales=sales if sales is not None else [row_a(), row_b()],
        pools=pools if pools is not None else make_pools(),
        source="upload",
        audit_id="test-audit",
        created_at="2026-01-01T00:00:00Z",
    )
    data.update(overrides)
    return AuditInput(**data)


def action_dataset() -> AuditInput:
    """4 SKU: звезда, донор, риск, балласт. Все драйверы = 100, цены/затраты подобраны точно."""
    common = dict(
        qty_sold=100,
        packaging_cost=10000,
        pick_pack_min=100,
        storage_m2=10,
        days_in_stock=10,
        volume_l=0,
        avg_stock_qty=0,
        data_quality="факт",
    )
    star = make_row(
        **common,
        sku="SKU-S",
        name="Звезда",
        discount=0,
        returns_qty=0,
        returns_amount=0,
        gross_revenue=1000000,
        cogs_total=600000,
        delivery_cost=40000,
        commission_amount=30000,
        return_processing_cost=4000,
        other_variable_cost=5000,
    )
    donor = make_row(
        **common,
        sku="SKU-D",
        name="Донор",
        discount=0,
        returns_qty=0,
        returns_amount=0,
        gross_revenue=1000000,
        cogs_total=880000,
        delivery_cost=20000,
        commission_amount=5000,
        return_processing_cost=5000,
        other_variable_cost=4000,
    )
    risk = make_row(
        **common,
        sku="SKU-R",
        name="Риск",
        gross_revenue=520000,
        discount=10000,
        returns_qty=5,
        returns_amount=10000,
        cogs_total=350000,
        delivery_cost=121000,
        commission_amount=10000,
        return_processing_cost=5000,
        other_variable_cost=2000,
    )
    ballast = make_row(
        **common,
        sku="SKU-B",
        name="Балласт",
        gross_revenue=525000,
        discount=5000,
        returns_qty=10,
        returns_amount=20000,
        cogs_total=470000,
        delivery_cost=18000,
        commission_amount=70000,
        return_processing_cost=8000,
        other_variable_cost=2000,
    )
    pools = [
        CostPoolInput(pool="warehouse", name="Склад", amount=6000, driver="area_days", basis="факт", comment=""),
        CostPoolInput(
            pool="warehouse_labor", name="Складской персонал", amount=4000, driver="pick_pack_min", basis="оценка", comment=""
        ),
        CostPoolInput(
            pool="admin_it", name="Администрирование и ИТ", amount=1000, driver="unallocated", basis="политика", comment=""
        ),
    ]
    return AuditInput(
        company="ООО «Тест»",
        period="I квартал 2026",
        minute_cost=10,
        sales=[star, donor, risk, ballast],
        pools=pools,
        source="upload",
        audit_id="actions-test",
        created_at="2026-01-01T00:00:00Z",
    )


def sku_by_id(audit: dict, sku: str) -> dict:
    return next(item for item in audit["skus"] if item["sku"] == sku)


def walk_numbers(value):
    if isinstance(value, dict):
        for item in value.values():
            yield from walk_numbers(item)
    elif isinstance(value, list):
        for item in value:
            yield from walk_numbers(item)
    elif isinstance(value, bool):
        yield value
    elif isinstance(value, (int, float)):
        yield value


# ---------------------------------------------------------------------------
# Точный расчёт на маленьком наборе
# ---------------------------------------------------------------------------

def test_two_sku_dataset_exact_calculation():
    audit = calculate_audit(make_input())

    a = sku_by_id(audit, "SKU-1")
    b = sku_by_id(audit, "SKU-2")

    # --- SKU A: стабильный ---
    assert a["revenue"] == 100000
    assert a["grossProfit"] == 40000
    assert a["grossMargin"] == pytest.approx(0.4, abs=1e-9)
    assert a["assemblyCost"] == 4000
    assert a["variableCosts"] == 15500
    assert a["contributionProfit"] == 24500
    assert a["contributionMargin"] == pytest.approx(0.245, abs=1e-9)
    assert a["areaDays"] == 300
    assert a["minutes"] == 200
    assert a["storageCost"] == 7500
    assert a["fixedLaborCost"] == 2400
    assert a["allocatedIndirect"] == 9900
    assert a["fullProfit"] == 14600
    assert a["fullMargin"] == pytest.approx(0.146, abs=1e-9)
    assert a["status"] == "stable"
    assert a["statusLabel"] == "Стабильный"
    assert a["revenueShare"] == pytest.approx(0.625, abs=1e-9)
    assert a["profitShare"] == 1.0
    assert a["topDriver"] == {"key": "cogs", "label": "Закупка", "amount": 60000, "shareOfRevenue": 0.6}
    assert a["returnRate"] == pytest.approx(10 / 110, abs=1e-6)
    assert a["unitPrice"] == pytest.approx(1000.0, abs=0.01)
    assert a["unitFullCost"] == pytest.approx(854.0, abs=0.01)
    assert a["breakevenPrice"] == pytest.approx(854.0, abs=0.01)
    assert a["priceLiftToBreakeven"] == 0
    assert a["dataQuality"] == "факт"
    assert a["qualityEstimated"] is False
    assert a["actionTitle"] == "Сохранять и контролировать прибыль"
    assert a["actionType"] == "keep"
    assert a["actionEffect"] == 0
    assert a["packagingCost"] == 2000
    assert a["deliveryCost"] == 8000
    assert a["commission"] == 0
    assert a["returnsCost"] == 1000

    # --- SKU B: риск, proxied storage ---
    assert b["revenue"] == 60000
    assert b["grossProfit"] == 18000
    assert b["grossMargin"] == pytest.approx(0.3, abs=1e-9)
    assert b["assemblyCost"] == 1000
    assert b["variableCosts"] == 15000
    assert b["contributionProfit"] == 3000
    assert b["contributionMargin"] == pytest.approx(0.05, abs=1e-9)
    assert b["areaDays"] == 100  # 40 * 100 * 25 / 1000
    assert b["minutes"] == 50
    assert b["storageCost"] == 2500
    assert b["fixedLaborCost"] == 600
    assert b["allocatedIndirect"] == 3100
    assert b["fullProfit"] == -100
    assert b["fullMargin"] == pytest.approx(-100 / 60000, abs=1e-6)
    assert b["status"] == "risk"
    assert b["statusLabel"] == "Съедает прибыль"
    assert b["revenueShare"] == pytest.approx(0.375, abs=1e-9)
    assert b["profitShare"] == 0.0
    assert b["topDriver"]["key"] == "cogs"
    assert b["topDriver"]["amount"] == 42000
    assert b["topDriver"]["shareOfRevenue"] == pytest.approx(0.7, abs=1e-9)
    assert b["returnRate"] == pytest.approx(5 / 55, abs=1e-6)
    assert b["unitPrice"] == pytest.approx(1200.0, abs=0.01)
    assert b["unitFullCost"] == pytest.approx(60100 / 50, abs=0.01)
    assert b["breakevenPrice"] == pytest.approx(60100 / 50, abs=0.01)
    assert b["priceLiftToBreakeven"] == pytest.approx(100 / 60000, abs=1e-6)
    assert b["dataQuality"] == "оценка"
    assert b["qualityEstimated"] is True
    assert b["actionTitle"] == "Поднять цену или снизить затраты"
    assert b["actionType"] == "price_up"
    assert b["actionEffect"] == 100

    # --- инсайты ---
    assert "Закупка" in a["insight"] and "60%" in a["insight"]
    assert "остаётся 14,6% выручки" in a["insight"] and "14 600 ₽" in a["insight"]
    assert "70%" in b["insight"] and "в минус на 100 ₽" in b["insight"]


def test_two_sku_dataset_summary_and_pools():
    audit = calculate_audit(make_input())
    summary = audit["summary"]

    assert summary["revenue"] == 160000
    assert summary["cogs"] == 102000
    assert summary["grossProfit"] == 58000
    assert summary["grossMargin"] == pytest.approx(58000 / 160000, abs=1e-9)
    assert summary["variableCosts"] == 30500
    assert summary["contributionProfit"] == 27500
    assert summary["contributionMargin"] == pytest.approx(27500 / 160000, abs=1e-9)
    assert summary["allocatedIndirect"] == 13000
    assert summary["fullProfit"] == 14500
    assert summary["fullMargin"] == pytest.approx(14500 / 160000, abs=1e-9)
    assert summary["unallocatedIndirect"] == 2000
    assert summary["skuCount"] == 2
    assert summary["riskCount"] == 1
    assert summary["negativeContributionCount"] == 0
    assert summary["counts"] == {"stars": 0, "donors": 0, "stable": 1, "risk": 1, "ballast": 0}
    assert summary["top10ProfitShare"] == 1.0
    assert summary["totalDiscount"] == 16000
    assert summary["totalReturns"] == 15
    assert summary["totalReturnsAmount"] == 16000
    # Алгебра: fullProfit = contributionProfit - allocatedIndirect
    assert summary["fullProfit"] == summary["contributionProfit"] - summary["allocatedIndirect"]

    pools = {pool["id"]: pool for pool in audit["pools"]}
    assert list(pools) == ["warehouse", "warehouse_labor", "admin_it"]

    warehouse = pools["warehouse"]
    assert warehouse["name"] == "Склад"
    assert warehouse["amount"] == 10000
    assert warehouse["allocated"] == 10000
    assert warehouse["driver"] == "area_days"
    assert warehouse["driverLabel"] == "Площадь × дни хранения"
    assert warehouse["basis"] == "факт"
    assert warehouse["method"]

    labor = pools["warehouse_labor"]
    assert labor["driver"] == "pick_pack_min"
    assert labor["driverLabel"] == "Минуты сборки и упаковки"
    assert labor["allocated"] == 3000
    assert labor["basis"] == "оценка"

    admin = pools["admin_it"]
    assert admin["driver"] == "unallocated"
    assert admin["driverLabel"] == "Не распределяется на товары"
    assert admin["allocated"] == 0
    assert admin["basis"] == "политика"
    assert admin["amount"] == 2000

    # Пулы сходятся с аллокациями SKU
    skus = audit["skus"]
    assert sum(s["storageCost"] for s in skus) == warehouse["allocated"]
    assert sum(s["fixedLaborCost"] for s in skus) == labor["allocated"]
    assert sum(s["allocatedIndirect"] for s in skus) == summary["allocatedIndirect"]


def test_two_sku_dataset_actions():
    audit = calculate_audit(make_input())
    actions = audit["actions"]

    assert [a["priority"] for a in actions] == [1, 2]
    price, logistics = actions

    assert price["id"] == "price-risk-zone"
    assert price["title"] == "Поднять цену для 1 товара из зоны риска"
    assert price["effect"] == 100
    assert price["effectLabel"] == "+100 ₽ к прибыли после склада и постоянных зарплат за период"
    assert price["owner"] == "Коммерческий директор"
    assert price["confidence"] == "средняя"
    assert price["icon"] == "price"
    assert price["skuIds"] == ["SKU-2"]
    assert "1 товар из зоны риска теряет" in price["description"] and "100" in price["description"]
    assert "Коммерческий директор" in price["description"]

    assert logistics["id"] == "reduce-delivery-10"
    assert logistics["title"] == "Снизить стоимость доставки на 10%"
    assert logistics["effect"] == 900  # 10% от 9000 доставки SKU-2 больше, чем 10% от 3100 склада
    assert logistics["effectLabel"] == "+900 ₽ к прибыли после склада и постоянных зарплат за период"
    assert logistics["owner"] == "Логистика"
    assert logistics["confidence"] == "средняя"
    assert logistics["icon"] == "truck"
    assert logistics["skuIds"] == ["SKU-2"]
    assert "10%" in logistics["description"] and "Логистика" in logistics["description"]


def test_two_sku_dataset_quality():
    audit = calculate_audit(make_input())
    quality = audit["quality"]

    # score = round(100 * (0.4*1 + 0.25*0.625 + 0.2*(13000/15000) + 0.15*0.75)) = 84
    assert quality["score"] == 84
    assert quality["status"] == "medium"

    coverage = {item["key"]: item for item in quality["coverage"]}
    assert list(coverage) == ["cogs", "drivers", "pools", "checks"]
    assert coverage["cogs"]["value"] == 1.0
    assert coverage["drivers"]["value"] == 0.625
    assert coverage["pools"]["value"] == pytest.approx(13000 / 15000, abs=1e-4)
    assert coverage["checks"]["value"] == 0.75
    for item in quality["coverage"]:
        assert item["label"] and item["detail"]

    estimated_issue = next(i for i in quality["issues"] if i["skuIds"] == ["SKU-2"])
    assert estimated_issue["severity"] == "warning"
    assert "1 товара" in estimated_issue["title"] and "оценк" in estimated_issue["title"].lower()
    assert "Для 1 товара" in estimated_issue["description"]

    unallocated_issue = next(i for i in quality["issues"] if i["skuIds"] == [])
    assert unallocated_issue["severity"] == "info"
    assert "2 000" in unallocated_issue["description"]

    assert len(quality["checks"]) == 4
    statuses = [check["status"] for check in quality["checks"]]
    assert statuses.count("pass") == 3
    assert statuses.count("warning") == 1
    for check in quality["checks"]:
        assert check["name"] and check["detail"]

    assert len(quality["assumptions"]) >= 3
    for assumption in quality["assumptions"]:
        assert assumption["title"] and assumption["description"]
        assert assumption["basis"] in {"факт", "оценка", "политика"}


def test_meta_passthrough_and_defaults():
    audit = calculate_audit(make_input())
    meta = audit["meta"]
    assert meta == {
        "id": "test-audit",
        "company": "ООО «Тест»",
        "period": "I квартал 2026",
        "createdAt": "2026-01-01T00:00:00Z",
        "source": "upload",
        "currency": "RUB",
        "skuCount": 2,
        "methodologyVersion": audit["meta"]["methodologyVersion"],
    }
    assert meta["methodologyVersion"]

    # Без явного id/createdAt генерируются значения по умолчанию для загрузки
    default_audit = calculate_audit(make_input(audit_id=None, created_at=None))
    assert default_audit["meta"]["source"] == "upload"
    assert default_audit["meta"]["id"].startswith("upload-")
    assert "T" in default_audit["meta"]["createdAt"]
    assert default_audit["meta"]["createdAt"].endswith("Z")

    # Демо-режим сохраняет переданные id/createdAt/source
    demo_audit = calculate_audit(make_input(audit_id="demo-x", created_at="2026-12-26T09:00:00.000Z", source="demo"))
    assert demo_audit["meta"]["source"] == "demo"
    assert demo_audit["meta"]["id"] == "demo-x"
    assert demo_audit["meta"]["createdAt"] == "2026-12-26T09:00:00.000Z"


# ---------------------------------------------------------------------------
# Статусы
# ---------------------------------------------------------------------------

@pytest.mark.parametrize(
    ("contribution", "full_profit", "full_margin", "revenue_share", "expected"),
    [
        (-1, -100, -0.2, 0.5, "ballast"),
        (-1, 100, 0.2, 0.5, "ballast"),  # вклад отрицательный -> всегда балласт
        (0, -1, -0.01, 0.5, "risk"),
        (10, -1, -0.01, 0.5, "risk"),
        (10, 1, 0.15, 0.5, "star"),
        (10, 1, 0.25, 0.001, "star"),
        (10, 1, 0.1499, 0.5, "stable"),
        (10, 1, 0.0799, 0.04, "donor"),
        (10, 1, 0.0799, 0.0399, "stable"),
        (10, 1, 0.08, 0.5, "stable"),
        (10, 0, 0.0, 0.05, "donor"),
        (10, 0, 0.0, 0.0, "stable"),
    ],
)
def test_classify_status(contribution, full_profit, full_margin, revenue_share, expected):
    assert classify_status(contribution, full_profit, full_margin, revenue_share) == expected


def test_status_labels_in_result():
    audit = calculate_audit(action_dataset())
    labels = {s["sku"]: (s["status"], s["statusLabel"]) for s in audit["skus"]}
    assert labels == {
        "SKU-S": ("star", "Лидер по прибыли"),
        "SKU-D": ("donor", "Мало прибыли"),
        "SKU-R": ("risk", "Съедает прибыль"),
        "SKU-B": ("ballast", "Убыток до склада"),
    }


def test_russian_item_plural_forms():
    assert [items_nominative(n) for n in (1, 2, 3, 4, 5, 9, 11, 12, 14, 21, 22, 25, 36)] == [
        "товар", "товара", "товара", "товара", "товаров", "товаров",
        "товаров", "товаров", "товаров", "товар", "товара", "товаров", "товаров",
    ]
    assert items_count(1) == "1 товар"
    assert items_count(2) == "2 товара"
    assert items_count(9) == "9 товаров"
    assert items_count_genitive(1) == "1 товара"
    assert items_count_genitive(2) == "2 товаров"
    assert items_genitive(1) == "товара"
    assert items_genitive(2) == "товаров"
    assert items_dative(1) == "товару"
    assert items_dative(2) == "товарам"


# ---------------------------------------------------------------------------
# Звезда / донор / риск / балласт: действия и эффекты
# ---------------------------------------------------------------------------

def test_four_archetypes_values_and_actions():
    audit = calculate_audit(action_dataset())
    s = sku_by_id(audit, "SKU-S")
    d = sku_by_id(audit, "SKU-D")
    r = sku_by_id(audit, "SKU-R")
    b = sku_by_id(audit, "SKU-B")

    # Звезда
    assert s["contributionProfit"] == 310000
    assert s["allocatedIndirect"] == 2500
    assert s["fullProfit"] == 307500
    assert s["fullMargin"] == pytest.approx(0.3075, abs=1e-9)
    assert s["actionTitle"] == "Растить: расширять полку и канал"
    assert s["actionType"] == "grow"
    assert s["actionEffect"] == 31000
    assert s["profitShare"] == pytest.approx(307500 / 380000, abs=1e-6)

    # Донор
    assert d["contributionProfit"] == 75000
    assert d["fullProfit"] == 72500
    assert d["fullMargin"] == pytest.approx(0.0725, abs=1e-9)
    assert d["actionTitle"] == "Пересмотреть цену и закупку"
    assert d["actionType"] == "rebalance"
    assert d["actionEffect"] == 30000
    assert d["profitShare"] == pytest.approx(72500 / 380000, abs=1e-6)

    # Риск
    assert r["contributionProfit"] == 1000
    assert r["fullProfit"] == -1500
    assert r["fullMargin"] == pytest.approx(-0.003, abs=1e-9)
    assert r["priceLiftToBreakeven"] == pytest.approx(0.003, abs=1e-6)
    assert r["actionTitle"] == "Поднять цену или снизить затраты"
    assert r["actionType"] == "price_up"
    assert r["actionEffect"] == 1500
    assert r["profitShare"] == 0.0
    assert "в минус на 1 500 ₽" in r["insight"]

    # Балласт
    assert b["contributionProfit"] == -79000
    assert b["fullProfit"] == -81500
    assert b["actionTitle"] == "Вывести или сменить закупку"
    assert b["actionType"] == "exit"
    assert b["actionEffect"] == 79000
    assert b["priceLiftToBreakeven"] == pytest.approx(81500 / 500000, abs=1e-6)
    assert "отрицательн" in b["insight"] and "79 000 ₽" in b["insight"]

    # Сводка
    summary = audit["summary"]
    assert summary["revenue"] == 3000000
    assert summary["cogs"] == 2300000
    assert summary["grossProfit"] == 700000
    assert summary["variableCosts"] == 393000
    assert summary["contributionProfit"] == 307000
    assert summary["allocatedIndirect"] == 10000
    assert summary["fullProfit"] == 297000
    assert summary["unallocatedIndirect"] == 1000
    assert summary["counts"] == {"stars": 1, "donors": 1, "stable": 0, "risk": 1, "ballast": 1}
    assert summary["riskCount"] == 1
    assert summary["negativeContributionCount"] == 1
    assert summary["top10ProfitShare"] == 1.0

    # Глобальные действия: 3 штуки, приоритеты 1..3
    actions = audit["actions"]
    assert [a["priority"] for a in actions] == [1, 2, 3]
    assert [a["id"] for a in actions] == ["price-risk-zone", "reduce-delivery-10", "exit-ballast"]

    price, delivery, exit_action = actions
    assert price["title"] == "Поднять цену для 1 товара из зоны риска"
    assert price["effect"] == 1500
    assert price["effectLabel"] == "+1,5 тыс. ₽ к прибыли после склада и постоянных зарплат за период"
    assert price["owner"] == "Коммерческий директор"
    assert price["confidence"] == "средняя"
    assert price["icon"] == "price"
    assert price["skuIds"] == ["SKU-R"]

    assert delivery["title"] == "Снизить стоимость доставки на 10%"
    # risk/donor: доставка 121000 + 20000 = 141000 -> 14100; склад+сборка 2500+2500=5000 -> 500
    assert delivery["effect"] == 14100
    assert delivery["effectLabel"] == "+14,1 тыс. ₽ к прибыли после склада и постоянных зарплат за период"
    assert delivery["owner"] == "Логистика"
    assert delivery["confidence"] == "средняя"
    assert delivery["icon"] == "truck"
    assert delivery["skuIds"] == ["SKU-R", "SKU-D"]

    assert exit_action["title"] == "Вывести 1 товар, убыточный до склада"
    assert exit_action["effect"] == 79000
    assert exit_action["effectLabel"] == "+79 тыс. ₽ к прибыли после склада и постоянных зарплат за период"
    assert exit_action["owner"] == "Коммерческий директор"
    assert exit_action["confidence"] == "высокая"
    assert exit_action["icon"] == "exit"
    assert exit_action["skuIds"] == ["SKU-B"]

    for action in actions:
        assert action["description"]
        assert "₽" in action["description"]
        assert "Коммерческий директор" in action["description"] or "Логистика" in action["description"]

    assert "1 товар с отрицательной прибылью" in exit_action["description"]
    assert "теряет 79 000 ₽" in exit_action["description"]
    assert "1 товар из зоны риска теряет 1 500 ₽" in price["description"]


def test_logistics_action_prefers_warehouse_when_storage_saving_is_larger():
    data = action_dataset()
    # Резко снижаем доставку у risk/donor (комиссию увеличиваем на ту же сумму,
    # чтобы статусы и вклады не изменились) — склад+сборка становятся большим пулом.
    sales = []
    for row in data.sales:
        if row.sku == "SKU-R":
            row = SalesRow(**{**row.__dict__, "delivery_cost": 1000, "commission_amount": 130000})
        elif row.sku == "SKU-D":
            row = SalesRow(**{**row.__dict__, "delivery_cost": 1000, "commission_amount": 24000})
        sales.append(row)
    audit = calculate_audit(AuditInput(**{**data.__dict__, "sales": sales}))

    delivery_action_absent = all(a["id"] != "reduce-delivery-10" for a in audit["actions"])
    assert delivery_action_absent
    warehouse = next(a for a in audit["actions"] if a["id"] == "reduce-warehouse-10")
    # risk/donor: storage+labor = 2500 + 2500 = 5000 -> 500; доставка 1000+1000 = 2000 -> 200
    assert warehouse["title"] == "Сократить складские расходы на 10%"
    assert warehouse["effect"] == 500
    assert warehouse["owner"] == "Склад"
    assert warehouse["confidence"] == "средняя"
    assert warehouse["icon"] == "truck"
    assert sorted(warehouse["skuIds"]) == ["SKU-D", "SKU-R"]
    assert "Склад" in warehouse["description"]


def test_no_actions_when_no_risk_donor_or_ballast():
    # Один стабильный SKU: ни риска, ни доноров, ни балласта
    row = make_row(
        sku="ONLY",
        qty_sold=100,
        gross_revenue=120000,
        discount=10000,
        returns_amount=10000,
        cogs_total=70000,  # gross 30000 - variable 15500 = 14500 -> fullMargin 14,5% (stable)
        delivery_cost=8000,
        packaging_cost=2000,
        return_processing_cost=1000,
        other_variable_cost=500,
        pick_pack_min=200,
        storage_m2=10,
        days_in_stock=30,
    )
    audit = calculate_audit(
        make_input(
            sales=[row],
            pools=[CostPoolInput(pool="admin", name="Администрация", amount=1000, driver="unallocated", basis="политика")],
        )
    )
    only = sku_by_id(audit, "ONLY")
    assert only["fullMargin"] == pytest.approx(0.145, abs=1e-9)
    assert only["status"] == "stable"
    assert audit["actions"] == []


# ---------------------------------------------------------------------------
# topDriver
# ---------------------------------------------------------------------------

def test_top_driver_selects_largest_cost_and_handles_ties():
    # delivery — крупнейшая статья
    row = make_row(
        sku="D",
        qty_sold=10,
        gross_revenue=100000,
        discount=0,
        returns_amount=0,
        cogs_total=20000,
        delivery_cost=30000,
        commission_amount=0,
        packaging_cost=1000,
        return_processing_cost=5000,
        other_variable_cost=0,
        pick_pack_min=0,
        storage_m2=0,
        volume_l=0,
        days_in_stock=0,
    )
    audit = calculate_audit(make_input(sales=[row], pools=[], minute_cost=0))
    sku = sku_by_id(audit, "D")
    assert sku["topDriver"] == {"key": "delivery", "label": "Доставка", "amount": 30000, "shareOfRevenue": 0.3}
    assert "Доставка" in sku["insight"]

    # storage — крупнейшая статья за счёт распределения пула
    row2 = make_row(
        sku="S",
        qty_sold=10,
        gross_revenue=100000,
        discount=0,
        returns_amount=0,
        cogs_total=10000,
        delivery_cost=5000,
        commission_amount=0,
        packaging_cost=1000,
        return_processing_cost=0,
        other_variable_cost=0,
        pick_pack_min=0,
        storage_m2=10,
        days_in_stock=30,
    )
    audit2 = calculate_audit(
        make_input(
            sales=[row2],
            pools=[CostPoolInput(pool="wh", name="Склад", amount=40000, driver="area_days", basis="факт")],
            minute_cost=0,
        )
    )
    sku2 = sku_by_id(audit2, "S")
    assert sku2["topDriver"] == {"key": "storage", "label": "Хранение", "amount": 40000, "shareOfRevenue": 0.4}

    # returns — крупнейшая статья
    row3 = make_row(
        sku="R",
        qty_sold=10,
        gross_revenue=100000,
        discount=0,
        returns_amount=0,
        cogs_total=10000,
        delivery_cost=5000,
        commission_amount=0,
        packaging_cost=1000,
        return_processing_cost=20000,
        other_variable_cost=0,
        pick_pack_min=50,
        storage_m2=0,
        volume_l=0,
        days_in_stock=0,
    )
    audit3 = calculate_audit(make_input(sales=[row3], pools=[], minute_cost=20))
    sku3 = sku_by_id(audit3, "R")
    assert sku3["assemblyCost"] == 1000
    assert sku3["topDriver"] == {"key": "returns", "label": "Возвраты", "amount": 20000, "shareOfRevenue": 0.2}

    # assembly — крупнейшая статья
    row4 = make_row(
        sku="A",
        qty_sold=10,
        gross_revenue=100000,
        discount=0,
        returns_amount=0,
        cogs_total=10000,
        delivery_cost=5000,
        commission_amount=0,
        packaging_cost=1000,
        return_processing_cost=0,
        other_variable_cost=0,
        pick_pack_min=100,
        storage_m2=0,
        volume_l=0,
        days_in_stock=0,
    )
    audit4 = calculate_audit(make_input(sales=[row4], pools=[], minute_cost=200))
    sku4 = sku_by_id(audit4, "A")
    assert sku4["assemblyCost"] == 20000
    assert sku4["topDriver"]["key"] == "assembly"
    assert sku4["topDriver"]["label"] == "Сборка и упаковка"


# ---------------------------------------------------------------------------
# Аллокация и инварианты
# ---------------------------------------------------------------------------

def test_rounding_allocations_sum_exactly_to_pool_amounts():
    # 3 одинаковых SKU, пул 10000 на 3 не делится нацело; минуты 100 на 3 пула 5000
    rows = [
        make_row(
            sku=f"SKU-{i}",
            qty_sold=10,
            gross_revenue=100000,
            discount=0,
            returns_amount=0,
            cogs_total=40000,
            delivery_cost=5000,
            packaging_cost=1000,
            return_processing_cost=0,
            other_variable_cost=0,
            pick_pack_min=100,
            storage_m2=10,
            days_in_stock=10,
            data_quality="факт",
        )
        for i in range(1, 4)
    ]
    pools = [
        CostPoolInput(pool="wh", name="Склад", amount=10000, driver="area_days", basis="факт"),
        CostPoolInput(pool="labor", name="Персонал", amount=5000, driver="pick_pack_min", basis="оценка"),
        CostPoolInput(pool="admin", name="Администрация", amount=700, driver="unallocated", basis="политика"),
    ]
    audit = calculate_audit(make_input(sales=rows, pools=pools))
    skus = audit["skus"]
    storage = [s["storageCost"] for s in skus]
    labor = [s["fixedLaborCost"] for s in skus]
    assert sum(storage) == 10000
    assert sorted(storage) == [3333, 3333, 3334]
    assert sum(labor) == 5000
    assert sorted(labor) == [1666, 1667, 1667]
    assert audit["summary"]["allocatedIndirect"] == 15000
    assert audit["summary"]["unallocatedIndirect"] == 700
    for s in skus:
        assert s["allocatedIndirect"] == s["storageCost"] + s["fixedLaborCost"]
        assert s["fullProfit"] == s["contributionProfit"] - s["allocatedIndirect"]

    # Детерминированность: остаток уходит первому по порядку при равных дробях
    audit_again = calculate_audit(make_input(sales=rows, pools=pools))
    assert [s["storageCost"] for s in audit_again["skus"]] == storage


def test_summary_equals_sums_of_rounded_skus_with_fractional_inputs():
    rows = [
        make_row(
            sku="F-1",
            qty_sold=7,
            gross_revenue=100003.33,
            discount=3333.33,
            returns_qty=1,
            returns_amount=1111.11,
            cogs_total=50001.17,
            delivery_cost=4321.9,
            commission_amount=1234.56,
            packaging_cost=777.77,
            return_processing_cost=333.33,
            other_variable_cost=111.11,
            pick_pack_min=17.3,
            storage_m2=3.7,
            days_in_stock=11.2,
            data_quality="факт",
        ),
        make_row(
            sku="F-2",
            qty_sold=13,
            gross_revenue=55000.5,
            discount=1000.25,
            returns_qty=2,
            returns_amount=700.7,
            cogs_total=30000.9,
            delivery_cost=6000.1,
            commission_amount=2200.4,
            packaging_cost=900.9,
            return_processing_cost=410.2,
            other_variable_cost=50.05,
            pick_pack_min=40.6,
            storage_m2=2.3,
            days_in_stock=23.4,
            data_quality="оценка",
        ),
    ]
    audit = calculate_audit(make_input(sales=rows, minute_cost=17.35))
    summary = audit["summary"]
    skus = audit["skus"]

    money_fields = [
        "grossRevenue",
        "discount",
        "returnsAmount",
        "revenue",
        "cogs",
        "grossProfit",
        "packagingCost",
        "assemblyCost",
        "deliveryCost",
        "commission",
        "returnsCost",
        "variableCosts",
        "contributionProfit",
        "storageCost",
        "fixedLaborCost",
        "allocatedIndirect",
        "fullProfit",
    ]
    for field in money_fields:
        for s in skus:
            assert isinstance(s[field], int), f"{field} должен быть целым числом рублей"
            assert not isinstance(s[field], bool)

    assert summary["revenue"] == sum(s["revenue"] for s in skus)
    assert summary["cogs"] == sum(s["cogs"] for s in skus)
    assert summary["grossProfit"] == sum(s["grossProfit"] for s in skus)
    assert summary["variableCosts"] == sum(s["variableCosts"] for s in skus)
    assert summary["contributionProfit"] == sum(s["contributionProfit"] for s in skus)
    assert summary["allocatedIndirect"] == sum(s["allocatedIndirect"] for s in skus)
    assert summary["fullProfit"] == sum(s["fullProfit"] for s in skus)
    assert summary["totalDiscount"] == sum(s["discount"] for s in skus)
    assert summary["totalReturnsAmount"] == sum(s["returnsAmount"] for s in skus)
    assert summary["totalReturns"] == sum(s["returnsQty"] for s in skus)
    assert summary["fullProfit"] == summary["contributionProfit"] - summary["allocatedIndirect"]

    other_costs = {"F-1": 111, "F-2": 50}  # other_variable_cost входит в variableCosts, но не выводится полем
    for s in skus:
        components = (
            s["packagingCost"]
            + s["assemblyCost"]
            + s["deliveryCost"]
            + s["commission"]
            + s["returnsCost"]
        )
        assert s["variableCosts"] == components + other_costs[s["sku"]]
        assert s["fullProfit"] == s["contributionProfit"] - s["storageCost"] - s["fixedLaborCost"]
        assert s["grossProfit"] == s["revenue"] - s["cogs"]
        assert s["contributionProfit"] == s["grossProfit"] - s["variableCosts"]
        assert s["allocatedIndirect"] == s["storageCost"] + s["fixedLaborCost"]
        assert s["assemblyCost"] == round(s["minutes"] * 17.35)

    json.dumps(audit, allow_nan=False)


def test_zero_driver_pools_stay_unallocated():
    rows = [
        make_row(
            sku="Z-1",
            gross_revenue=200000,
            discount=0,
            returns_amount=0,
            cogs_total=100000,
            delivery_cost=0,
            packaging_cost=0,
            return_processing_cost=0,
            other_variable_cost=0,
            pick_pack_min=0,
            storage_m2=0,
            volume_l=0,
            avg_stock_qty=0,
            days_in_stock=30,
        ),
        make_row(
            sku="Z-2",
            qty_sold=60,
            gross_revenue=150000,
            discount=0,
            returns_amount=0,
            cogs_total=90000,
            delivery_cost=0,
            packaging_cost=0,
            return_processing_cost=0,
            other_variable_cost=0,
            pick_pack_min=0,
            storage_m2=0,
            volume_l=0,
            avg_stock_qty=0,
            days_in_stock=10,
        ),
    ]
    pools = [
        CostPoolInput(pool="warehouse", name="Склад", amount=1000, driver="area_days", basis="факт"),
        CostPoolInput(pool="labor", name="Персонал", amount=500, driver="pick_pack_min", basis="оценка"),
        CostPoolInput(pool="admin", name="Администрация", amount=200, driver="unallocated", basis="политика"),
    ]
    audit = calculate_audit(make_input(sales=rows, pools=pools, minute_cost=10))

    for pool in audit["pools"]:
        assert pool["allocated"] == 0
        assert "0" in pool["method"] or "распредел" in pool["method"].lower()
    for s in audit["skus"]:
        assert s["storageCost"] == 0
        assert s["fixedLaborCost"] == 0
        assert s["allocatedIndirect"] == 0
        # storage_m2 = 0 -> прокси по объёму (нулевой) -> оценка
        assert s["dataQuality"] == "оценка"
        assert s["qualityEstimated"] is True
        assert s["areaDays"] == 0

    summary = audit["summary"]
    assert summary["allocatedIndirect"] == 0
    assert summary["unallocatedIndirect"] == 1700
    assert summary["fullProfit"] == summary["contributionProfit"]

    quality = audit["quality"]
    coverage = {c["key"]: c for c in quality["coverage"]}
    assert coverage["pools"]["value"] == 0
    assert coverage["drivers"]["value"] == 0

    pool_check = next(c for c in quality["checks"] if "Расходы распределены" in c["name"])
    assert pool_check["status"] == "warning"
    # 2 пула с нулевым драйвером -> два предупреждения + оценка + нераспределённые
    zero_issues = [i for i in quality["issues"] if "нулев" in i["title"].lower() or "нулев" in i["description"].lower()]
    assert len(zero_issues) >= 2
    assert all(i["severity"] == "warning" for i in zero_issues)


def test_zero_amount_pool_is_not_counted_as_allocated():
    rows = [row_a()]
    pools = [
        CostPoolInput(pool="warehouse", name="Склад", amount=0, driver="area_days", basis="факт"),
        CostPoolInput(pool="admin", name="Администрация", amount=500, driver="unallocated", basis="политика"),
    ]
    audit = calculate_audit(make_input(sales=rows, pools=pools))
    warehouse = audit["pools"][0]
    assert warehouse["allocated"] == 0
    assert audit["summary"]["allocatedIndirect"] == 0
    assert audit["summary"]["unallocatedIndirect"] == 500
    assert sku_by_id(audit, "SKU-1")["storageCost"] == 0


def test_higher_cost_reduces_profit_one_to_one():
    base = calculate_audit(make_input(sales=[row_a()], pools=[]))
    modified_row = make_row(cogs_total=70000)
    modified = calculate_audit(make_input(sales=[modified_row], pools=[]))
    base_sku = base["skus"][0]
    mod_sku = modified["skus"][0]
    assert mod_sku["grossProfit"] == base_sku["grossProfit"] - 10000
    assert mod_sku["contributionProfit"] == base_sku["contributionProfit"] - 10000
    assert mod_sku["fullProfit"] == base_sku["fullProfit"] - 10000


# ---------------------------------------------------------------------------
# Нулевая выручка, отсутствие положительной прибыли, отсутствие NaN
# ---------------------------------------------------------------------------

def test_zero_revenue_and_no_positive_profit_are_safe():
    zero_1 = make_row(
        sku="Z-1",
        qty_sold=10,
        gross_revenue=0,
        discount=0,
        returns_qty=0,
        returns_amount=0,
        cogs_total=0,
        delivery_cost=0,
        commission_amount=0,
        packaging_cost=0,
        return_processing_cost=0,
        other_variable_cost=0,
        pick_pack_min=0,
        storage_m2=10,
        days_in_stock=10,
        data_quality="факт",
    )
    zero_2 = make_row(
        sku="Z-2",
        qty_sold=5,
        gross_revenue=0,
        discount=0,
        returns_qty=0,
        returns_amount=0,
        cogs_total=0,
        delivery_cost=0,
        commission_amount=0,
        packaging_cost=0,
        return_processing_cost=0,
        other_variable_cost=0,
        pick_pack_min=0,
        storage_m2=0,
        volume_l=0,
        avg_stock_qty=0,
        days_in_stock=0,
        data_quality="факт",
    )
    pools = [
        CostPoolInput(pool="warehouse", name="Склад", amount=1000, driver="area_days", basis="факт"),
        CostPoolInput(pool="admin", name="Администрация", amount=500, driver="unallocated", basis="политика"),
    ]
    audit = calculate_audit(make_input(sales=[zero_1, zero_2], pools=pools, minute_cost=10))
    summary = audit["summary"]
    z1, z2 = audit["skus"]

    assert summary["revenue"] == 0
    assert summary["grossMargin"] == 0
    assert summary["contributionMargin"] == 0
    assert summary["fullMargin"] == 0
    assert summary["top10ProfitShare"] is None
    assert summary["allocatedIndirect"] == 1000
    assert summary["unallocatedIndirect"] == 500

    # Z-1 получает весь пул склада -> риск с нулевой выручкой
    assert z1["status"] == "risk"
    assert z1["fullProfit"] == -1000
    assert z1["fullMargin"] == 0
    assert z1["grossMargin"] == 0
    assert z1["contributionMargin"] == 0
    # topDriver выбирается по сумме (хранение 1000 ₽), а доля в нулевой выручке = 0
    assert z1["topDriver"] == {"key": "storage", "label": "Хранение", "amount": 1000, "shareOfRevenue": 0}
    assert z1["priceLiftToBreakeven"] == 0
    assert z1["unitPrice"] == 0
    assert z1["unitFullCost"] == 100.0  # (0 + 0 + 1000) / 10 шт.
    assert z1["breakevenPrice"] == 100.0
    assert z1["actionEffect"] == 1000
    assert z1["revenueShare"] == 0
    assert z1["profitShare"] == 0

    # Z-2 без драйверов и затрат -> стабильный с нулевой прибылью
    assert z2["status"] == "stable"
    assert z2["fullProfit"] == 0
    assert z2["topDriver"]["shareOfRevenue"] == 0
    assert z2["priceLiftToBreakeven"] == 0

    quality = audit["quality"]
    assert 0 <= quality["score"] <= 100
    assert quality["score"] == 25  # 100 * (0.2*1000/1500 + 0.15*0.75) = 24.58 -> 25
    assert quality["status"] == "low"

    # Никаких NaN/бесконечностей
    for number in walk_numbers(audit):
        if isinstance(number, float):
            assert math.isfinite(number)
    json.dumps(audit, allow_nan=False)


def test_no_indirect_pools_is_supported():
    audit = calculate_audit(make_input(sales=[row_b()], pools=[]))
    sku = audit["skus"][0]
    assert sku["allocatedIndirect"] == 0
    assert sku["fullProfit"] == sku["contributionProfit"]
    assert audit["summary"]["unallocatedIndirect"] == 0
    assert audit["summary"]["allocatedIndirect"] == 0
    coverage = {c["key"]: c for c in audit["quality"]["coverage"]}
    assert coverage["pools"]["value"] == 0
    assert audit["pools"] == []
    assert audit["quality"]["issues"]  # оценка SKU всё ещё отражена


# ---------------------------------------------------------------------------
# Валидация входных данных на уровне расчёта
# ---------------------------------------------------------------------------

def test_calculate_rejects_empty_sales():
    with pytest.raises(ValidationError) as exc:
        calculate_audit(make_input(sales=[]))
    assert "товар" in str(exc.value).lower() or "Продаж" in str(exc.value)


def test_calculate_rejects_bad_pool_driver_and_basis():
    with pytest.raises(ValidationError) as exc:
        calculate_audit(
            make_input(
                sales=[row_a()],
                pools=[CostPoolInput(pool="p", name="Пул", amount=100, driver="unknown", basis="факт")],
            )
        )
    assert "driver" in str(exc.value) or "драйвер" in str(exc.value).lower()

    with pytest.raises(ValidationError) as exc2:
        calculate_audit(
            make_input(
                sales=[row_a()],
                pools=[CostPoolInput(pool="p", name="Пул", amount=100, driver="unallocated", basis="примерно")],
            )
        )
    assert "basis" in str(exc2.value) or "основани" in str(exc2.value).lower()


def test_calculate_rejects_negative_values_and_nan():
    with pytest.raises(ValidationError):
        calculate_audit(make_input(sales=[row_a()], minute_cost=-1))

    with pytest.raises(ValidationError):
        calculate_audit(
            make_input(sales=[row_a()], pools=[CostPoolInput(pool="p", name="Пул", amount=float("nan"), driver="unallocated", basis="политика")])
        )

    with pytest.raises(ValidationError):
        calculate_audit(make_input(sales=[make_row(cogs_total=float("inf"))]))


# ---------------------------------------------------------------------------
# Регрессии ревью: десятичная выручка нетто и покрытие себестоимости по исходным данным
# ---------------------------------------------------------------------------

def test_zero_net_revenue_with_decimal_fractions_is_accepted():
    # Математически 5132.15 − 3745.02 − 1387.13 = 0, но во float это -1e-13.
    row = make_row(
        sku="ZERO-DEC",
        qty_sold=10,
        gross_revenue=5132.15,
        discount=3745.02,
        returns_qty=1,
        returns_amount=1387.13,
        cogs_total=0,
        delivery_cost=0,
        commission_amount=0,
        packaging_cost=0,
        return_processing_cost=0,
        other_variable_cost=0,
        pick_pack_min=0,
        storage_m2=0,
        volume_l=0,
        avg_stock_qty=0,
        days_in_stock=0,
        data_quality="факт",
    )
    audit = calculate_audit(make_input(sales=[row], pools=[]))
    sku = audit["skus"][0]
    assert sku["grossRevenue"] == 5132
    assert sku["discount"] == 3745
    assert sku["returnsAmount"] == 1387
    assert sku["revenue"] == 0
    assert isinstance(sku["revenue"], int) and not isinstance(sku["revenue"], bool)
    assert sku["grossProfit"] == 0
    assert sku["grossMargin"] == 0
    assert sku["fullProfit"] == 0
    assert sku["status"] == "stable"
    assert audit["summary"]["revenue"] == 0
    assert math.copysign(1.0, audit["summary"]["fullMargin"]) == 1.0  # не -0.0
    json.dumps(audit, allow_nan=False)


def test_zero_net_revenue_another_float_trap_is_accepted():
    # 100.30 − 40.10 − 60.20 во float даёт -3.55e-15
    row = make_row(
        sku="ZERO-DEC-2",
        qty_sold=5,
        gross_revenue=100.30,
        discount=40.10,
        returns_amount=60.20,
        returns_qty=0,
        cogs_total=0,
        delivery_cost=0,
        commission_amount=0,
        packaging_cost=0,
        return_processing_cost=0,
        other_variable_cost=0,
        pick_pack_min=0,
        storage_m2=0,
        volume_l=0,
        avg_stock_qty=0,
        days_in_stock=0,
        data_quality="факт",
    )
    audit = calculate_audit(make_input(sales=[row], pools=[]))
    assert audit["skus"][0]["revenue"] == 0
    assert audit["skus"][0]["grossMargin"] == 0


def test_tiny_negative_net_revenue_is_still_rejected():
    # 100.30 − 40.10 − 60.21 = -0.01 — настоящий минус, его нужно отклонить
    row = make_row(
        sku="NEG-DEC",
        qty_sold=5,
        gross_revenue=100.30,
        discount=40.10,
        returns_amount=60.21,
        returns_qty=0,
        cogs_total=0,
        delivery_cost=0,
        commission_amount=0,
        packaging_cost=0,
        return_processing_cost=0,
        other_variable_cost=0,
        pick_pack_min=0,
        storage_m2=0,
        volume_l=0,
        avg_stock_qty=0,
        days_in_stock=0,
        data_quality="факт",
    )
    with pytest.raises(ValidationError) as exc:
        calculate_audit(make_input(sales=[row], pools=[]))
    message = str(exc.value)
    assert "NEG-DEC" in message and "выручка нетто отрицательная" in message.lower()
    assert "-0,01" in message


def test_cogs_coverage_uses_source_cogs_not_rounded_value():
    # cogs_total = 0.4 округляется до 0 ₽, но себестоимость в исходнике заполнена (> 0)
    tiny_cogs = make_row(sku="TINY-COGS", cogs_total=0.4)
    normal = make_row(sku="NORMAL-COGS", cogs_total=50000)
    audit = calculate_audit(make_input(sales=[tiny_cogs, normal], pools=[]))

    tiny = sku_by_id(audit, "TINY-COGS")
    assert tiny["cogs"] == 0  # в деньгах по-прежнему 0 ₽ после округления

    coverage = {item["key"]: item for item in audit["quality"]["coverage"]}
    assert coverage["cogs"]["value"] == 1.0

    missing_issues = [issue for issue in audit["quality"]["issues"] if "себестоимост" in issue["title"].lower()]
    assert missing_issues == []


def test_zero_source_cogs_is_still_flagged_missing():
    no_cogs = make_row(sku="NO-COGS", cogs_total=0)
    normal = make_row(sku="NORMAL-COGS", cogs_total=50000)
    audit = calculate_audit(make_input(sales=[no_cogs, normal], pools=[]))

    coverage = {item["key"]: item for item in audit["quality"]["coverage"]}
    assert coverage["cogs"]["value"] == 0.5
    issue = next(i for i in audit["quality"]["issues"] if "себестоимост" in i["title"].lower())
    assert issue["skuIds"] == ["NO-COGS"]
    assert issue["severity"] == "warning"
