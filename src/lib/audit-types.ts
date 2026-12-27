export type QualityBasis = "факт" | "оценка" | "политика";
export type SkuStatus = "star" | "donor" | "stable" | "risk" | "ballast";
export type SkuDataQuality = "факт" | "оценка" | "частично";

export interface AuditMeta {
  id: string;
  company: string;
  period: string;
  createdAt: string;
  source: "demo" | "upload";
  currency: "RUB";
  skuCount: number;
  methodologyVersion: string;
}

export interface AuditSummary {
  revenue: number;
  cogs: number;
  grossProfit: number;
  grossMargin: number;
  variableCosts: number;
  contributionProfit: number;
  contributionMargin: number;
  allocatedIndirect: number;
  fullProfit: number;
  fullMargin: number;
  unallocatedIndirect: number;
  skuCount: number;
  riskCount: number;
  negativeContributionCount: number;
  counts: {
    stars: number;
    donors: number;
    stable: number;
    risk: number;
    ballast: number;
  };
  top10ProfitShare: number | null;
  totalDiscount: number;
  totalReturns: number;
  totalReturnsAmount: number;
}

export interface CostPool {
  id: string;
  name: string;
  amount: number;
  driver: "area_days" | "pick_pack_min" | "unallocated";
  driverLabel: string;
  allocated: number;
  method: string;
  basis: QualityBasis;
}

export interface TopDriver {
  key: "delivery" | "storage" | "assembly" | "returns" | "cogs";
  label: string;
  amount: number;
  shareOfRevenue: number;
}

export interface Sku {
  sku: string;
  name: string;
  category: string;
  channel: string;
  status: SkuStatus;
  statusLabel: string;
  qtySold: number;
  returnsQty: number;
  grossRevenue: number;
  discount: number;
  returnsAmount: number;
  revenue: number;
  cogs: number;
  grossProfit: number;
  grossMargin: number;
  packagingCost: number;
  assemblyCost: number;
  deliveryCost: number;
  commission: number;
  returnsCost: number;
  variableCosts: number;
  contributionProfit: number;
  contributionMargin: number;
  storageCost: number;
  fixedLaborCost: number;
  allocatedIndirect: number;
  fullProfit: number;
  fullMargin: number;
  unitPrice: number;
  unitFullCost: number;
  breakevenPrice: number;
  revenueShare: number;
  profitShare: number;
  areaDays: number;
  minutes: number;
  returnRate: number;
  topDriver: TopDriver;
  insight: string;
  actionTitle: string;
  actionDetail: string;
  actionType: "price_up" | "reduce_cost" | "exit" | "grow" | "rebalance" | "keep";
  actionEffect: number;
  priceLiftToBreakeven: number;
  dataQuality: SkuDataQuality;
  qualityEstimated: boolean;
}

export interface AuditAction {
  id: string;
  priority: number;
  title: string;
  description: string;
  effect: number;
  effectLabel: string;
  owner: string;
  skuIds: string[];
  confidence: "низкая" | "средняя" | "высокая";
  icon: "price" | "truck" | "exit" | "grow" | "layers";
}

export interface QualityCoverage {
  key: string;
  label: string;
  value: number;
  detail: string;
}

export interface QualityIssue {
  severity: "warning" | "info";
  title: string;
  description: string;
  skuIds: string[];
}

export interface QualityAssumption {
  title: string;
  description: string;
  basis: QualityBasis;
}

export interface QualityCheck {
  name: string;
  status: "pass" | "warning";
  detail: string;
}

export interface AuditQuality {
  score: number;
  status: "high" | "medium" | "low";
  coverage: QualityCoverage[];
  issues: QualityIssue[];
  assumptions: QualityAssumption[];
  checks: QualityCheck[];
}

export interface AuditData {
  meta: AuditMeta;
  summary: AuditSummary;
  pools: CostPool[];
  skus: Sku[];
  actions: AuditAction[];
  quality: AuditQuality;
}

export const STATUS_ORDER: SkuStatus[] = ["risk", "ballast", "donor", "stable", "star"];

export const STATUS_LABELS: Record<SkuStatus, string> = {
  star: "Лидер по прибыли",
  donor: "Мало прибыли",
  stable: "Стабильный",
  risk: "Съедает прибыль",
  ballast: "Убыток до склада",
};
