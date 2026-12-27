"""Тесты демо-набора «ООО «Вектор», III квартал 2026» и CLI demo/template."""

from __future__ import annotations

import json
import math
import os
import subprocess
import sys
from datetime import datetime
from pathlib import Path

import openpyxl
import pytest

from engine.calc import calculate_audit, classify_status
from engine.excel_io import read_workbook
from engine.models import METHODOLOGY_VERSION, STATUS_LABELS, MargaError

ROOT = Path(__file__).resolve().parents[2]

META_KEYS = {"id", "company", "period", "createdAt", "source", "currency", "skuCount", "methodologyVersion"}
SUMMARY_KEYS = {
    "revenue",
    "cogs",
    "grossProfit",
    "grossMargin",
    "variableCosts",
    "contributionProfit",
    "contributionMargin",
    "allocatedIndirect",
    "fullProfit",
    "fullMargin",
    "unallocatedIndirect",
    "skuCount",
    "riskCount",
    "negativeContributionCount",
    "counts",
    "top10ProfitShare",
    "totalDiscount",
    "totalReturns",
    "totalReturnsAmount",
}
SUMMARY_COUNTS_KEYS = {"stars", "donors", "stable", "risk", "ballast"}
POOL_KEYS = {"id", "name", "amount", "driver", "driverLabel", "allocated", "method", "basis"}
SKU_KEYS = {
    "sku",
    "name",
    "category",
    "channel",
    "status",
    "statusLabel",
    "qtySold",
    "returnsQty",
    "grossRevenue",
    "discount",
    "returnsAmount",
    "revenue",
    "cogs",
    "grossProfit",
    "grossMargin",
    "packagingCost",
    "assemblyCost",
    "deliveryCost",
    "commission",
    "returnsCost",
    "variableCosts",
    "contributionProfit",
    "contributionMargin",
    "storageCost",
    "fixedLaborCost",
    "allocatedIndirect",
    "fullProfit",
    "fullMargin",
    "unitPrice",
    "unitFullCost",
    "breakevenPrice",
    "revenueShare",
    "profitShare",
    "areaDays",
    "minutes",
    "returnRate",
    "topDriver",
    "insight",
    "actionTitle",
    "actionDetail",
    "actionType",
    "actionEffect",
    "priceLiftToBreakeven",
    "dataQuality",
    "qualityEstimated",
}
TOP_DRIVER_KEYS = {"key", "label", "amount", "shareOfRevenue"}
ACTION_KEYS = {"id", "priority", "title", "description", "effect", "effectLabel", "owner", "skuIds", "confidence", "icon"}
QUALITY_KEYS = {"score", "status", "coverage", "issues", "assumptions", "checks"}
COVERAGE_KEYS = {"key", "label", "value", "detail"}
ISSUE_KEYS = {"severity", "title", "description", "skuIds"}
ASSUMPTION_KEYS = {"title", "description", "basis"}
CHECK_KEYS = {"name", "status", "detail"}

SKU_MONEY_FIELDS = [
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
    "actionEffect",
]


def round_half_up(value: float, digits: int = 0) -> float:
    from decimal import ROUND_HALF_UP, Decimal

    quant = Decimal(1).scaleb(-digits)
    return float(Decimal(repr(float(value))).quantize(quant, rounding=ROUND_HALF_UP))


@pytest.fixture(scope="module")
def demo() -> dict:
    from engine.demo import build_demo_audit

    return build_demo_audit()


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


# ---------------------------------------------------------------------------
# Мета, состав, статусы
# ---------------------------------------------------------------------------

