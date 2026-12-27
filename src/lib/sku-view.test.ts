import { describe, expect, it } from "vitest";
import auditJson from "../../data/audit-current.json";
import type { AuditData, Sku } from "./audit-types";
import { buildBasisRows, buildDrivers, buildWaterfall, otherVariableCost } from "./sku-view";

const audit = auditJson as unknown as AuditData;

function sku(code: string): Sku {
  const found = audit.skus.find((item) => item.sku === code);
  if (!found) throw new Error(`Нет SKU ${code} в демо-данных`);
  return found;
}

describe("buildWaterfall", () => {
  it("reconciles to full profit for every demo SKU", () => {
    for (const item of audit.skus) {
      const waterfall = buildWaterfall(item);
      expect(waterfall.reconciles, item.sku).toBe(true);
      expect(waterfall.hasScale, item.sku).toBe(true);
      expect(waterfall.revenue, item.sku).toBe(item.revenue);

      const full = waterfall.rows.at(-1);
      expect(full?.key, item.sku).toBe("fullProfit");
      expect(full?.amount, item.sku).toBe(item.fullProfit);
      expect(full?.kind, item.sku).toBe("result");

      const steps = waterfall.rows.filter((row) => row.kind === "subtract");
      const subtotals = waterfall.rows.filter((row) => row.kind === "subtotal");
      const rebuilt =
        waterfall.revenue -
        steps.reduce((sum, row) => sum + row.amount, 0);
      expect(Math.abs(Math.round(rebuilt) - Math.round(item.fullProfit)), item.sku).toBeLessThanOrEqual(1);
      expect(subtotals.map((row) => row.key), item.sku).toEqual([
        "grossProfit",
        "contributionProfit",
      ]);
    }
  });

  it("includes the other variable costs so the steps add up on VEC-001", () => {
    const vec001 = sku("VEC-001");
    const waterfall = buildWaterfall(vec001);
    const byKey = new Map(waterfall.rows.map((row) => [row.key, row]));

    expect(otherVariableCost(vec001)).toBe(47_400);
    expect(byKey.get("otherVariable")?.amount).toBe(47_400);
    expect(byKey.get("grossProfit")?.amount).toBe(5_446_914);
    expect(byKey.get("contributionProfit")?.amount).toBe(4_423_904);
    expect(byKey.get("fullProfit")?.amount).toBe(4_134_324);
    expect(byKey.get("deliveryCost")?.widthShare).toBeCloseTo(395_000 / 15_800_000, 10);
    expect(byKey.get("revenue")?.widthShare).toBe(1);
  });

  it("clamps widths for negative profit rows and uses absolute values", () => {
    const waterfall = buildWaterfall(sku("VEC-022"));
    const full = waterfall.rows.at(-1);
    expect(full?.amount).toBe(-495_471);
    expect(full?.widthShare).toBeCloseTo(495_471 / 3_000_000, 10);
    for (const row of waterfall.rows) {
      expect(row.widthShare).toBeGreaterThanOrEqual(0);
      expect(row.widthShare).toBeLessThanOrEqual(1);
    }
  });

  it("uses plain-language rows from revenue to profit after warehouse", () => {
    const waterfall = buildWaterfall(sku("VEC-001"));
    const labels = waterfall.rows.map((row) => [row.key, row.label]);

    expect(labels).toEqual([
      ["revenue", "Выручка"],
      ["cogs", "Закупка"],
      ["grossProfit", "Прибыль после закупки"],
      ["packagingCost", "Упаковка"],
      ["assemblyCost", "Сборка"],
      ["deliveryCost", "Доставка"],
      ["commission", "Комиссии"],
      ["returnsCost", "Возвраты"],
      ["otherVariable", "Прочие переменные"],
      ["contributionProfit", "Прибыль после переменных расходов"],
      ["storageCost", "Хранение"],
      ["fixedLaborCost", "Постоянные зарплаты склада"],
      ["fullProfit", "Прибыль после склада"],
    ]);
    for (const row of waterfall.rows) {
      expect(row.label, row.key).not.toMatch(/маржа|маржинальн|себестоимост|полная прибыль|SKU/i);
    }
  });

  it("does not divide by zero when revenue is zero", () => {
    const zeroSku: Sku = {
      ...sku("VEC-011"),
      sku: "ZERO-1",
      revenue: 0,
      cogs: 10_000,
      variableCosts: 0,
      packagingCost: 0,
      assemblyCost: 0,
      deliveryCost: 0,
      commission: 0,
      returnsCost: 0,
      storageCost: 0,
      fixedLaborCost: 0,
      contributionProfit: -10_000,
      fullProfit: -10_000,
    };
    const waterfall = buildWaterfall(zeroSku);

    expect(waterfall.hasScale).toBe(false);
    expect(waterfall.reconciles).toBe(true);
    expect(waterfall.rows.every((row) => row.widthShare === 0)).toBe(true);
    expect(waterfall.rows.some((row) => row.key === "otherVariable")).toBe(false);
  });
});

