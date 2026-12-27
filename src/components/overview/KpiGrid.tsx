import {
  ChartNoAxesCombined,
  CircleDollarSign,
  Layers,
  Warehouse,
  type LucideIcon,
} from "lucide-react";
import type { AuditData } from "@/lib/audit-types";
import { formatCompactMoney, formatMoney, formatPercent } from "@/lib/format";

interface KpiCard {
  key: string;
  label: string;
  icon: LucideIcon;
  value: number;
  margin?: string;
  hint: string;
}

/** Четыре ключевых показателя из summary: 2×2 на мобильном, 4 в ряд на desktop. */
export function KpiGrid({ audit }: { audit: AuditData }) {
  const { summary } = audit;
  const cards: KpiCard[] = [
    {
      key: "revenue",
      label: "Выручка нетто",
      icon: CircleDollarSign,
      value: summary.revenue,
      hint: `Уже за вычетом скидок (${formatCompactMoney(summary.totalDiscount)}) и возвратов (${formatCompactMoney(summary.totalReturnsAmount)}).`,
    },
    {
      key: "gross",
      label: "Валовая прибыль",
      icon: Layers,
      value: summary.grossProfit,
      margin: formatPercent(summary.grossMargin),
      hint: "Выручка минус себестоимость проданных товаров.",
    },
    {
      key: "contribution",
      label: "Маржинальная прибыль",
      icon: ChartNoAxesCombined,
      value: summary.contributionProfit,
      margin: formatPercent(summary.contributionMargin),
      hint: "После сборки, доставки, комиссий и возвратов.",
    },
    {
      key: "allocated",
      label: "Распределённые постоянные",
      icon: Warehouse,
      value: summary.allocatedIndirect,
      hint:
        summary.unallocatedIndirect > 0
          ? `Склад и персонал по драйверам. И ещё ${formatCompactMoney(summary.unallocatedIndirect)} не распределены.`
          : "Склад и персонал по драйверам. Все постоянные расходы распределены на SKU.",
    },
  ];

  return (
    <section aria-label="Ключевые показатели">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          const compact = formatCompactMoney(card.value);
          const full = formatMoney(card.value);
          return (
            <article key={card.key} className="card flex min-w-0 flex-col p-4 sm:p-5">
              <span
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-accent-soft text-accent-soft-ink"
                aria-hidden="true"
              >
                <Icon size={18} />
              </span>
              <p className="mt-3.5 text-[0.78rem] font-semibold leading-tight text-muted sm:text-[0.82rem]">
                {card.label}
              </p>
              <p
                className="mt-1.5 whitespace-nowrap text-[1.12rem] font-extrabold leading-tight tracking-[-0.02em] num sm:text-[1.5rem] lg:text-[1.12rem] xl:text-[1.45rem]"
                style={{ color: card.value < 0 ? "var(--danger)" : "var(--ink)" }}
                title={full}
              >
                <span className="sm:hidden">{compact}</span>
                <span className="hidden sm:inline">{full}</span>
              </p>
              {card.margin && (
                <p className="mt-1.5">
                  <span className="badge badge-success">маржа {card.margin}</span>
                </p>
              )}
              <p className="mt-2 text-xs leading-relaxed text-muted">{card.hint}</p>
            </article>
          );
        })}
      </div>
    </section>
  );
}