def test_demo_meta_and_composition(demo: dict):
    meta = demo["meta"]
    assert meta["id"] == "demo-vector-q3-2026"
    assert meta["company"] == "ООО «Вектор»"
    assert meta["period"] == "III квартал 2026"
    assert meta["source"] == "demo"
    assert meta["currency"] == "RUB"
    assert meta["skuCount"] == 36
    assert meta["methodologyVersion"] == METHODOLOGY_VERSION
    # createdAt — валидная ISO-строка в UTC
    parsed = datetime.fromisoformat(meta["createdAt"].replace("Z", "+00:00"))
    assert parsed.tzinfo is not None

    skus = demo["skus"]
    assert len(skus) == 36
    assert len({s["sku"] for s in skus}) == 36
    assert len({s["name"] for s in skus}) == 36
    categories = {s["category"] for s in skus}
    assert 6 <= len(categories) <= 8, categories
    channels = {s["channel"] for s in skus}
    assert channels == {"Опт", "Розница", "Маркетплейс"}
    for channel in channels:
        assert sum(1 for s in skus if s["channel"] == channel) >= 5
    for s in skus:
        assert s["sku"].strip() and s["name"].strip() and s["category"].strip() and s["channel"].strip()

    counts = demo["summary"]["counts"]
    assert counts["stars"] >= 5
    assert counts["donors"] >= 3
    assert counts["risk"] >= 6
    assert counts["ballast"] >= 2
    assert counts["stable"] >= 1
    assert sum(counts.values()) == 36

    actual = {key: 0 for key in ("star", "donor", "stable", "risk", "ballast")}
    for s in skus:
        actual[s["status"]] += 1
    assert counts == {
        "stars": actual["star"],
        "donors": actual["donor"],
        "stable": actual["stable"],
        "risk": actual["risk"],
        "ballast": actual["ballast"],
    }
    assert demo["summary"]["riskCount"] == counts["risk"]
    assert demo["summary"]["negativeContributionCount"] == counts["ballast"] == actual["ballast"]


def test_demo_status_criteria_hold_for_every_sku(demo: dict):
    total_revenue = demo["summary"]["revenue"]
    for s in demo["skus"]:
        if s["status"] == "ballast":
            assert s["contributionProfit"] < 0
        elif s["status"] == "risk":
            assert s["contributionProfit"] >= 0 and s["fullProfit"] < 0
        elif s["status"] == "star":
            assert s["fullProfit"] >= 0 and s["fullMargin"] >= 0.15
        elif s["status"] == "donor":
            assert s["fullProfit"] >= 0 and s["fullMargin"] < 0.08
            assert s["revenueShare"] >= 0.04
        else:
            assert s["fullProfit"] >= 0 and s["fullMargin"] >= 0.08 and s["fullMargin"] < 0.15
        # Независимая проверка классификатором
        assert s["status"] == classify_status(
            s["contributionProfit"], s["fullProfit"], s["fullProfit"] / s["revenue"], s["revenue"] / total_revenue
        )
        assert s["statusLabel"] == STATUS_LABELS[s["status"]]


# ---------------------------------------------------------------------------
# Масштаб и ключевые цифры
# ---------------------------------------------------------------------------

def test_demo_revenue_and_profit_scale(demo: dict):
    summary = demo["summary"]
    revenue = summary["revenue"]
    assert 110_000_000 <= revenue <= 145_000_000
    assert abs(revenue - 128_400_000) <= 1_000_000, f"Выручка должна быть около 128,4 млн, сейчас {revenue}"

    assert summary["fullProfit"] > 0
    assert summary["contributionProfit"] > summary["fullProfit"] > 0
    assert summary["fullProfit"] == summary["contributionProfit"] - summary["allocatedIndirect"]
    assert summary["allocatedIndirect"] == 7_500_000
    assert 1_300_000 <= summary["unallocatedIndirect"] <= 1_500_000
    assert 0 < summary["fullMargin"] < 0.25
    assert 0 < summary["contributionMargin"] < 0.3

    skus = demo["skus"]
    risk_losses = sum(-s["fullProfit"] for s in skus if s["status"] == "risk")
    assert 1_000_000 <= risk_losses <= 2_000_000, f"Риск-товары должны съедать 1–2 млн, сейчас {risk_losses}"
    ballast_losses = sum(-s["contributionProfit"] for s in skus if s["status"] == "ballast")
    assert ballast_losses > 500_000

    # 1–3 звезды дают большую долю положительной полной прибыли
    positive_total = sum(s["fullProfit"] for s in skus if s["fullProfit"] > 0)
    star_profits = sorted((s["fullProfit"] for s in skus if s["status"] == "star"), reverse=True)
    top3_star_share = sum(star_profits[:3]) / positive_total
    top2_star_share = sum(star_profits[:2]) / positive_total
    assert top3_star_share >= 0.4, f"Топ-3 звезды дают лишь {top3_star_share:.2%} положительной прибыли"
    assert top2_star_share >= 0.3, f"Топ-2 звезды дают лишь {top2_star_share:.2%} положительной прибыли"
    assert 0.5 <= summary["top10ProfitShare"] <= 1.0


