import type { AuditQuality, QualityBasis, SkuStatus } from "./audit-types";

export type StatusTone = "star" | "donor" | "stable" | "risk" | "ballast";

/** Цвета статусов для точек, легенды и SVG-карты (единые для всего интерфейса). */
export const STATUS_COLORS: Record<SkuStatus, string> = {
  star: "#2563EB",
  donor: "#D97706",
  stable: "#94A3B8",
  risk: "#E11D48",
  ballast: "#991B1B",
};

/** Порядок статусов в легенде: от лучших к худшим. */
export const STATUS_LEGEND_ORDER: readonly SkuStatus[] = [
  "star",
  "donor",
  "stable",
  "risk",
  "ballast",
];

/** Ключи счётчиков в summary.counts для каждого статуса. */
export const STATUS_COUNT_KEY: Record<SkuStatus, keyof AuditQualityCounts> = {
  star: "stars",
  donor: "donors",
  stable: "stable",
  risk: "risk",
  ballast: "ballast",
};

export interface AuditQualityCounts {
  stars: number;
  donors: number;
  stable: number;
  risk: number;
  ballast: number;
}

export const STATUS_DESCRIPTIONS: Record<SkuStatus, string> = {
  star: "Прибыль после склада от 15% выручки — лидер по прибыли",
  donor: "Большая выручка, небольшая прибыль после склада",
  stable: "Работают ровно, без сюрпризов",
  risk: "Убыток после склада и зарплат, хотя до склада товар прибыльный",
  ballast: "Убыток уже после переменных расходов — не покрывает доставку, сборку и возвраты",
};

export interface QualityMeta {
  label: string;
  color: string;
  description: string;
}

export const QUALITY_META: Record<AuditQuality["status"], QualityMeta> = {
  high: {
    label: "Данные полные",
    color: "var(--success-ink)",
    description: "Данные полные: расчёту можно доверять, а что приняли в расчёте — перечислено явно.",
  },
  medium: {
    label: "Данные средне полные",
    color: "var(--warning-ink)",
    description:
      "Часть показателей рассчитана по оценке — выводы верны, но перед решением проверьте, что приняли в расчёте.",
  },
  low: {
    label: "Данные требуют проверки",
    color: "var(--danger)",
    description: "Много оценок или пропусков — используйте расчёт как первое приближение.",
  },
};

export function qualityMeta(status: AuditQuality["status"]): QualityMeta {
  return QUALITY_META[status] ?? QUALITY_META.medium;
}

/** Цвет кольца качества по баллу (порог high ≥ 85, medium ≥ 65 — как в спецификации). */
export function qualityColorByScore(score: number): string {
  if (score >= 85) return QUALITY_META.high.color;
  if (score >= 65) return QUALITY_META.medium.color;
  return QUALITY_META.low.color;
}

/** Класс бейджа для статуса качества данных. */
export function qualityBadgeClass(status: AuditQuality["status"]): string {
  if (status === "high") return "badge badge-success";
  if (status === "medium") return "badge badge-warning";
  return "badge badge-danger";
}

/** Класс бейджа для базы допущения: факт / оценка / политика. */
export function basisBadgeClass(basis: QualityBasis): string {
  if (basis === "факт") return "badge badge-success";
  if (basis === "оценка") return "badge badge-warning";
  return "badge badge-neutral";
}

/** Человекочитаемая подпись базы допущения. */
export const BASIS_LABELS: Record<QualityBasis, string> = {
  факт: "факт",
  оценка: "оценка",
  политика: "политика",
};
