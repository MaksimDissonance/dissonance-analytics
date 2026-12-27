import {
  PackageX,
  Scale,
  ShieldCheck,
  Tag,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import type { Sku } from "@/lib/audit-types";
import { cn } from "@/lib/cn";
import { formatMoney, formatPercent, formatUnitPrice } from "@/lib/format";

interface ActionAdvice {
  icon: LucideIcon;
  tone: "danger" | "accent" | "success" | "neutral";
  note: string;
  priceNote: string;
  effectLabel: string | null;
  effectText: string | null;
  effectSign: 1 | -1 | 0;
}

function buildAdvice(sku: Sku): ActionAdvice {
  const breakeven = formatUnitPrice(sku.breakevenPrice);
  const current = formatUnitPrice(sku.unitPrice);
  const lift = formatPercent(sku.priceLiftToBreakeven);
  const cushion = sku.unitPrice > 0 ? 1 - sku.breakevenPrice / sku.unitPrice : 0;

  switch (sku.status) {
    case "risk":
      return {
        icon: Tag,
        tone: "danger",
        note: `${sku.statusLabel}: после склада и зарплат товар убыточен (${formatMoney(sku.fullProfit)}), но до склада приносит ${formatMoney(sku.contributionProfit)} прибыли после переменных расходов. Если просто убрать товар, прибыль упадёт на ${formatMoney(sku.contributionProfit)} — постоянные расходы перераспределятся на оставшиеся товары. Сначала цена и расходы.`,
        priceNote: `Цена без убытка — ${breakeven} при текущей ${current}: нужно +${lift} к цене.`,
        effectLabel: "Эффект для прибыли после склада, если поднять цену до безубыточной",
        effectText: formatMoney(sku.actionEffect, { sign: true }),
        effectSign: 1,
      };
    case "ballast":
      return {
        icon: PackageX,
        tone: "danger",
        note: `${sku.statusLabel}: после переменных расходов товар теряет ${formatMoney(Math.abs(sku.contributionProfit))} — убыток ещё до склада. Если вывести товар из ассортимента, прибыль после склада вырастет на ${formatMoney(sku.actionEffect)} — постоянные расходы перераспределятся на оставшиеся товары.`,
        priceNote: `Цена без убытка — ${breakeven} при текущей ${current}: нужно +${lift} к цене. Это альтернатива выводу, если спрос выдержит подъём.`,
        effectLabel: "Эффект для прибыли после склада, если вывести товар",
        effectText: formatMoney(sku.actionEffect, { sign: true }),
        effectSign: 1,
      };
    case "star":
      return {
        icon: TrendingUp,
        tone: "success",
        note: `${sku.statusLabel}: прибыльность ${formatPercent(sku.fullMargin)}. Расширяйте полку и каналы и защищайте прибыль от лишних скидок.`,
        priceNote:
          cushion > 0
            ? `Текущая цена ${current} выше цены без убытка ${breakeven} — запас прочности ${formatPercent(cushion)}.`
            : `Цена без убытка — ${breakeven} при текущей ${current}.`,
        effectLabel: "Потенциал: рост продаж на 10%",
        effectText: `+${formatMoney(sku.actionEffect)} прибыли после переменных расходов`,
        effectSign: 1,
      };
    case "donor":
      return {
        icon: Scale,
        tone: "accent",
        note: `${sku.statusLabel}: прибыльность ${formatPercent(sku.fullMargin)} при доле выручки ${formatPercent(sku.revenueShare)}. Товар даёт объём, но мало зарабатывает — пересмотрите цену и закупку.`,
        priceNote: `Цена без убытка — ${breakeven} при текущей ${current}.`,
        effectLabel: "Эффект повышения цены на 3%",
        effectText: formatMoney(sku.actionEffect, { sign: true }),
        effectSign: 1,
      };
    case "stable":
    default:
      return {
        icon: ShieldCheck,
        tone: "neutral",
        note: `${sku.statusLabel}: прибыльность ${formatPercent(sku.fullMargin)}, прибыль после склада ${formatMoney(sku.fullProfit)}. Сохраняйте прибыльность и следите, чтобы рост закупки или доставки не увёл товар в минус.`,
        priceNote: `Цена без убытка — ${breakeven} при текущей ${current}.`,
        effectLabel: null,
        effectText: null,
        effectSign: 0,
      };
  }
}

const TONE_STYLES: Record<
  ActionAdvice["tone"],
  { icon: string; border: string; effect: string }
> = {
  danger: {
    icon: "bg-danger-bg text-danger",
    border: "border-danger/25",
    effect: "var(--success-ink)",
  },
  accent: {
    icon: "bg-accent-soft text-accent-soft-ink",
    border: "border-accent/25",
    effect: "var(--success-ink)",
  },
  success: {
    icon: "bg-success-bg text-success-ink",
    border: "border-success/25",
    effect: "var(--success-ink)",
  },
  neutral: {
    icon: "bg-surface-2 text-ink",
    border: "border-border",
    effect: "var(--ink)",
  },
};

/** Блок «Что делать»: рекомендация из расчёта + объяснение эффекта вывода или роста. */
export function SkuActionCard({ sku }: { sku: Sku }) {
  const advice = buildAdvice(sku);
  const Icon = advice.icon;
  const tone = TONE_STYLES[advice.tone];

  return (
    <section
      aria-labelledby="sku-action-title"
      className={cn("card flex h-full min-w-0 flex-col p-5 sm:p-6", tone.border)}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="eyebrow">Что делать</p>
        <span
          className={cn(
            "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px]",
            tone.icon,
          )}
          aria-hidden="true"
        >
          <Icon size={19} />
        </span>
      </div>

      <h2
        id="sku-action-title"
        className="mt-3 text-[1.4rem] leading-[1.15] text-ink sm:text-[1.6rem]"
      >
        {sku.actionTitle}
      </h2>
      <p className="mt-3 text-sm leading-relaxed text-muted sm:text-[0.95rem]">
        {sku.actionDetail}
      </p>

      <div className="mt-4 rounded-2xl bg-surface-2 px-4 py-3.5">
        <p className="text-sm font-semibold leading-relaxed text-ink">{advice.note}</p>
        <p className="mt-2 text-xs leading-relaxed text-muted sm:text-sm">{advice.priceNote}</p>
      </div>

      {advice.effectLabel && advice.effectText && (
        <div className="mt-auto pt-5">
          <div className="rounded-2xl bg-surface-2 px-4 py-3.5">
            <p className="text-[0.66rem] font-bold uppercase tracking-[0.12em] text-muted">
              {advice.effectLabel}
            </p>
            <p
              className="mt-1 text-[1.12rem] font-extrabold leading-snug tracking-[-0.01em] num"
              style={{ color: advice.effectSign > 0 ? tone.effect : "var(--ink)" }}
            >
              {advice.effectText}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