def test_demo_drivers_visible_across_skus(demo: dict):
    skus = demo["skus"]
    delivery_top = [s for s in skus if s["topDriver"]["key"] == "delivery"]
    storage_top = [s for s in skus if s["topDriver"]["key"] == "storage"]
    assert len(delivery_top) >= 3, "Доставка должна быть главным драйвером хотя бы у 3 SKU"
    assert len(storage_top) >= 2, "Хранение должно быть главным драйвером хотя бы у 2 SKU"
    assert len(delivery_top) + len(storage_top) >= 5
    # Заметные драйверы у части риск-товаров: доставка или хранение — главный драйвер
    risk_skus = [s for s in skus if s["status"] == "risk"]
    assert sum(1 for s in risk_skus if s["topDriver"]["key"] in ("delivery", "storage")) >= 3
    # У Ballast главный драйвер — себестоимость (или доставка), не что-то нулевое
    for s in skus:
        if s["status"] == "ballast":
            assert s["topDriver"]["key"] in ("cogs", "delivery", "returns")


def test_demo_estimated_skus_and_quality(demo: dict):
    skus = demo["skus"]
    quality = demo["quality"]
    estimated = [s for s in skus if s["dataQuality"] == "оценка"]
    assert 2 <= len(estimated) <= 4
    for s in skus:
        assert s["dataQuality"] in {"факт", "оценка"}
        assert s["qualityEstimated"] is (s["dataQuality"] == "оценка")
        if s["dataQuality"] == "факт":
            assert s["qualityEstimated"] is False
    for s in estimated:
        assert s["qualityEstimated"] is True

    assert isinstance(quality["score"], int)
    assert 80 <= quality["score"] <= 92, f"Качество демо должно быть 80–92, сейчас {quality['score']}"
    assert quality["status"] == "high"

    # Пересчёт score по формуле спецификации
    total_revenue = demo["summary"]["revenue"]
    cogs_coverage = sum(s["revenue"] for s in skus if s["cogs"] > 0) / total_revenue
    fact_share = sum(s["revenue"] for s in skus if s["dataQuality"] == "факт") / total_revenue
    allocated_share = demo["summary"]["allocatedIndirect"] / (
        demo["summary"]["allocatedIndirect"] + demo["summary"]["unallocatedIndirect"]
    )
    passed = sum(1 for c in quality["checks"] if c["status"] == "pass")
    checks_share = passed / len(quality["checks"])
    expected_score = int(
        round_half_up(100 * (0.4 * cogs_coverage + 0.25 * fact_share + 0.2 * allocated_share + 0.15 * checks_share))
    )
    assert quality["score"] == expected_score

    # coverage — 4 пункта
    coverage = {c["key"]: c for c in quality["coverage"]}
    assert list(coverage) == ["cogs", "drivers", "pools", "checks"]
    assert coverage["cogs"]["value"] == 1.0
    assert coverage["drivers"]["value"] == pytest.approx(fact_share, abs=1e-4)
    assert coverage["pools"]["value"] == pytest.approx(allocated_share, abs=1e-4)
    assert coverage["checks"]["value"] == pytest.approx(checks_share, abs=1e-4)
    for item in quality["coverage"]:
        assert 0 <= item["value"] <= 1
        assert item["label"] and item["detail"]

    # issues: оценка SKU + нераспределённый пул
    estimated_issue = next(i for i in quality["issues"] if set(i["skuIds"]) == {s["sku"] for s in estimated})
    assert estimated_issue["severity"] == "warning"
    assert "оценк" in estimated_issue["title"].lower()
    unallocated_issue = next(i for i in quality["issues"] if i["severity"] == "info")
    assert unallocated_issue["skuIds"] == []
    assert unallocated_issue["title"] == "Административные и IT-расходы не отнесены на товары"
    assert "1 400 000 ₽" in unallocated_issue["description"]
    assert "на уровне компании" in unallocated_issue["description"]

    # checks: 4 штуки, 3 pass + 1 warning (оценка драйверов)
    assert len(quality["checks"]) == 4
    statuses = [c["status"] for c in quality["checks"]]
    assert statuses.count("pass") == 3 and statuses.count("warning") == 1
    warning_check = next(c for c in quality["checks"] if c["status"] == "warning")
    assert "оценк" in warning_check["detail"].lower()
    assert len(quality["assumptions"]) >= 4


