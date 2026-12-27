import type { AuditData, Sku } from "./audit-types";

export interface OverviewDerived {
  riskCount: number;
  ballastCount: number;
  /** Зона риска + балласт: все SKU с отрицательной полной прибылью. */
  problemCount: number;
  /** Сколько прибыли съедает зона риска: сумма (−fullProfit) по статусу risk. */
  riskLoss: number;
  /** Отрицательный вклад балласта: сумма (−contributionProfit) по статусу ballast. */
  ballastLoss: number;
  negativeFullProfitCount: number;
  /** SKU со статусом risk/ballast, отсортированные по полной прибыли по возрастанию. */
  topProblems: Sku[];
  /** Топ-3 SKU по модулю полной прибыли — для подписей на карте. */
  topProfitSkus: Sku[];
}

function byCode(a: Sku, b: Sku): number {
  return a.sku.localeCompare(b.sku, "ru");
}

export function deriveOverview(audit: Pick<AuditData, "skus">): OverviewDerived {
  const { skus } = audit;
  const risk = skus.filter((sku) => sku.status === "risk");
  const ballast = skus.filter((sku) => sku.status === "ballast");
  const topProblems = [...risk, ...ballast].sort(
    (a, b) => a.fullProfit - b.fullProfit || byCode(a, b),
  );
  const riskLoss = risk.reduce((sum, sku) => sum + Math.max(0, -sku.fullProfit), 0);
  const ballastLoss = ballast.reduce((sum, sku) => sum + Math.max(0, -sku.contributionProfit), 0);
  const negativeFullProfitCount = skus.filter((sku) => sku.fullProfit < 0).length;
  const topProfitSkus = [...skus]
    .sort((a, b) => Math.abs(b.fullProfit) - Math.abs(a.fullProfit) || byCode(a, b))
    .slice(0, 3);

  return {
    riskCount: risk.length,
    ballastCount: ballast.length,
    problemCount: topProblems.length,
    riskLoss,
    ballastLoss,
    negativeFullProfitCount,
    topProblems,
    topProfitSkus,
  };
}

/* ------------------------------------------------------------------ */
/*  Карта прибыльности                                                 */
/* ------------------------------------------------------------------ */

export interface ProfitMapPoint {
  sku: Sku;
  /** Доля выручки SKU, % (0..xMax). */
  x: number;
  /** Доля полной прибыли, % (может быть отрицательной). */
  y: number;
  /** Относительный размер точки 0..1 (корень из доли выручки). */
  sizeFactor: number;
}

export interface ProfitMapDomain {
  points: ProfitMapPoint[];
  xMax: number;
  xStep: number;
  yMin: number;
  yMax: number;
  yStep: number;
  negativeCount: number;
  /** Пояснение к оси Y, если суммарная полная прибыль не положительна. */
  axisNote: string | null;
}

const TICK_EPSILON = 1e-9;

function niceStep(rawMax: number, tickCount: number): number {
  if (!Number.isFinite(rawMax) || rawMax <= 0) return 1;
  const rough = rawMax / Math.max(1, tickCount);
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const normalized = rough / magnitude;
  const nice =
    normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 5 ? 5 : 10;
  return nice * magnitude;
}

/**
 * Считает домен и точки для scatter-карты.
 * X — доля выручки SKU, %. Y — доля полной прибыли SKU в суммарной полной прибыли, %
 * (сумма Y по всем SKU = 100%, убыточные SKU попадают ниже нуля).
 * Если суммарная полная прибыль ≤ 0, Y считается от максимального отклонения.
 */
