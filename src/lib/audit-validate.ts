import type { AuditData } from "./audit-types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

const SKU_NUMBER_KEYS = [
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
  "actionEffect",
  "priceLiftToBreakeven",
] as const;

function isSku(value: unknown): boolean {
  if (!isRecord(value)) return false;
  if (!SKU_NUMBER_KEYS.every((key) => isFiniteNumber(value[key]))) return false;
  if (!isRecord(value.topDriver)) return false;
  const driver = value.topDriver;
  if (
    !isString(driver.key) ||
    !isString(driver.label) ||
    !isFiniteNumber(driver.amount) ||
    !isFiniteNumber(driver.shareOfRevenue)
  ) {
    return false;
  }
  return (
    isString(value.sku) &&
    isString(value.name) &&
    isString(value.category) &&
    isString(value.channel) &&
    isString(value.status) &&
    isString(value.statusLabel) &&
    isString(value.insight) &&
    isString(value.actionTitle) &&
    isString(value.actionDetail) &&
    isString(value.dataQuality)
  );
}

const SUMMARY_NUMBER_KEYS = [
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
  "totalDiscount",
  "totalReturnsAmount",
] as const;

const COUNT_KEYS = ["stars", "donors", "stable", "risk", "ballast"] as const;

function isCoverageItem(value: unknown): boolean {
  return (
    isRecord(value) &&
    isString(value.key) &&
    isString(value.label) &&
    isFiniteNumber(value.value) &&
    isString(value.detail)
  );
}

function isIssue(value: unknown): boolean {
  return (
    isRecord(value) &&
    isString(value.title) &&
    isString(value.description) &&
    Array.isArray(value.skuIds)
  );
}

/**
 * Минимальная проверка формы активного аудита перед тем, как отдавать его в UI.
 * Полную валидацию расчёта делает Python-движок; здесь важно не упасть на битом JSON.
 */
export function isAuditData(value: unknown): value is AuditData {
  if (!isRecord(value)) return false;
  const { meta, summary, pools, skus, actions, quality } = value;

  if (!isRecord(meta) || !isString(meta.id) || !isString(meta.company) || !isString(meta.period)) {
    return false;
  }

  if (!isRecord(summary)) return false;
  if (!SUMMARY_NUMBER_KEYS.every((key) => isFiniteNumber(summary[key]))) return false;
  if (!isRecord(summary.counts)) return false;
  if (!COUNT_KEYS.every((key) => isFiniteNumber((summary.counts as Record<string, unknown>)[key]))) {
    return false;
  }

  if (!Array.isArray(pools) || !pools.every(isRecord)) return false;
  if (!Array.isArray(actions) || !actions.every(isRecord)) return false;
  if (!Array.isArray(skus) || !skus.every(isSku)) return false;

  if (
    !isRecord(quality) ||
    !isFiniteNumber(quality.score) ||
    !isString(quality.status) ||
    !["high", "medium", "low"].includes(quality.status)
  ) {
    return false;
  }
  if (!Array.isArray(quality.coverage) || !quality.coverage.every(isCoverageItem)) return false;
  if (!Array.isArray(quality.issues) || !quality.issues.every(isIssue)) return false;
  if (!Array.isArray(quality.assumptions) || !quality.assumptions.every(isRecord)) return false;
  if (!Array.isArray(quality.checks) || !quality.checks.every(isRecord)) return false;

  return true;
}

/**
 * Проверка свежего результата Python-движка перед заменой активного аудита.
 * Строже, чем `isAuditData` для чтения: нужен хотя бы один SKU, заполненные
 * компания и период и известный источник. Битый JSON не должен попасть в `data/`.
 */
export function validateAuditShape(data: unknown): data is AuditData {
  if (!isAuditData(data)) return false;
  const { meta, skus } = data;
  if (meta.company.trim() === "" || meta.period.trim() === "") return false;
  if (meta.source !== "demo" && meta.source !== "upload") return false;
  if (skus.length === 0) return false;
  return true;
}