def test_demo_pools(demo: dict):
    pools = demo["pools"]
    assert [p["id"] for p in pools] == ["warehouse", "warehouse_labor", "admin_it"]
    warehouse, labor, admin = pools
    assert warehouse["driver"] == "area_days" and warehouse["basis"] == "факт"
    assert labor["driver"] == "pick_pack_min" and labor["basis"] == "оценка"
    assert admin["driver"] == "unallocated" and admin["basis"] == "политика"
    assert warehouse["driverLabel"] == "Площадь × дни хранения"
    assert labor["driverLabel"] == "Минуты сборки и упаковки"
    assert admin["driverLabel"] == "Не распределяется на товары"
    assert warehouse["allocated"] == warehouse["amount"] > 0
    assert labor["allocated"] == labor["amount"] > 0
    assert admin["allocated"] == 0
    assert 1_300_000 <= admin["amount"] <= 1_500_000
    assert warehouse["allocated"] + labor["allocated"] == demo["summary"]["allocatedIndirect"]
    assert admin["amount"] == demo["summary"]["unallocatedIndirect"]
    for pool in pools:
        assert pool["name"] and pool["method"]


# ---------------------------------------------------------------------------
# Схема и сериализация
# ---------------------------------------------------------------------------

def test_demo_schema_matches_contract(demo: dict):
    assert set(demo) == {"meta", "summary", "pools", "skus", "actions", "quality"}
    assert set(demo["meta"]) == META_KEYS
    assert set(demo["summary"]) == SUMMARY_KEYS
    assert set(demo["summary"]["counts"]) == SUMMARY_COUNTS_KEYS

    for pool in demo["pools"]:
        assert set(pool) == POOL_KEYS
        assert pool["driver"] in {"area_days", "pick_pack_min", "unallocated"}
        assert pool["basis"] in {"факт", "оценка", "политика"}

    for sku in demo["skus"]:
        assert set(sku) == SKU_KEYS
        assert set(sku["topDriver"]) == TOP_DRIVER_KEYS
        assert sku["status"] in {"star", "donor", "stable", "risk", "ballast"}
        assert sku["statusLabel"] == STATUS_LABELS[sku["status"]]
        assert sku["actionType"] in {"price_up", "reduce_cost", "exit", "grow", "rebalance", "keep"}
        assert sku["topDriver"]["key"] in {"delivery", "storage", "assembly", "returns", "cogs"}
        assert sku["dataQuality"] in {"факт", "оценка", "частично"}
        assert isinstance(sku["qualityEstimated"], bool)
        for field in ("insight", "actionTitle", "actionDetail", "name", "category", "channel"):
            assert isinstance(sku[field], str) and sku[field].strip()
        for field in SKU_MONEY_FIELDS:
            assert isinstance(sku[field], int) and not isinstance(sku[field], bool), f"{sku['sku']}.{field}"

    for action in demo["actions"]:
        assert set(action) == ACTION_KEYS
        assert action["confidence"] in {"низкая", "средняя", "высокая"}
        assert action["icon"] in {"price", "truck", "exit", "grow", "layers"}
        assert isinstance(action["priority"], int)
        assert isinstance(action["effect"], int)
        assert isinstance(action["skuIds"], list) and all(isinstance(x, str) for x in action["skuIds"])
        for field in ("id", "title", "description", "effectLabel", "owner"):
            assert isinstance(action[field], str) and action[field].strip()

    quality = demo["quality"]
    assert set(quality) == QUALITY_KEYS
    assert quality["status"] in {"high", "medium", "low"}
    assert isinstance(quality["score"], int)
    for item in quality["coverage"]:
        assert set(item) == COVERAGE_KEYS
    for item in quality["issues"]:
        assert set(item) == ISSUE_KEYS
        assert item["severity"] in {"warning", "info"}
        assert isinstance(item["skuIds"], list)
    for item in quality["assumptions"]:
        assert set(item) == ASSUMPTION_KEYS
        assert item["basis"] in {"факт", "оценка", "политика"}
    for item in quality["checks"]:
        assert set(item) == CHECK_KEYS
        assert item["status"] in {"pass", "warning"}