export function buildProfitMapDomain(
  audit: Pick<AuditData, "skus" | "summary">,
  tickCount = 5,
): ProfitMapDomain | null {
  const { skus, summary } = audit;
  if (skus.length === 0) return null;

  const ticks = Math.max(2, Math.min(10, Math.trunc(tickCount)));
  const xs = skus.map((sku) => Math.max(0, sku.revenueShare * 100));
  const maxXValue = Math.max(...xs, 0);
  const rawX = Math.max(maxXValue * 1.06, 1);
  const xStep = niceStep(rawX, ticks);
  const xMax = Math.max(Math.ceil((rawX - TICK_EPSILON) / xStep) * xStep, xStep);

  const total = summary.fullProfit;
  const useTotal = Number.isFinite(total) && total > 0;
  const maxAbs = Math.max(...skus.map((sku) => Math.abs(sku.fullProfit)), 1);
  const ys = skus.map((sku) =>
    useTotal ? (sku.fullProfit / total) * 100 : (sku.fullProfit / maxAbs) * 100,
  );

  const maxYValue = Math.max(...ys, 0);
  const minYValue = Math.min(...ys, 0);
  const rawMaxY = Math.max(maxYValue * 1.08, 1);
  const rawMinY = minYValue < 0 ? minYValue * 1.25 : 0;
  const span = Math.max(rawMaxY - rawMinY, 1);
  const yStep = niceStep(span, ticks);
  const yMax = Math.max(Math.ceil((rawMaxY - TICK_EPSILON) / yStep) * yStep, yStep);
  const yMin =
    rawMinY < 0 ? Math.min(Math.floor((rawMinY + TICK_EPSILON) / yStep) * yStep, 0) : 0;

  const maxShare = Math.max(...skus.map((sku) => Math.max(0, sku.revenueShare)), 0);
  const points: ProfitMapPoint[] = skus.map((sku, index) => ({
    sku,
    x: xs[index],
    y: ys[index],
    sizeFactor:
      maxShare > 0
        ? Math.sqrt(Math.max(0, Math.min(1, Math.max(0, sku.revenueShare) / maxShare)))
        : 0.5,
  }));

  return {
    points,
    xMax,
    xStep,
    yMin,
    yMax,
    yStep,
    negativeCount: skus.filter((sku) => sku.fullProfit < 0).length,
    axisNote: useTotal
      ? null
      : "Суммарная прибыль после склада не положительна, поэтому по вертикали — отклонение от максимального убытка.",
  };
}

/* ------------------------------------------------------------------ */
/*  Лендинг: снимок цифр из аудита или демо-заглушка                   */
/* ------------------------------------------------------------------ */

export interface LandingDriver {
  label: string;
  amount: number | null;
}

export interface LandingSnapshot {
  /** true — цифры взяты из активного аудита, false — показан демо-пример. */
  fromAudit: boolean;
  company: string;
  period: string;
  skuCount: number;
  riskCount: number;
  qualityScore: number;
  revenue: number;
  grossProfit: number;
  grossMargin: number;
  contributionProfit: number;
  contributionMargin: number;
  fullProfit: number;
  fullMargin: number;
  allocatedIndirect: number;
  unallocatedIndirect: number;
  riskLoss: number;
  drivers: LandingDriver[];
}

/** Демо-цифры для лендинга, если файл активного аудита ещё не создан. */
export const FALLBACK_SNAPSHOT: LandingSnapshot = {
  fromAudit: false,
  company: "ООО «Вектор»",
  period: "III квартал 2026",
  skuCount: 36,
  riskCount: 9,
  qualityScore: 90,
  revenue: 128_400_000,
  grossProfit: 44_139_871,
  grossMargin: 0.343768,
  contributionProfit: 21_324_036,
  contributionMargin: 0.166075,
  fullProfit: 13_824_036,
  fullMargin: 0.107664,
  allocatedIndirect: 7_500_000,
  unallocatedIndirect: 1_400_000,
  riskLoss: 1_240_216,
  drivers: [
    { label: "Площадь × дни хранения", amount: 5_400_000 },
    { label: "Минуты сборки и упаковки", amount: 2_100_000 },
  ],
};

const DEFAULT_DRIVERS: LandingDriver[] = [
  { label: "Площадь × дни хранения", amount: null },
  { label: "Минуты сборки и упаковки", amount: null },
  { label: "Заказы и доставка", amount: null },
];

export function buildLandingSnapshot(audit: AuditData | null): LandingSnapshot {
  if (!audit) {
    return { ...FALLBACK_SNAPSHOT, drivers: FALLBACK_SNAPSHOT.drivers.map((driver) => ({ ...driver })) };
  }
  const { meta, summary, pools } = audit;
  const view = deriveOverview(audit);
  const allocatedDrivers = pools
    .filter((pool) => pool.driver !== "unallocated")
    .map((pool) => ({ label: pool.driverLabel || pool.name, amount: pool.amount }));

  return {
    fromAudit: true,
    company: meta.company,
    period: meta.period,
    skuCount: summary.skuCount,
    riskCount: view.riskCount,
    qualityScore: audit.quality.score,
    revenue: summary.revenue,
    grossProfit: summary.grossProfit,
    grossMargin: summary.grossMargin,
    contributionProfit: summary.contributionProfit,
    contributionMargin: summary.contributionMargin,
    fullProfit: summary.fullProfit,
    fullMargin: summary.fullMargin,
    allocatedIndirect: summary.allocatedIndirect,
    unallocatedIndirect: summary.unallocatedIndirect,
    riskLoss: view.riskLoss,
    drivers: allocatedDrivers.length > 0 ? allocatedDrivers : DEFAULT_DRIVERS,
  };
}
