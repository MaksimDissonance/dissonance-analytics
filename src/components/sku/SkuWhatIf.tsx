"use client";

import { useId, useMemo, useState } from "react";
import { Info, Minus, RotateCcw, TrendingDown, TrendingUp } from "lucide-react";
import type { Sku } from "@/lib/audit-types";
import { cn } from "@/lib/cn";
import { formatMoney, formatPercent } from "@/lib/format";
import { computeScenario } from "@/lib/scenario";

type LeverKey = "price" | "cogs" | "delivery";

interface Lever {
  key: LeverKey;
  label: string;
  min: number;
  max: number;
}

const LEVERS: readonly Lever[] = [
  { key: "price", label: "Цена", min: -10, max: 30 },
  { key: "cogs", label: "Закупка", min: -20, max: 30 },
  { key: "delivery", label: "Доставка", min: -30, max: 30 },
];

const INITIAL: Record<LeverKey, number> = { price: 0, cogs: 0, delivery: 0 };

function signedPct(value: number): string {
  return formatPercent(value / 100, 0, { sign: true });
}

function leverBadgeTone(key: LeverKey, value: number): string {
  if (value === 0) return "bg-surface-2 text-muted";
  const good = key === "price" ? value > 0 : value < 0;
  return good ? "bg-success-bg text-success-ink" : "bg-danger-bg text-danger";
}

/** Мини-сценарий «что если» для одного SKU: цена, закупка и доставка. */
export function SkuWhatIf({ sku }: { sku: Sku }) {
  const [values, setValues] = useState<Record<LeverKey, number>>(INITIAL);
  const baseId = useId();

  const result = useMemo(
    () =>
      computeScenario([sku], {
        pricePct: values.price / 100,
        cogsPct: values.cogs / 100,
        deliveryPct: values.delivery / 100,
        excluded: [],
      }),
    [sku, values],
  );

  const isDirty = values.price !== 0 || values.cogs !== 0 || values.delivery !== 0;
  const deltaTone = result.delta > 0 ? "success" : result.delta < 0 ? "danger" : "neutral";
  const DeltaIcon = result.delta > 0 ? TrendingUp : result.delta < 0 ? TrendingDown : Minus;
  const deltaBadge =
    deltaTone === "success"
      ? "badge badge-success"
      : deltaTone === "danger"
        ? "badge badge-danger"
        : "badge badge-neutral";
  return (
    <section aria-labelledby="whatif-title" className="card flex h-full min-w-0 flex-col p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow">Что если</p>
          <h2
            id="whatif-title"
            className="mt-2 text-[1.4rem] leading-[1.15] text-ink sm:text-[1.6rem]"
          >
            Проверьте цену, закупку и доставку
          </h2>
        </div>
        <button
          type="button"
          onClick={() => setValues(INITIAL)}
          disabled={!isDirty}
          className="btn btn-ghost btn-sm shrink-0"
        >
          <RotateCcw size={15} aria-hidden="true" />
          Сбросить
        </button>
      </div>

      <p className="mt-2 text-sm leading-relaxed text-muted">
        Двигайте ползунки — прибыль после склада и прибыльность пересчитаются сразу.
      </p>

      <div className="mt-5 space-y-4">
        {LEVERS.map((lever) => {
          const inputId = `${baseId}-${lever.key}`;
          const value = values[lever.key];
          return (
            <div key={lever.key}>
              <div className="flex items-center justify-between gap-3">
                <label htmlFor={inputId} className="text-sm font-bold text-ink">
                  {lever.label}
                </label>
                <output
                  htmlFor={inputId}
                  className={cn(
                    "min-w-[4.4rem] rounded-full px-2.5 py-1 text-center text-xs font-extrabold num",
                    leverBadgeTone(lever.key, value),
                  )}
                >
                  {signedPct(value)}
                </output>
              </div>
              <input
                id={inputId}
                type="range"
                min={lever.min}
                max={lever.max}
                step={1}
                value={value}
                onChange={(event) =>
                  setValues((prev) => ({ ...prev, [lever.key]: Number(event.target.value) }))
                }
                aria-valuetext={signedPct(value)}
                className="mt-2 h-6 w-full cursor-pointer accent-[var(--accent)]"
              />
              <div
                className="flex justify-between text-[0.68rem] font-semibold text-muted num"
                aria-hidden="true"
              >
                <span>{signedPct(lever.min)}</span>
                <span>0%</span>
                <span>{signedPct(lever.max)}</span>
              </div>
            </div>
          );
        })}
      </div>

      <div
        className="mt-5 rounded-[20px] border border-border bg-surface-2/60 p-4 sm:p-5"
        aria-live="polite"
        aria-atomic="true"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[0.66rem] font-bold uppercase tracking-[0.12em] text-muted">
              Новая прибыль после склада
            </p>
            <p
              className="mt-1.5 whitespace-nowrap text-[1.7rem] font-extrabold leading-none tracking-[-0.03em] num sm:text-[2rem]"
              style={{ color: result.scenarioProfit < 0 ? "var(--danger)" : "var(--ink)" }}
            >
              {formatMoney(result.scenarioProfit)}
            </p>
          </div>
          <span className={deltaBadge}>
            <DeltaIcon size={14} aria-hidden="true" />
            <span className="sr-only">Изменение прибыли после склада: </span>Δ {formatMoney(result.delta, { sign: true })}
          </span>
        </div>
        <p className="mt-2 text-xs font-semibold text-muted">
          Было: <span className="text-ink num">{formatMoney(result.baseProfit)}</span>
        </p>

        <dl className="mt-4 grid gap-3.5 border-t border-border pt-4 sm:grid-cols-3 sm:gap-3">
          <div className="flex items-baseline justify-between gap-2 sm:block">
            <dt className="text-xs font-semibold text-muted">Прибыльность</dt>
            <dd className="font-extrabold text-ink num sm:mt-1">
              {formatPercent(result.scenarioMargin)}{" "}
              <span className="text-xs font-semibold text-muted">
                было {formatPercent(result.baseMargin)}
              </span>
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-2 sm:block">
            <dt className="text-xs font-semibold text-muted">Прибыль после переменных расходов</dt>
            <dd className="font-extrabold text-ink num sm:mt-1">
              {formatMoney(result.scenarioContribution)}{" "}
              <span className="text-xs font-semibold text-muted">
                было {formatMoney(result.baseContribution)}
              </span>
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-2 sm:block">
            <dt className="text-xs font-semibold text-muted">Выручка</dt>
            <dd className="font-extrabold text-ink num sm:mt-1">
              {formatMoney(result.scenarioRevenue)}{" "}
              <span className="text-xs font-semibold text-muted">
                было {formatMoney(result.baseRevenue)}
              </span>
            </dd>
          </div>
        </dl>
      </div>

      <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-muted">
        <Info size={15} className="mt-px shrink-0 text-accent" aria-hidden="true" />
        Спрос не меняется; комиссии и постоянные расходы — как в базе.
      </p>
    </section>
  );
}