def test_demo_user_facing_texts_use_plain_language(demo: dict):
    texts: list[tuple[str, str]] = []
    for sku in demo["skus"]:
        for field in ("statusLabel", "insight", "actionTitle", "actionDetail"):
            texts.append((f"skus[{sku['sku']}].{field}", sku[field]))
        texts.append((f"skus[{sku['sku']}].topDriver.label", sku["topDriver"]["label"]))
    for action in demo["actions"]:
        for field in ("title", "description", "effectLabel"):
            texts.append((f"actions[{action['id']}].{field}", action[field]))
    quality = demo["quality"]
    for index, issue in enumerate(quality["issues"]):
        for field in ("title", "description"):
            texts.append((f"quality.issues[{index}].{field}", issue[field]))
    for index, check in enumerate(quality["checks"]):
        for field in ("name", "detail"):
            texts.append((f"quality.checks[{index}].{field}", check[field]))
    for index, assumption in enumerate(quality["assumptions"]):
        for field in ("title", "description"):
            texts.append((f"quality.assumptions[{index}].{field}", assumption[field]))
    for index, item in enumerate(quality["coverage"]):
        for field in ("label", "detail"):
            texts.append((f"quality.coverage[{index}].{field}", item[field]))
    for pool in demo["pools"]:
        texts.append((f"pools[{pool['id']}].driverLabel", pool["driverLabel"]))
        texts.append((f"pools[{pool['id']}].method", pool["method"]))

    forbidden = (
        "аудит",
        "sku",
        "драйвер",
        "маржинальн",
        "полная маржа",
        "маржа",
        "вклад",
        "аллокац",
        "пул",
        "донор",
        "звезд",
        "балласт",
    )
    for where, text in texts:
        lowered = text.lower()
        for word in forbidden:
            assert word not in lowered, f"Запрещённое слово «{word}» в {where}: {text}"


def test_demo_numbers_are_json_safe_and_finite(demo: dict):
    for value in walk_numbers(demo):
        if isinstance(value, bool):
            continue
        assert isinstance(value, (int, float))
        assert math.isfinite(value)
    text = json.dumps(demo, ensure_ascii=False, allow_nan=False)
    assert json.loads(text) == demo
    # Строки не содержат NaN/Infinity
    assert "NaN" not in text and "Infinity" not in text


def test_demo_is_deterministic():
    from engine.demo import build_demo_audit

    first = build_demo_audit()
    second = build_demo_audit()
    assert json.dumps(first, ensure_ascii=False, sort_keys=True) == json.dumps(second, ensure_ascii=False, sort_keys=True)


# ---------------------------------------------------------------------------
# Алгебра и согласованность
# ---------------------------------------------------------------------------

