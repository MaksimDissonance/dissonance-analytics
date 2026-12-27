import type { Sku } from "./audit-types";

export interface ScenarioInput {
  /** Изменение цены долей: 0.1 = +10%. */
  pricePct: number;
  /** Изменение себестоимости долей: 0.1 = +10% к закупке. */
  cogsPct: number;
  /** Изменение доставки долей: 0.1 = +10% к доставке. */
  deliveryPct: number;
  /** Артикулы SKU, которые исключаем из ассортимента. */
  excluded: string[];
}

export interface ScenarioResult {
  baseProfit: number;
  scenarioProfit: number;
  delta: number;
  baseContribution: number;
  scenarioContribution: number;
  contributionDelta: number;
  negativeBefore: number;
  negativeAfter: number;
  remainingCount: number;
  excludedCount: number;
  excludedContribution: number;
  priceEffect: number;
  cogsEffect: number;
  deliveryEffect: number;
  excludeEffect: number;
  baseRevenue: number;
  scenarioRevenue: number;
  baseMargin: number;
  scenarioMargin: number;
}

function safePct(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

/** Убирает «−0», чтобы нулевые суммы совпадали по Object.is. */
function noNegativeZero(value: number): number {
  return value === 0 ? 0 : value;
}

/**
 * Округляет компоненты Δ до целых рублей так, чтобы их сумма точно равнялась `target`
 * (метод наибольших остатков). Так разложение эффекта сходится с итоговым Δ до рубля.
 */
function apportionRounded(parts: number[], target: number): number[] {
  const result = parts.map((part) => Math.trunc(part));
  let remainder = target - result.reduce((sum, part) => sum + part, 0);
  if (remainder === 0) return result;

  const step = remainder > 0 ? 1 : -1;
  const order = parts
    .map((part, index) => ({ index, frac: part - Math.trunc(part) }))
    .filter(({ frac }) => Math.sign(frac) === step)
    .sort((a, b) => Math.abs(b.frac) - Math.abs(a.frac) || a.index - b.index);

  let cursor = 0;
  while (remainder !== 0 && order.length > 0 && cursor < order.length + parts.length) {
    result[order[cursor % order.length].index] += step;
    remainder -= step;
    cursor += 1;
  }
  if (remainder !== 0) {
    let largest = 0;
    for (let index = 1; index < result.length; index += 1) {
      if (Math.abs(parts[index]) > Math.abs(parts[largest])) largest = index;
    }
    result[largest] += remainder;
  }
  return result;
}

/**
 * Считает сценарий «что если» при неизменном спросе.
 *
 * - Для оставшихся SKU: цена меняет выручку и прибыль на `revenue * pricePct`,
 *   закупка — на `−cogs * cogsPct`, доставка — на `−deliveryCost * deliveryPct`.
 *   Комиссии и постоянные пулы не меняются.
 * - Исключённые SKU теряют свой вклад (`contributionProfit`), а постоянные пулы
 *   остаются прежними и перераспределяются на оставшиеся. Поэтому вывод SKU
 *   с положительным вкладом уменьшает прибыль, а с отрицательным — увеличивает.
 */
export function computeScenario(skus: Sku[], input: ScenarioInput): ScenarioResult {
  const pricePct = safePct(input.pricePct);
  const cogsPct = safePct(input.cogsPct);
  const deliveryPct = safePct(input.deliveryPct);
  const excludedKeys = new Set(input.excluded);

  let baseProfitRaw = 0;
  let baseContributionRaw = 0;
  let baseRevenueRaw = 0;
  let totalStorageRaw = 0;
  let totalFixedRaw = 0;
  let remainingRevenueRaw = 0;
  let remainingStorageRaw = 0;
  let remainingFixedRaw = 0;
  let priceRaw = 0;
  let cogsRaw = 0;
  let deliveryRaw = 0;
  let excludedContributionRaw = 0;
  let scenarioRevenueRaw = 0;
  let negativeBefore = 0;
  let excludedCount = 0;
  const remaining: Array<{ sku: Sku; leverDelta: number }> = [];

  for (const sku of skus) {
    baseProfitRaw += sku.fullProfit;
    baseContributionRaw += sku.contributionProfit;
    baseRevenueRaw += sku.revenue;
    totalStorageRaw += sku.storageCost;
    totalFixedRaw += sku.fixedLaborCost;
    if (sku.fullProfit < 0) negativeBefore += 1;

    if (excludedKeys.has(sku.sku)) {
      excludedCount += 1;
      excludedContributionRaw += sku.contributionProfit;
      continue;
    }

    const priceDelta = sku.revenue * pricePct;
    const cogsDelta = -sku.cogs * cogsPct;
    const deliveryDelta = -sku.deliveryCost * deliveryPct;

    priceRaw += priceDelta;
    cogsRaw += cogsDelta;
    deliveryRaw += deliveryDelta;
    scenarioRevenueRaw += sku.revenue * (1 + pricePct);
    remainingRevenueRaw += sku.revenue;
    remainingStorageRaw += sku.storageCost;
    remainingFixedRaw += sku.fixedLaborCost;
    remaining.push({ sku, leverDelta: priceDelta + cogsDelta + deliveryDelta });
  }

  // Постоянные пулы после исключения SKU не исчезают: они перераспределяются
  // на оставшиеся SKU пропорционально их прежним долям (если доля нулевая —
  // по выручке, в крайнем случае поровну). Иначе счётчик убыточных SKU врёт.
  let negativeAfter = 0;
  for (const { sku, leverDelta } of remaining) {
    const fallbackShare = remainingRevenueRaw > 0 ? sku.revenue / remainingRevenueRaw : 1 / remaining.length;
    const storageShare = remainingStorageRaw > 0 ? sku.storageCost / remainingStorageRaw : fallbackShare;
    const fixedShare = remainingFixedRaw > 0 ? sku.fixedLaborCost / remainingFixedRaw : fallbackShare;
    const newStorage = totalStorageRaw * storageShare;
    const newFixed = totalFixedRaw * fixedShare;
    const reallocationDelta = sku.storageCost + sku.fixedLaborCost - (newStorage + newFixed);
    if (sku.fullProfit + leverDelta + reallocationDelta < 0) negativeAfter += 1;
  }

  const excludeRaw = excludedContributionRaw === 0 ? 0 : -excludedContributionRaw;
  const totalRaw = priceRaw + cogsRaw + deliveryRaw + excludeRaw;

  const baseProfit = Math.round(baseProfitRaw);
  const baseContribution = Math.round(baseContributionRaw);
  const baseRevenue = Math.round(baseRevenueRaw);
  const scenarioProfitRaw = baseProfitRaw + totalRaw;
  const scenarioProfit = Math.round(scenarioProfitRaw);
  const scenarioContribution = Math.round(baseContributionRaw + totalRaw);
  const delta = scenarioProfit - baseProfit;
  const contributionDelta = scenarioContribution - baseContribution;
  const excludedContribution = Math.round(excludedContributionRaw);
  const scenarioRevenue = Math.round(scenarioRevenueRaw);

  const [priceEffect, cogsEffect, deliveryEffect, excludeEffect] = apportionRounded(
    [priceRaw, cogsRaw, deliveryRaw, excludeRaw],
    delta,
  );

  return {
    baseProfit: noNegativeZero(baseProfit),
    scenarioProfit: noNegativeZero(scenarioProfit),
    delta: noNegativeZero(delta),
    baseContribution: noNegativeZero(baseContribution),
    scenarioContribution: noNegativeZero(scenarioContribution),
    contributionDelta: noNegativeZero(contributionDelta),
    negativeBefore,
    negativeAfter,
    remainingCount: skus.length - excludedCount,
    excludedCount,
    excludedContribution: noNegativeZero(excludedContribution),
    priceEffect: noNegativeZero(priceEffect),
    cogsEffect: noNegativeZero(cogsEffect),
    deliveryEffect: noNegativeZero(deliveryEffect),
    excludeEffect: noNegativeZero(excludeEffect),
    baseRevenue: noNegativeZero(baseRevenue),
    scenarioRevenue: noNegativeZero(scenarioRevenue),
    baseMargin: baseRevenueRaw !== 0 ? baseProfitRaw / baseRevenueRaw : 0,
    scenarioMargin: scenarioRevenueRaw !== 0 ? scenarioProfitRaw / scenarioRevenueRaw : 0,
  };
}
