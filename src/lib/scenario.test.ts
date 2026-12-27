import { describe, expect, it } from "vitest";
import type { Sku } from "./audit-types";
import { computeScenario, type ScenarioInput } from "./scenario";

function makeSku(overrides: Partial<Sku> & Pick<Sku, "sku">): Sku {
  const { sku, ...rest } = overrides;
  return {
    sku,
    name: `Товар ${sku}`,
    category: "Категория",
    channel: "Опт",
    status: "stable",
    statusLabel: "Стабильный",
    qtySold: 1000,
    returnsQty: 0,
    grossRevenue: 0,
    discount: 0,
    returnsAmount: 0,
    revenue: 0,
    cogs: 0,
    grossProfit: 0,
    grossMargin: 0,
    packagingCost: 0,
    assemblyCost: 0,
    deliveryCost: 0,
    commission: 0,
    returnsCost: 0,
    variableCosts: 0,
    contributionProfit: 0,
    contributionMargin: 0,
    storageCost: 0,
    fixedLaborCost: 0,
    allocatedIndirect: 0,
    fullProfit: 0,
    fullMargin: 0,
    unitPrice: 0,
    unitFullCost: 0,
    breakevenPrice: 0,
    revenueShare: 0,
    profitShare: 0,
    areaDays: 0,
    minutes: 0,
    returnRate: 0,
    topDriver: { key: "cogs", label: "Себестоимость", amount: 0, shareOfRevenue: 0 },
    insight: "",
    actionTitle: "",
    actionDetail: "",
    actionType: "keep",
    actionEffect: 0,
    priceLiftToBreakeven: 0,
    dataQuality: "факт",
    qualityEstimated: false,
    ...rest,
  };
}

/** Звезда: вклад 150 000 ₽, полная прибыль 100 000 ₽. */
const STAR = makeSku({
  sku: "T-STAR",
  status: "star",
  statusLabel: "Звезда",
  revenue: 1_000_000,
  cogs: 600_000,
  deliveryCost: 50_000,
  contributionProfit: 150_000,
  storageCost: 30_000,
  fixedLaborCost: 20_000,
  allocatedIndirect: 50_000,
  fullProfit: 100_000,
});

/** Балласт: вклад −40 000 ₽, полная прибыль −70 000 ₽. */
const BALLAST = makeSku({
  sku: "T-BALLAST",
  status: "ballast",
  statusLabel: "Балласт",
  revenue: 500_000,
  cogs: 450_000,
  deliveryCost: 30_000,
  contributionProfit: -40_000,
  storageCost: 18_000,
  fixedLaborCost: 12_000,
  allocatedIndirect: 30_000,
  fullProfit: -70_000,
});

const NONE: ScenarioInput = { pricePct: 0, cogsPct: 0, deliveryPct: 0, excluded: [] };

function input(overrides: Partial<ScenarioInput>): ScenarioInput {
  return { ...NONE, ...overrides };
}