def test_demo_algebra_invariants(demo: dict):
    from engine.demo import DEMO_MINUTE_COST

    skus = demo["skus"]
    summary = demo["summary"]
    total_revenue = summary["revenue"]
    positive_total = sum(s["fullProfit"] for s in skus if s["fullProfit"] > 0)

    for s in skus:
        rev = s["revenue"]
        assert rev == s["grossRevenue"] - s["discount"] - s["returnsAmount"]
        assert s["grossProfit"] == rev - s["cogs"]
        exposed_variable = (
            s["packagingCost"] + s["assemblyCost"] + s["deliveryCost"] + s["commission"] + s["returnsCost"]
        )
        # other_variable_cost не выводится отдельным полем, но входит в variableCosts
        assert s["variableCosts"] >= exposed_variable
        assert s["contributionProfit"] == s["grossProfit"] - s["variableCosts"]
        assert s["allocatedIndirect"] == s["storageCost"] + s["fixedLaborCost"]
        assert s["fullProfit"] == s["contributionProfit"] - s["allocatedIndirect"]
        assert s["fullProfit"] == s["contributionProfit"] - s["storageCost"] - s["fixedLaborCost"]
        assert s["assemblyCost"] == round_half_up(s["minutes"] * DEMO_MINUTE_COST)
        assert s["grossMargin"] == pytest.approx(s["grossProfit"] / rev, abs=1e-6)
        assert s["contributionMargin"] == pytest.approx(s["contributionProfit"] / rev, abs=1e-6)
        assert s["fullMargin"] == pytest.approx(s["fullProfit"] / rev, abs=1e-6)
        assert s["returnRate"] == pytest.approx(s["returnsQty"] / (s["qtySold"] + s["returnsQty"]), abs=1e-6)
        assert s["unitPrice"] == pytest.approx(rev / s["qtySold"], abs=0.01)
        assert s["breakevenPrice"] == s["unitFullCost"]
        assert s["unitFullCost"] == pytest.approx(
            (s["cogs"] + s["variableCosts"] + s["allocatedIndirect"]) / s["qtySold"], abs=0.02
        )
        assert s["revenueShare"] == pytest.approx(rev / total_revenue, abs=1e-6)
        expected_profit_share = s["fullProfit"] / positive_total if s["fullProfit"] > 0 else 0.0
        assert s["profitShare"] == pytest.approx(expected_profit_share, abs=1e-6)

        # topDriver — максимум среди cogs, delivery, storage, assembly, returns
        candidates = [
            ("cogs", s["cogs"]),
            ("delivery", s["deliveryCost"]),
            ("storage", s["storageCost"]),
            ("assembly", s["assemblyCost"]),
            ("returns", s["returnsCost"]),
        ]
        top_key, top_amount = max(candidates, key=lambda pair: pair[1])
        assert s["topDriver"]["key"] == top_key
        assert s["topDriver"]["amount"] == top_amount
        assert s["topDriver"]["shareOfRevenue"] == pytest.approx(top_amount / rev, abs=1e-6)
        assert s["topDriver"]["label"] in s["insight"] or s["topDriver"]["label"][:4] in s["insight"]

        # Действие SKU
        expected_effect = {
            "risk": -s["fullProfit"],
            "ballast": -s["contributionProfit"],
            "star": round_half_up(s["contributionProfit"] * 0.1),
            "donor": round_half_up(rev * 0.03),
            "stable": 0,
        }[s["status"]]
        assert s["actionEffect"] == expected_effect
        if s["status"] == "stable":
            assert s["actionTitle"] == "Сохранять и контролировать прибыль"
            assert s["actionType"] == "keep"
        assert s["priceLiftToBreakeven"] == pytest.approx(max(0.0, -s["fullProfit"] / rev), abs=1e-6)

    # Сводка = сумма округлённых SKU
    for sku_field in ("revenue", "cogs", "grossProfit", "variableCosts", "contributionProfit", "allocatedIndirect", "fullProfit"):
        assert summary[sku_field] == sum(s[sku_field] for s in skus), sku_field
    assert summary["totalDiscount"] == sum(s["discount"] for s in skus)
    assert summary["totalReturnsAmount"] == sum(s["returnsAmount"] for s in skus)
    assert summary["totalReturns"] == sum(s["returnsQty"] for s in skus)
    assert summary["grossMargin"] == pytest.approx(summary["grossProfit"] / total_revenue, abs=1e-6)
    assert summary["contributionMargin"] == pytest.approx(summary["contributionProfit"] / total_revenue, abs=1e-6)
    assert summary["fullMargin"] == pytest.approx(summary["fullProfit"] / total_revenue, abs=1e-6)
    assert summary["fullProfit"] == summary["contributionProfit"] - summary["allocatedIndirect"]
    assert summary["unallocatedIndirect"] == sum(p["amount"] - p["allocated"] for p in demo["pools"])

    top10 = sorted((s["fullProfit"] for s in skus if s["fullProfit"] > 0), reverse=True)[:10]
    assert summary["top10ProfitShare"] == pytest.approx(sum(top10) / positive_total, abs=1e-6)


