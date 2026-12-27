import { Info, TriangleAlert } from "lucide-react";
import type { Sku } from "@/lib/audit-types";
import { cn } from "@/lib/cn";
import { formatMoney, formatPercent } from "@/lib/format";
import { buildWaterfall, type WaterfallRow } from "@/lib/sku-view";

interface RowTone {
  operator: string;
  bar: string;
  amount: string;
  label: string;
}

function operatorFor(row: WaterfallRow): string {
  if (row.kind === "subtract") return row.amount < 0 ? "+" : "−";
  if (row.kind === "subtotal" || row.kind === "result") return "=";
  return "";
}

function toneFor(row: WaterfallRow): RowTone {
  if (row.kind === "total") {
    return {
      operator: "",
      bar: "linear-gradient(90deg, var(--accent), #60a5fa)",
      amount: "text-ink",
      label: "font-bold text-ink",
    };
  }
  if (row.kind === "subtract") {
    if (row.amount === 0) {
      return {
        operator: "−",
        bar: "transparent",
        amount: "font-semibold text-muted",
        label: "font-medium text-muted",
      };
    }
    return {
      operator: operatorFor(row),
      bar: "var(--status-risk)",
      amount: "font-semibold text-danger",
      label: "font-medium text-ink",
    };
  }
  if (row.kind === "subtotal") {
    const positive = row.amount >= 0;
    return {
      operator: "=",
      bar: positive ? "#60a5fa" : "var(--status-risk)",
      amount: positive ? "font-extrabold text-ink" : "font-extrabold text-danger",
      label: "font-extrabold text-ink",
    };
  }
  const positive = row.amount >= 0;
  return {
    operator: "=",
    bar: positive ? "var(--success-ink)" : "var(--danger)",
    amount: positive
      ? "text-[1.1rem] font-extrabold text-success-ink sm:text-[1.25rem]"
      : "text-[1.1rem] font-extrabold text-danger sm:text-[1.25rem]",
    label: "font-extrabold text-ink",
  };
}

function amountText(row: WaterfallRow): string {
  if (row.kind === "subtract") return formatMoney(Math.abs(row.amount));
  return formatMoney(row.amount);
}

/**
 * Водопад «выручка → прибыль после склада» на HTML-полосах.
 * Ширина полосы — доля выручки; суммы сходятся с прибылью после склада по товару.
 */
export function ProfitWaterfall({ sku }: { sku: Sku }) {
  const waterfall = buildWaterfall(sku);

  return (
    <section aria-labelledby="waterfall-title" className="card mt-6 p-5 sm:mt-8 sm:p-7">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
        <div className="min-w-0 max-w-2xl">
          <p className="eyebrow">Из чего складывается прибыль</p>
          <h2
            id="waterfall-title"
            className="mt-2 text-[1.6rem] leading-[1.08] text-ink sm:text-[2rem]"
          >
            От выручки до прибыли после склада
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-muted">
            Длина полосы — доля выручки. Расходы показаны со знаком «минус», итоговые строки —
            со знаком «равно».
          </p>
        </div>
        <p className="badge badge-neutral shrink-0 self-start sm:self-auto">
          {formatPercent(waterfall.revenue > 0 ? sku.cogs / waterfall.revenue : 0, 0)} выручки —
          закупка
        </p>
      </div>

      <ol className="mt-6 space-y-1.5" aria-label="Шаги от выручки до прибыли после склада">
        {waterfall.rows.map((row) => {
          const tone = toneFor(row);
          const isResult = row.kind === "result";
          const barWidth =
            row.amount !== 0 && waterfall.hasScale
              ? Math.max(row.widthShare * 100, 1.5)
              : 0;
          const shareTitle = waterfall.hasScale
            ? `${formatPercent(Math.abs(row.amount) / waterfall.revenue)} выручки`
            : undefined;

          return (
            <li
              key={row.key}
              className={cn(
                "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 rounded-2xl sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_minmax(7.75rem,auto)]",
                isResult && "mt-3 border border-border bg-surface-2/70 px-3 py-2.5 sm:px-4",
              )}
            >
              <span className="order-1 flex min-w-0 items-center gap-2 text-sm sm:text-[0.95rem]">
                <span
                  className={cn(
                    "inline-flex w-4 shrink-0 justify-center font-extrabold",
                    row.kind === "subtract" && row.amount !== 0 ? "text-danger" : "text-muted",
                  )}
                  aria-hidden="true"
                >
                  {operatorFor(row)}
                </span>
                <span className={cn("min-w-0", tone.label)}>
                  {row.label}
                  {row.key === "revenue" && (
                    <span className="sr-only"> (без НДС, после скидок и возвратов)</span>
                  )}
                </span>
                {isResult && (
                  <span className="hidden shrink-0 text-[0.66rem] font-bold uppercase tracking-[0.1em] text-muted lg:inline">
                    итог
                  </span>
                )}
              </span>

              <span
                className={cn(
                  "order-2 whitespace-nowrap text-right text-sm num sm:order-3 sm:text-[0.95rem]",
                  tone.amount,
                )}
                title={shareTitle}
              >
                {amountText(row)}
              </span>

              <span
                className="order-3 col-span-2 block h-2.5 overflow-hidden rounded-full bg-surface-2 sm:order-2 sm:col-span-1"
                aria-hidden="true"
              >
                <span
                  className="block h-full rounded-full"
                  style={{
                    width: `${barWidth}%`,
                    background: tone.bar,
                    opacity: row.kind === "subtotal" ? 0.85 : 1,
                  }}
                />
              </span>
            </li>
          );
        })}
      </ol>

      {!waterfall.hasScale && (
        <p className="mt-4 text-xs leading-relaxed text-muted">
          Выручка равна нулю, поэтому полосы не масштабируются — показаны только суммы.
        </p>
      )}

      <div
        className={cn(
          "mt-5 flex items-start gap-2.5 rounded-2xl px-4 py-3 text-xs font-semibold leading-relaxed sm:text-sm",
          waterfall.reconciles
            ? "bg-accent-soft/70 text-accent-soft-ink"
            : "bg-danger-bg text-danger",
        )}
      >
        {waterfall.reconciles ? (
          <Info size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
        ) : (
          <TriangleAlert size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
        )}
        <p>
          Выручка − закупка − доставка, сборка и другие переменные расходы − склад и зарплаты.{" "}
          {waterfall.reconciles
            ? "Все шаги сходятся с прибылью после склада."
            : "Шаги не сходятся с прибылью после склада — проверьте исходные данные."}
        </p>
      </div>
    </section>
  );
}