describe("computeScenario", () => {
  it("does not change anything when all levers are zero", () => {
    const result = computeScenario([STAR, BALLAST], NONE);

    expect(result.baseProfit).toBe(30_000);
    expect(result.scenarioProfit).toBe(30_000);
    expect(result.delta).toBe(0);
    expect(result.baseContribution).toBe(110_000);
    expect(result.scenarioContribution).toBe(110_000);
    expect(result.contributionDelta).toBe(0);
    expect(result.baseRevenue).toBe(1_500_000);
    expect(result.scenarioRevenue).toBe(1_500_000);
    expect(result.baseMargin).toBeCloseTo(30_000 / 1_500_000, 10);
    expect(result.scenarioMargin).toBeCloseTo(30_000 / 1_500_000, 10);
    expect(result.negativeBefore).toBe(1);
    expect(result.negativeAfter).toBe(1);
    expect(result.remainingCount).toBe(2);
    expect(result.excludedCount).toBe(0);
    expect(result.excludedContribution).toBe(0);
    expect(result.priceEffect).toBe(0);
    expect(result.cogsEffect).toBe(0);
    expect(result.deliveryEffect).toBe(0);
    expect(result.excludeEffect).toBe(0);
  });

  it("increases profit and revenue when price grows by 10%", () => {
    const result = computeScenario([STAR], input({ pricePct: 0.1 }));

    expect(result.priceEffect).toBe(100_000);
    expect(result.delta).toBe(100_000);
    expect(result.scenarioProfit).toBe(200_000);
    expect(result.scenarioContribution).toBe(250_000);
    expect(result.contributionDelta).toBe(100_000);
    expect(result.scenarioRevenue).toBe(1_100_000);
    expect(result.baseRevenue).toBe(1_000_000);
    expect(result.baseMargin).toBeCloseTo(0.1, 10);
    expect(result.scenarioMargin).toBeCloseTo(200_000 / 1_100_000, 10);
    expect(result.cogsEffect).toBe(0);
    expect(result.deliveryEffect).toBe(0);
    expect(result.negativeAfter).toBe(0);
  });

  it("handles a price decrease including crossing below zero", () => {
    const mild = computeScenario([STAR], input({ pricePct: -0.1 }));
    expect(mild.priceEffect).toBe(-100_000);
    expect(mild.delta).toBe(-100_000);
    expect(mild.scenarioProfit).toBe(0);
    expect(mild.scenarioRevenue).toBe(900_000);
    expect(mild.negativeAfter).toBe(0);

    const deep = computeScenario([STAR], input({ pricePct: -0.2 }));
    expect(deep.scenarioProfit).toBe(-100_000);
    expect(deep.scenarioRevenue).toBe(800_000);
    expect(deep.scenarioMargin).toBeCloseTo(-100_000 / 800_000, 10);
    expect(deep.negativeAfter).toBe(1);
  });

  it("reduces profit when cogs grow by 10% and does not touch revenue", () => {
    const result = computeScenario([STAR], input({ cogsPct: 0.1 }));

    expect(result.cogsEffect).toBe(-60_000);
    expect(result.delta).toBe(-60_000);
    expect(result.scenarioProfit).toBe(40_000);
    expect(result.scenarioContribution).toBe(90_000);
    expect(result.contributionDelta).toBe(-60_000);
    expect(result.scenarioRevenue).toBe(1_000_000);
    expect(result.scenarioMargin).toBeCloseTo(40_000 / 1_000_000, 10);
    expect(result.priceEffect).toBe(0);
    expect(result.deliveryEffect).toBe(0);
  });

  it("reduces profit when delivery grows and increases it when delivery falls", () => {
    const up = computeScenario([STAR], input({ deliveryPct: 0.1 }));
    expect(up.deliveryEffect).toBe(-5_000);
    expect(up.delta).toBe(-5_000);
    expect(up.scenarioProfit).toBe(95_000);
    expect(up.scenarioContribution).toBe(145_000);

    const down = computeScenario([STAR], input({ deliveryPct: -0.1 }));
    expect(down.deliveryEffect).toBe(5_000);
    expect(down.delta).toBe(5_000);
    expect(down.scenarioProfit).toBe(105_000);
    expect(down.scenarioContribution).toBe(155_000);
  });

  it("adds price and cogs effects exactly", () => {
    const result = computeScenario([STAR], input({ pricePct: 0.1, cogsPct: 0.1 }));

    expect(result.priceEffect).toBe(100_000);
    expect(result.cogsEffect).toBe(-60_000);
    expect(result.delta).toBe(40_000);
    expect(result.scenarioProfit).toBe(140_000);
    expect(result.contributionDelta).toBe(40_000);
    expect(result.scenarioContribution).toBe(190_000);
  });

  it("keeps the effects additive for arbitrary percentages and both SKUs", () => {
    const result = computeScenario(
      [STAR, BALLAST],
      input({ pricePct: 0.077, cogsPct: 0.133, deliveryPct: 0.111 }),
    );

    expect(
      result.priceEffect + result.cogsEffect + result.deliveryEffect + result.excludeEffect,
    ).toBe(result.delta);
    expect(result.scenarioProfit).toBe(result.baseProfit + result.delta);
    expect(result.scenarioContribution).toBe(result.baseContribution + result.contributionDelta);
    expect(result.delta).toBe(result.contributionDelta);
    expect(result.negativeAfter).toBe(1);
  });

  it("lowers profit when excluding a SKU with positive contribution (fixed pools stay)", () => {
    const result = computeScenario([STAR, BALLAST], input({ excluded: ["T-STAR"] }));

    expect(result.excludeEffect).toBe(-150_000);
    expect(result.excludedContribution).toBe(150_000);
    expect(result.excludedCount).toBe(1);
    expect(result.remainingCount).toBe(1);
    expect(result.delta).toBe(-150_000);
    expect(result.delta).toBeLessThan(0);
    expect(result.scenarioProfit).toBe(-120_000);
    expect(result.scenarioProfit).toBeLessThan(result.baseProfit);
    expect(result.scenarioContribution).toBe(-40_000);
    expect(result.contributionDelta).toBe(-150_000);
    expect(result.scenarioRevenue).toBe(500_000);
    expect(result.negativeAfter).toBe(1);
    expect(result.negativeBefore).toBe(1);
  });

  it("raises profit when excluding a SKU with negative contribution", () => {
    const result = computeScenario([STAR, BALLAST], input({ excluded: ["T-BALLAST"] }));

    expect(result.excludeEffect).toBe(40_000);
    expect(result.excludedContribution).toBe(-40_000);
    expect(result.excludedCount).toBe(1);
    expect(result.remainingCount).toBe(1);
    expect(result.delta).toBe(40_000);
    expect(result.scenarioProfit).toBe(70_000);
    expect(result.scenarioContribution).toBe(150_000);
    expect(result.contributionDelta).toBe(40_000);
    expect(result.scenarioRevenue).toBe(1_000_000);
    expect(result.negativeAfter).toBe(0);
    expect(result.negativeBefore).toBe(1);
  });

  it("reallocates fixed pools on exclusion when counting negative SKU", () => {
    // A (risk): вклад 40 000 ₽, распределено 100 000 ₽ (80/20), полная −60 000 ₽.
    // B (stable): вклад 80 000 ₽, распределено 30 000 ₽ (20/10), полная +50 000 ₽.
    // После вывода A пул 130 000 ₽ остаётся и целиком ложится на B: 80 000 − 130 000 = −50 000 ₽.
    const risk = makeSku({
      sku: "T-RISK",
      status: "risk",
      statusLabel: "Съедает прибыль",
      revenue: 500_000,
      contributionProfit: 40_000,
      storageCost: 80_000,
      fixedLaborCost: 20_000,
      allocatedIndirect: 100_000,
      fullProfit: -60_000,
    });
    const stable = makeSku({
      sku: "T-STABLE",
      status: "stable",
      statusLabel: "Стабильный",
      revenue: 400_000,
      contributionProfit: 80_000,
      storageCost: 20_000,
      fixedLaborCost: 10_000,
      allocatedIndirect: 30_000,
      fullProfit: 50_000,
    });

    const base = computeScenario([risk, stable], NONE);
    expect(base.negativeBefore).toBe(1);
    expect(base.negativeAfter).toBe(1);

    const withoutRisk = computeScenario([risk, stable], input({ excluded: ["T-RISK"] }));
    expect(withoutRisk.scenarioProfit).toBe(-50_000);
    expect(withoutRisk.negativeAfter).toBe(1);

    const withoutStable = computeScenario([risk, stable], input({ excluded: ["T-STABLE"] }));
    expect(withoutStable.scenarioProfit).toBe(-90_000);
    expect(withoutStable.negativeAfter).toBe(1);
  });

  it("combines price, cogs, delivery and exclusion correctly", () => {
    const result = computeScenario(
      [STAR, BALLAST],
      input({ pricePct: 0.1, cogsPct: 0.1, deliveryPct: 0.1, excluded: ["T-BALLAST"] }),
    );

    expect(result.priceEffect).toBe(100_000);
    expect(result.cogsEffect).toBe(-60_000);
    expect(result.deliveryEffect).toBe(-5_000);
    expect(result.excludeEffect).toBe(40_000);
    expect(result.excludedContribution).toBe(-40_000);
    expect(result.delta).toBe(75_000);
    expect(result.scenarioProfit).toBe(105_000);
    expect(result.baseProfit).toBe(30_000);
    expect(result.scenarioContribution).toBe(185_000);
    expect(result.contributionDelta).toBe(75_000);
    expect(result.scenarioRevenue).toBe(1_100_000);
    expect(result.scenarioMargin).toBeCloseTo(105_000 / 1_100_000, 10);
    expect(result.remainingCount).toBe(1);
    expect(result.excludedCount).toBe(1);
    expect(result.negativeAfter).toBe(0);
  });

  it("does not apply price, cogs or delivery levers to excluded SKUs", () => {
    const result = computeScenario(
      [STAR, BALLAST],
      input({ pricePct: 0.1, cogsPct: 0.1, deliveryPct: 0.1, excluded: ["T-STAR"] }),
    );

    expect(result.excludeEffect).toBe(-150_000);
    // Остался только балласт: цена +10% даёт +50 000, закупка +10% — минус 45 000,
    // доставка +10% — минус 3 000.
    expect(result.priceEffect).toBe(50_000);
    expect(result.cogsEffect).toBe(-45_000);
    expect(result.deliveryEffect).toBe(-3_000);
    expect(result.delta).toBe(-148_000);
    expect(result.scenarioProfit).toBe(-118_000);
    expect(result.scenarioRevenue).toBe(550_000);
    expect(result.remainingCount).toBe(1);
    expect(result.excludedCount).toBe(1);
  });

  it("returns zeros for an empty SKU list", () => {
    const result = computeScenario([], input({ pricePct: 0.1, cogsPct: 0.1, excluded: ["T-STAR"] }));

    expect(result).toEqual({
      baseProfit: 0,
      scenarioProfit: 0,
      delta: 0,
      baseContribution: 0,
      scenarioContribution: 0,
      contributionDelta: 0,
      negativeBefore: 0,
      negativeAfter: 0,
      remainingCount: 0,
      excludedCount: 0,
      excludedContribution: 0,
      priceEffect: 0,
      cogsEffect: 0,
      deliveryEffect: 0,
      excludeEffect: 0,
      baseRevenue: 0,
      scenarioRevenue: 0,
      baseMargin: 0,
      scenarioMargin: 0,
    });
  });

  it("ignores duplicate and unknown keys in excluded", () => {
    const result = computeScenario(
      [STAR, BALLAST],
      input({ excluded: ["T-BALLAST", "T-BALLAST", "T-UNKNOWN"] }),
    );

    expect(result.excludedCount).toBe(1);
    expect(result.remainingCount).toBe(1);
    expect(result.excludedContribution).toBe(-40_000);
    expect(result.excludeEffect).toBe(40_000);
    expect(result.delta).toBe(40_000);
    expect(result.scenarioProfit).toBe(70_000);

    const unknownOnly = computeScenario([STAR, BALLAST], input({ excluded: ["T-UNKNOWN"] }));
    expect(unknownOnly.excludedCount).toBe(0);
    expect(unknownOnly.remainingCount).toBe(2);
    expect(unknownOnly.delta).toBe(0);
    expect(unknownOnly.excludeEffect).toBe(0);
  });

  it("supports negative percentages for cogs and delivery", () => {
    const cheaper = computeScenario([STAR], input({ cogsPct: -0.1, deliveryPct: -0.2 }));
    expect(cheaper.cogsEffect).toBe(60_000);
    expect(cheaper.deliveryEffect).toBe(10_000);
    expect(cheaper.delta).toBe(70_000);
    expect(cheaper.scenarioProfit).toBe(170_000);
    expect(cheaper.scenarioContribution).toBe(220_000);
    expect(cheaper.negativeBefore).toBe(0);
    expect(cheaper.negativeAfter).toBe(0);
  });

  it("keeps fixed indirect pools when every SKU is excluded", () => {
    const result = computeScenario(
      [STAR, BALLAST],
      input({ excluded: ["T-STAR", "T-BALLAST"] }),
    );

    expect(result.remainingCount).toBe(0);
    expect(result.excludedCount).toBe(2);
    expect(result.excludedContribution).toBe(110_000);
    expect(result.excludeEffect).toBe(-110_000);
    expect(result.scenarioContribution).toBe(0);
    expect(result.contributionDelta).toBe(-110_000);
    // Полная прибыль = −80 000 ₽: распределённые постоянные расходы (50 000 + 30 000) остались.
    expect(result.scenarioProfit).toBe(-80_000);
    expect(result.delta).toBe(-110_000);
    expect(result.scenarioRevenue).toBe(0);
    expect(result.scenarioMargin).toBe(0);
    expect(result.negativeAfter).toBe(0);
  });

  it("matches hand-checked numbers on real demo SKUs", () => {
    const vec001 = makeSku({
      sku: "VEC-001",
      status: "star",
      revenue: 15_800_000,
      cogs: 10_353_086,
      deliveryCost: 395_000,
      contributionProfit: 4_423_904,
      storageCost: 180_000,
      fixedLaborCost: 109_580,
      allocatedIndirect: 289_580,
      fullProfit: 4_134_324,
    });
    const vec020 = makeSku({
      sku: "VEC-020",
      status: "ballast",
      revenue: 2_800_000,
      cogs: 2_039_945,
      deliveryCost: 168_000,
      contributionProfit: -126_021,
      storageCost: 50_000,
      fixedLaborCost: 27_507,
      allocatedIndirect: 77_507,
      fullProfit: -203_528,
    });

    const result = computeScenario(
      [vec001, vec020],
      input({ pricePct: 0.1, cogsPct: 0.1, deliveryPct: 0.1, excluded: ["VEC-020"] }),
    );

    expect(result.baseProfit).toBe(3_930_796);
    expect(result.baseContribution).toBe(4_297_883);
    expect(result.priceEffect).toBe(1_580_000);
    expect(result.cogsEffect).toBe(-1_035_309);
    expect(result.deliveryEffect).toBe(-39_500);
    expect(result.excludeEffect).toBe(126_021);
    expect(result.excludedContribution).toBe(-126_021);
    expect(result.delta).toBe(631_212);
    expect(result.scenarioProfit).toBe(4_562_008);
    expect(result.contributionDelta).toBe(631_212);
    expect(result.scenarioContribution).toBe(4_929_095);
    expect(result.scenarioRevenue).toBe(17_380_000);
    expect(result.remainingCount).toBe(1);
    expect(result.excludedCount).toBe(1);
    expect(result.negativeBefore).toBe(1);
    expect(result.negativeAfter).toBe(0);

    const excludeStar = computeScenario([vec001, vec020], input({ excluded: ["VEC-001"] }));
    expect(excludeStar.excludeEffect).toBe(-4_423_904);
    expect(excludeStar.scenarioProfit).toBe(-493_108);
    expect(excludeStar.scenarioProfit).toBeLessThan(excludeStar.baseProfit);
  });
});