def test_demo_pool_allocations_match_sku_costs(demo: dict):
    pools = {p["id"]: p for p in demo["pools"]}
    skus = demo["skus"]
    assert sum(s["storageCost"] for s in skus) == pools["warehouse"]["allocated"]
    assert sum(s["fixedLaborCost"] for s in skus) == pools["warehouse_labor"]["allocated"]
    assert sum(s["storageCost"] + s["fixedLaborCost"] for s in skus) == demo["summary"]["allocatedIndirect"]


# ---------------------------------------------------------------------------
# Глобальные действия
# ---------------------------------------------------------------------------

def test_demo_global_actions(demo: dict):
    actions = demo["actions"]
    skus = demo["skus"]
    assert [a["priority"] for a in actions] == [1, 2, 3]
    assert len({a["id"] for a in actions}) == 3

    risk_skus = [s for s in skus if s["status"] == "risk"]
    ballast_skus = [s for s in skus if s["status"] == "ballast"]
    scope = [s for s in skus if s["status"] in ("risk", "donor")]

    price, logistics, exit_action = actions

    # 1. Цена для зоны риска
    assert price["id"] == "price-risk-zone"
    assert price["effect"] == sum(-s["fullProfit"] for s in risk_skus)
    assert price["title"] == f"Поднять цену для {len(risk_skus)} товаров из зоны риска"
    assert price["owner"] == "Коммерческий директор"
    assert price["confidence"] == "средняя"
    assert price["icon"] == "price"
    assert sorted(price["skuIds"]) == sorted(s["sku"] for s in risk_skus)
    assert "%" in price["description"] and "₽" in price["description"]
    assert f"{len(risk_skus)} товаров из зоны риска теряют" in price["description"]
    assert "после склада и постоянных зарплат" in price["description"]
    assert "если покупатели не изменят объём закупок" in price["description"]
    assert "Коммерческий директор" in price["description"]

    # 2. Логистика / склад
    delivery_saving = round_half_up(0.1 * sum(s["deliveryCost"] for s in scope))
    storage_saving = round_half_up(0.1 * sum(s["storageCost"] + s["fixedLaborCost"] for s in scope))
    if delivery_saving >= storage_saving:
        assert logistics["id"] == "reduce-delivery-10"
        assert logistics["title"] == "Снизить стоимость доставки на 10%"
        assert logistics["owner"] == "Логистика"
        assert logistics["effect"] == delivery_saving
    else:
        assert logistics["id"] == "reduce-warehouse-10"
        assert logistics["title"] == "Сократить складские расходы на 10%"
        assert logistics["owner"] == "Склад"
        assert logistics["effect"] == storage_saving
    assert logistics["confidence"] == "средняя"
    assert logistics["icon"] == "truck"
    assert set(logistics["skuIds"]) <= {s["sku"] for s in scope}
    assert "10%" in logistics["description"] and logistics["owner"] in logistics["description"]

    # 3. Вывод балласта
    assert exit_action["id"] == "exit-ballast"
    assert exit_action["effect"] == sum(-s["contributionProfit"] for s in ballast_skus)
    assert exit_action["title"] == f"Вывести {len(ballast_skus)} товара, убыточных до склада"
    assert exit_action["owner"] == "Коммерческий директор"
    assert exit_action["confidence"] == "высокая"
    assert exit_action["icon"] == "exit"
    assert sorted(exit_action["skuIds"]) == sorted(s["sku"] for s in ballast_skus)
    assert f"{len(ballast_skus)} товара с отрицательной прибылью после переменных расходов теряют" in exit_action["description"]

    for action in actions:
        assert action["effect"] > 0
        assert action["effectLabel"].endswith("₽ к прибыли после склада и постоянных зарплат за период")
        assert action["effectLabel"].startswith("+")
        assert f"{action['effect']:,}".replace(",", " ") not in action["effectLabel"] or action["effect"] < 1000
        assert "₽" in action["description"]


