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
      label: "Выручка",
      icon: CircleDollarSign,
      value: summary.revenue,
      hint: `После скидок (${formatCompactMoney(summary.totalDiscount)}) и возвратов (${formatCompactMoney(summary.totalReturnsAmount)}).`,
    },
    {
      key: "gross",
      label: "Прибыль после закупки",
      icon: Layers,
      value: summary.grossProfit,
      margin: formatPercent(summary.grossMargin),
      hint: "Выручка минус закупка · валовая прибыль.",
    },
    {
      key: "contribution",
      label: "Прибыль после переменных расходов",
      icon: ChartNoAxesCombined,
      value: summary.contributionProfit,
      margin: formatPercent(summary.contributionMargin),
      hint: "После доставки, сборки, комиссий и возвратов · маржинальная прибыль.",
    },
    {
      key: "allocated",
      label: "Расходы склада и зарплат",
      icon: Warehouse,
      value: summary.allocatedIndirect,
      hint:
        summary.unallocatedIndirect > 0
          ? `Отнесены на товары по площади, дням хранения и минутам сборки. Ещё ${formatCompactMoney(summary.unallocatedIndirect)} расходов компании не отнесены на товары.`
          : "Отнесены на товары по площади, дням хранения и минутам сборки. Все постоянные расходы отнесены на товары.",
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
                  <span className="badge badge-success">{card.margin} выручки</span>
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