describe("buildDrivers", () => {
  it("puts topDriver first and adds up to three largest other drivers", () => {
    for (const item of audit.skus) {
      const drivers = buildDrivers(item);
      expect(drivers.length, item.sku).toBeGreaterThanOrEqual(1);
      expect(drivers.length, item.sku).toBeLessThanOrEqual(4);
      expect(drivers[0].isTop, item.sku).toBe(true);
      expect(drivers[0].key, item.sku).toBe(item.topDriver.key);
      expect(drivers[0].amount, item.sku).toBe(item.topDriver.amount);
      expect(new Set(drivers.map((driver) => driver.key)).size, item.sku).toBe(drivers.length);
      for (const driver of drivers.slice(1)) {
        expect(driver.isTop, item.sku).toBe(false);
        expect(driver.amount, item.sku).toBeGreaterThan(0);
        expect(driver.shareOfRevenue, item.sku).toBeCloseTo(driver.amount / item.revenue, 10);
        expect(driver.explanation.length, item.sku).toBeGreaterThan(10);
      }
      const tailAmounts = drivers.slice(1).map((driver) => driver.amount);
      expect(tailAmounts, item.sku).toEqual([...tailAmounts].sort((a, b) => b - a));
    }
  });

  it("explains delivery and storage as the main profit drains when they dominate", () => {
    const deliveryTop = buildDrivers(sku("VEC-013"));
    expect(deliveryTop[0].key).toBe("delivery");
    expect(deliveryTop[0].label).toBe("Доставка");
    expect(deliveryTop[0].explanation).toContain("прибыль тает быстрее всего");
    expect(deliveryTop[0].explanation).not.toMatch(/марж/i);

    const storageTop = buildDrivers(sku("VEC-017"));
    expect(storageTop[0].key).toBe("storage");
    expect(storageTop[0].explanation).toContain("оценка");
    expect(storageTop[0].explanation).toContain("площадь·дней");
    expect(storageTop[0].explanation).not.toMatch(/марж/i);
  });

  it("uses fallback labels without jargon", () => {
    const noLabelSku: Sku = {
      ...sku("VEC-001"),
      topDriver: { ...sku("VEC-001").topDriver, label: "" },
    };
    const drivers = buildDrivers(noLabelSku);
    expect(drivers[0].label).toBe("Закупка");
    for (const driver of drivers) {
      expect(driver.label).not.toMatch(/себестоимост|SKU/i);
      expect(driver.explanation).not.toMatch(/марж|SKU/i);
    }
  });
});

describe("buildBasisRows", () => {
  it("lists every component and marks estimated rows only for estimated SKUs", () => {
    const regular = buildBasisRows(sku("VEC-011"));
    const estimated = buildBasisRows(sku("VEC-017"));
    const regularByKey = new Map(regular.map((row) => [row.key, row]));

    expect(regular.map((row) => row.key)).toEqual([
      "revenue",
      "cogs",
      "grossProfit",
      "packagingCost",
      "assemblyCost",
      "deliveryCost",
      "commission",
      "returnsCost",
      "otherVariable",
      "variableCosts",
      "contributionProfit",
      "storageCost",
      "fixedLaborCost",
      "allocatedIndirect",
      "fullProfit",
    ]);
    expect(regularByKey.get("revenue")?.shareOfRevenue).toBe(1);
    expect(regularByKey.get("fullProfit")?.shareOfRevenue).toBeCloseTo(
      sku("VEC-011").fullProfit / sku("VEC-011").revenue,
      10,
    );
    expect(regularByKey.get("fullProfit")?.estimated).toBe(false);
    expect(regular.filter((row) => row.estimated)).toHaveLength(0);

    expect(estimated.filter((row) => row.estimated).map((row) => row.key)).toEqual([
      "storageCost",
      "fixedLaborCost",
      "allocatedIndirect",
    ]);
    expect(estimated.find((row) => row.key === "storageCost")?.source).toContain(
      "оценена по объёму",
    );
    expect(estimated.find((row) => row.key === "fixedLaborCost")?.source).toContain(
      "рассчитан по оценке",
    );
  });

  it("labels basis rows and sources in plain language", () => {
    const rows = buildBasisRows(sku("VEC-001"));
    const byKey = new Map(rows.map((row) => [row.key, row]));

    expect(byKey.get("revenue")?.label).toBe("Выручка");
    expect(byKey.get("cogs")?.label).toBe("Закупка");
    expect(byKey.get("grossProfit")?.label).toBe("Прибыль после закупки");
    expect(byKey.get("contributionProfit")?.label).toBe("Прибыль после переменных расходов");
    expect(byKey.get("fixedLaborCost")?.label).toBe("Постоянные зарплаты склада");
    expect(byKey.get("allocatedIndirect")?.label).toBe("Расходы склада и зарплат");
    expect(byKey.get("fullProfit")?.label).toBe("Прибыль после склада");
    expect(byKey.get("storageCost")?.source).toContain("Площадь × дни хранения");
    expect(byKey.get("fixedLaborCost")?.source).toContain("Минуты сборки и упаковки");
    for (const row of rows) {
      expect(row.label, row.key).not.toMatch(/марж|драйвер|SKU|себестоимост|полная прибыль/i);
      expect(row.source, row.key).not.toMatch(/драйвер|SKU|прокси/i);
    }
  });

  it("does not divide by zero revenue", () => {
    const zeroSku: Sku = { ...sku("VEC-011"), revenue: 0 };
    const rows = buildBasisRows(zeroSku);
    expect(rows.every((row) => row.shareOfRevenue === null)).toBe(true);
  });
});