# ---------------------------------------------------------------------------
# Артефакты и CLI
# ---------------------------------------------------------------------------

def test_cli_demo_writes_audit_matching_build_and_committed_file(tmp_path: Path):
    from engine.demo import build_demo_audit

    out = tmp_path / "demo.json"
    result = run_cli("demo", "--out", str(out))
    assert result.returncode == 0, result.stderr
    assert result.stderr == ""
    written = json.loads(out.read_text(encoding="utf-8"))
    assert written == build_demo_audit()

    committed_path = ROOT / "data" / "audit-current.json"
    assert committed_path.exists(), "Нужно сгенерировать data/audit-current.json"
    committed = json.loads(committed_path.read_text(encoding="utf-8"))
    assert committed == written, "data/audit-current.json устарел: перегенерируйте python -m engine.cli demo"


def test_committed_template_is_valid_and_matches_cli_generation(tmp_path: Path):
    committed_path = ROOT / "public" / "template-dissonance.xlsx"
    assert committed_path.exists(), "Нужно сгенерировать public/template-dissonance.xlsx"

    audit = calculate_audit(read_workbook(committed_path))
    assert audit["meta"]["company"] == "ООО «Ромашка»"
    assert audit["meta"]["source"] == "upload"
    assert audit["summary"]["revenue"] == 547500
    assert audit["summary"]["fullProfit"] == 51580

    generated = tmp_path / "template.xlsx"
    result = run_cli("template", "--out", str(generated))
    assert result.returncode == 0, result.stderr
    assert result.stderr == ""

    wb_committed = openpyxl.load_workbook(committed_path)
    wb_generated = openpyxl.load_workbook(generated)
    assert wb_committed.sheetnames == wb_generated.sheetnames == ["Инструкция", "Параметры", "Продажи", "Расходы"]
    for name in wb_committed.sheetnames:
        rows_a = [[cell.value for cell in row] for row in wb_committed[name].iter_rows()]
        rows_b = [[cell.value for cell in row] for row in wb_generated[name].iter_rows()]
        assert rows_a == rows_b, f"Лист {name} отличается от закоммиченного шаблона"


def test_cli_argument_errors_are_json(tmp_path: Path):
    no_args = run_cli()
    assert no_args.returncode == 2
    payload = json.loads(no_args.stderr.strip())
    assert "error" in payload and payload["error"]

    unknown = run_cli("unknown-command")
    assert unknown.returncode == 2
    payload2 = json.loads(unknown.stderr.strip())
    assert "error" in payload2 and "unknown-command" in payload2["error"]

    missing_out = run_cli("demo")
    assert missing_out.returncode == 2
    payload3 = json.loads(missing_out.stderr.strip())
    assert "error" in payload3 and "--out" in payload3["error"]

    # Ошибка записи не оставляет частичных файлов
    blocker = tmp_path / "blocker"
    blocker.write_text("x", encoding="utf-8")
    failed = run_cli("demo", "--out", str(blocker / "nested" / "demo.json"))
    assert failed.returncode != 0
    payload4 = json.loads(failed.stderr.strip())
    assert "error" in payload4 and payload4["error"]
    assert sorted(p.name for p in tmp_path.iterdir()) == ["blocker"]

    failed_tpl = run_cli("template", "--out", str(blocker / "tpl.xlsx"))
    assert failed_tpl.returncode != 0
    payload5 = json.loads(failed_tpl.stderr.strip())
    assert "error" in payload5 and payload5["error"]
    assert sorted(p.name for p in tmp_path.iterdir()) == ["blocker"]


def test_calculate_rejects_wrong_source_type():
    from dataclasses import replace

    from engine.demo import build_demo_input
    from engine.models import ValidationError

    assert issubclass(ValidationError, MargaError)
    with pytest.raises(ValidationError):
        calculate_audit(replace(build_demo_input(), source="unknown"))
