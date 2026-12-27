"use client";

import { useId, useMemo, useState } from "react";
import {
  Boxes,
  Info,
  Minus,
  PackageX,
  RotateCcw,
  Search,
  SearchX,
  SlidersHorizontal,
  Tag,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
  Truck,
  X,
} from "lucide-react";
import type { Sku, SkuStatus } from "@/lib/audit-types";
import { cn } from "@/lib/cn";
import { formatMoney, formatPercent, pluralRu } from "@/lib/format";
import { computeScenario } from "@/lib/scenario";
import { StatusBadge } from "@/components/ui/StatusBadge";

type LeverKey = "price" | "cogs" | "delivery";
type Scope = "zone" | "all";

interface Lever {
  key: LeverKey;
  label: string;
  hint: string;
  min: number;
  max: number;
}

const LEVERS: readonly Lever[] = [
  { key: "price", label: "Цена", hint: "отпускной цене оставшихся товаров", min: -20, max: 30 },
  { key: "cogs", label: "Закупка", hint: "закупке оставшихся товаров", min: -20, max: 30 },
  { key: "delivery", label: "Доставка", hint: "стоимости доставки оставшихся товаров", min: -30, max: 30 },
];

const INITIAL_LEVERS: Record<LeverKey, number> = { price: 0, cogs: 0, delivery: 0 };

const ZONE_ORDER: Record<SkuStatus, number> = {
  ballast: 0,
  risk: 1,
  donor: 2,
  stable: 3,
  star: 4,
};

function isZone(sku: Sku): boolean {
  return sku.status === "risk" || sku.status === "ballast";
}

function exclusionSort(a: Sku, b: Sku): number {
  return (
    ZONE_ORDER[a.status] - ZONE_ORDER[b.status] ||
    a.contributionProfit - b.contributionProfit ||
    a.fullProfit - b.fullProfit ||
    a.sku.localeCompare(b.sku, "ru")
  );
}

function signedPct(value: number): string {
  return formatPercent(value / 100, 0, { sign: true });
}

function effectColor(value: number): string {
  if (value > 0) return "var(--success-ink)";
  if (value < 0) return "var(--danger)";
  return "var(--muted)";
}

/** Сценарии «что если»: цена, закупка, доставка и исключение товаров с честным разложением эффекта. */
export function ScenarioWorkbench({ skus }: { skus: Sku[] }) {
  const [levers, setLevers] = useState<Record<LeverKey, number>>(INITIAL_LEVERS);
  const [excluded, setExcluded] = useState<string[]>([]);
  const [scope, setScope] = useState<Scope>("zone");
  const [query, setQuery] = useState("");
  const baseId = useId();
  const searchId = `${baseId}-search`;

  const skuByCode = useMemo(() => new Map(skus.map((item) => [item.sku, item])), [skus]);

  const zoneSkus = useMemo(() => skus.filter(isZone).sort(exclusionSort), [skus]);
  const allSorted = useMemo(() => [...skus].sort(exclusionSort), [skus]);

  const visibleSkus = useMemo(() => {
    const base = scope === "zone" ? zoneSkus : allSorted;
    const needle = query.trim().toLocaleLowerCase("ru");
    if (!needle) return base;
    return base.filter(
      (item) =>
        item.name.toLocaleLowerCase("ru").includes(needle) ||
        item.sku.toLocaleLowerCase("ru").includes(needle),
    );
  }, [scope, zoneSkus, allSorted, query]);

  const result = useMemo(
    () =>
      computeScenario(skus, {
        pricePct: levers.price / 100,
        cogsPct: levers.cogs / 100,
        deliveryPct: levers.delivery / 100,
        excluded,
      }),
    [skus, levers, excluded],
  );

  const selectedSkus = useMemo(
    () =>
      excluded
        .map((code) => skuByCode.get(code))
        .filter((item): item is Sku => item !== undefined)
        .sort(exclusionSort),
    [excluded, skuByCode],
  );

  const excludedPositive = useMemo(
    () =>
      selectedSkus.reduce(
        (sum, item) => sum + (item.contributionProfit > 0 ? item.contributionProfit : 0),
        0,
      ),
    [selectedSkus],
  );

  const excludedPositiveCount = selectedSkus.filter((item) => item.contributionProfit > 0).length;
  const isDirty =
    levers.price !== 0 ||
    levers.cogs !== 0 ||
    levers.delivery !== 0 ||
    excluded.length > 0 ||
    query.trim() !== "" ||
    scope !== "zone";

  const deltaTone = result.delta > 0 ? "success" : result.delta < 0 ? "danger" : "neutral";
  const deltaColor =
    deltaTone === "success"
      ? "var(--success-ink)"
      : deltaTone === "danger"
        ? "var(--danger)"
        : "var(--muted)";
  const deltaBadge =
    deltaTone === "success"
      ? "badge badge-success"
      : deltaTone === "danger"
        ? "badge badge-danger"
        : "badge badge-neutral";
  const DeltaIcon = result.delta > 0 ? TrendingUp : result.delta < 0 ? TrendingDown : Minus;

  const breakdown = [
    {
      key: "price",
      label: "Цена",
      icon: Tag,
      detail:
        levers.price === 0
          ? "не меняется"
          : `${signedPct(levers.price)} к ${LEVERS[0].hint}`,
      amount: result.priceEffect,
    },
    {
      key: "cogs",
      label: "Закупка",
      icon: Boxes,
      detail:
        levers.cogs === 0 ? "не меняется" : `${signedPct(levers.cogs)} к ${LEVERS[1].hint}`,
      amount: result.cogsEffect,
    },
    {
      key: "delivery",
      label: "Доставка",
      icon: Truck,
      detail:
        levers.delivery === 0
          ? "не меняется"
          : `${signedPct(levers.delivery)} к ${LEVERS[2].hint}`,
      amount: result.deliveryEffect,
    },
    {
      key: "exclude",
      label: "Исключение товаров",
      icon: PackageX,
      detail:
        result.excludedCount === 0
          ? "никто не исключён"
          : `исключено ${result.excludedCount} ${pluralRu(result.excludedCount, "товар", "товара", "товаров")} · прибыль до склада ${formatMoney(result.excludedContribution, { sign: true })}`,
      amount: result.excludeEffect,
    },
  ];

  function toggleSku(code: string) {
    setExcluded((prev) =>
      prev.includes(code) ? prev.filter((item) => item !== code) : [...prev, code],
    );
  }

  function resetScenario() {
    setLevers(INITIAL_LEVERS);
    setExcluded([]);
    setScope("zone");
    setQuery("");
  }

  return (
    <div className="mt-6 grid gap-5 lg:grid-cols-12 lg:items-start">
      {/* Контролы */}
      <section
        aria-labelledby="scenario-controls-title"
        className="card min-w-0 p-5 sm:p-6 lg:col-span-5"
      >
        <div className="flex items-center gap-3">
          <span
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-accent-soft text-accent-soft-ink"
            aria-hidden="true"
          >
            <SlidersHorizontal size={19} />
          </span>
          <div className="min-w-0">
            <h2
              id="scenario-controls-title"
              className="text-[1.35rem] leading-tight text-ink sm:text-[1.5rem]"
            >
              Что будет, если
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Цена, закупка, доставка и исключение товаров
            </p>
          </div>
        </div>

        <div className="mt-5 space-y-4">
          {LEVERS.map((lever) => {
            const inputId = `${baseId}-${lever.key}`;
            const value = levers[lever.key];
            return (
              <div key={lever.key}>
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor={inputId} className="text-sm font-bold text-ink">
                    {lever.label}
                  </label>
                  <output
                    htmlFor={inputId}
                    className={cn(
                      "min-w-[4.5rem] rounded-full px-2.5 py-1 text-center text-xs font-extrabold num",
                      value === 0
                        ? "bg-surface-2 text-muted"
                        : "bg-accent-soft text-accent-soft-ink",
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
                    setLevers((prev) => ({ ...prev, [lever.key]: Number(event.target.value) }))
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

        <div className="mt-6 border-t border-border pt-5">
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold text-ink">Какие товары исключить</h3>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Отметьте товары, которые убираем из ассортимента. Постоянные расходы останутся и
              перераспределятся на оставшиеся.
            </p>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <div className="segmented" role="group" aria-label="Какие товары показать в списке">
              <button
                type="button"
                aria-pressed={scope === "zone"}
                data-active={scope === "zone"}
                onClick={() => setScope("zone")}
                className="segmented-item"
              >
                Зона риска <span className="num">{zoneSkus.length}</span>
              </button>
              <button
                type="button"
                aria-pressed={scope === "all"}
                data-active={scope === "all"}
                onClick={() => setScope("all")}
                className="segmented-item"
              >
                Все товары <span className="num">{skus.length}</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => setExcluded([])}
              disabled={excluded.length === 0}
              className="btn btn-outline btn-sm ml-auto shrink-0"
            >
              Снять выбор
            </button>
          </div>

          {excluded.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="chip chip-accent">
                Исключено: <span className="num">{excluded.length}</span>
              </span>
            </div>
          )}

          {selectedSkus.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2" aria-label="Исключённые товары">
              {selectedSkus.map((item) => (
                <li key={item.sku}>
                  <button
                    type="button"
                    onClick={() => toggleSku(item.sku)}
                    aria-label={`Вернуть ${item.sku} ${item.name} в ассортимент`}
                    title={`Вернуть ${item.name}`}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-accent/30 bg-accent-soft px-3 py-1.5 text-xs font-bold text-accent-soft-ink transition-colors hover:border-accent"
                  >
                    {item.sku}
                    <X size={13} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="relative mt-3">
            <label htmlFor={searchId} className="sr-only">
              Поиск товара для исключения
            </label>
            <Search
              size={16}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              id={searchId}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Поиск по названию или артикулу"
              className="h-11 w-full rounded-[14px] border border-border bg-surface pl-10 pr-3 text-sm font-medium text-ink outline-none transition-colors placeholder:text-muted/80 focus:border-accent"
            />
          </div>

          <fieldset className="mt-3">
            <legend className="sr-only">
              {scope === "zone" ? "Товары зоны риска для исключения" : "Все товары для исключения"}
            </legend>
            <div className="max-h-[380px] space-y-2 overflow-y-auto overscroll-contain rounded-2xl border border-border bg-surface-2/40 p-2">
              {visibleSkus.length === 0 ? (
                <div className="flex flex-col items-center px-4 py-8 text-center">
                  <SearchX size={22} className="text-muted" aria-hidden="true" />
                  <p className="mt-2 text-sm font-bold text-ink">Ничего не нашлось</p>
                  <p className="mt-1 text-xs text-muted">
                    Измените запрос или переключитесь на «Все товары».
                  </p>
                </div>
              ) : (
                visibleSkus.map((item) => {
                  const checked = excluded.includes(item.sku);
                  return (
                    <label
                      key={item.sku}
                      className={cn(
                        "flex cursor-pointer items-start gap-3 rounded-2xl border p-3 transition-colors",
                        checked
                          ? "border-accent bg-accent-soft/50"
                          : "border-border bg-surface hover:border-accent/40 hover:bg-accent-soft/20",
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSku(item.sku)}
                        className="mt-0.5 h-[18px] w-[18px] shrink-0 cursor-pointer accent-[var(--accent)]"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="text-[0.68rem] font-extrabold uppercase tracking-[0.08em] text-accent">
                            {item.sku}
                          </span>
                          <StatusBadge status={item.status} label={item.statusLabel} />
                        </span>
                        <span className="mt-1 block break-words text-sm font-semibold leading-snug text-ink">
                          {item.name}
                        </span>
                        <span className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                          <span>
                            Прибыль до склада:{" "}
                            <span
                              className="whitespace-nowrap font-bold num"
                              style={{
                                color:
                                  item.contributionProfit < 0 ? "var(--danger)" : "var(--ink)",
                              }}
                            >
                              {formatMoney(item.contributionProfit, { sign: true })}
                            </span>
                          </span>
                          <span>
                            После склада:{" "}
                            <span
                              className="whitespace-nowrap font-bold num"
                              style={{ color: item.fullProfit < 0 ? "var(--danger)" : "var(--ink)" }}
                            >
                              {formatMoney(item.fullProfit, { sign: true })}
                            </span>
                          </span>
                        </span>
                      </span>
                    </label>
                  );
                })
              )}
            </div>
          </fieldset>
        </div>
      </section>

      {/* Результат */}
      <div className="min-w-0 space-y-4 sm:space-y-5 lg:col-span-7">
        <section className="card overflow-hidden" aria-labelledby="scenario-result-title">
          <div className="relative overflow-hidden p-5 sm:p-7" style={{ background: "var(--hero-bg)" }}>
            <div
              className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full opacity-30 blur-3xl"
              style={{ background: "var(--accent-gradient)" }}
              aria-hidden="true"
            />
            <div className="relative z-10 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="eyebrow">Результат сценария</p>
                <h2
                  id="scenario-result-title"
                  className="mt-2 text-[1.35rem] leading-tight text-ink sm:text-[1.6rem]"
                >
                  Прибыль после склада и зарплат
                </h2>
              </div>
              <button
                type="button"
                onClick={resetScenario}
                disabled={!isDirty}
                aria-label="Сбросить сценарий"
                className="btn btn-outline btn-sm shrink-0"
              >
                <RotateCcw size={15} aria-hidden="true" />
                <span className="max-[400px]:hidden">Сбросить сценарий</span>
                <span className="hidden max-[400px]:inline">Сброс</span>
              </button>
            </div>

            <div
              className="relative z-10 mt-4 flex flex-wrap items-end gap-x-4 gap-y-3"
              aria-live="polite"
              aria-atomic="true"
            >
              <p
                className="whitespace-nowrap text-[2.1rem] font-extrabold leading-none tracking-[-0.035em] num sm:text-[2.75rem]"
                style={{ color: result.scenarioProfit < 0 ? "var(--danger)" : "var(--ink)" }}
              >
                {formatMoney(result.scenarioProfit)}
              </p>
              <span className={deltaBadge}>
                <DeltaIcon size={15} aria-hidden="true" />
                {formatMoney(result.delta, { sign: true })}
                {result.baseProfit !== 0 && (
                  <> · {formatPercent(result.delta / Math.abs(result.baseProfit), 1, { sign: true })}</>
                )}
              </span>
            </div>
            <p className="relative z-10 mt-2.5 text-sm text-muted">
              Было:{" "}
              <span className="font-bold text-ink num">{formatMoney(result.baseProfit)}</span> · база —
              активный расчёт
            </p>
          </div>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-5 border-t border-border p-5 sm:p-6">
            <div className="min-w-0">
              <dt className="text-[0.66rem] font-bold uppercase tracking-[0.1em] text-muted">
                Прибыль после переменных расходов
              </dt>
              <dd className="mt-1.5 whitespace-nowrap text-[1.2rem] font-extrabold leading-none tracking-[-0.02em] text-ink num sm:text-[1.45rem]">
                {formatMoney(result.scenarioContribution)}
              </dd>
              <dd className="mt-2 text-xs leading-relaxed text-muted">
                было <span className="num">{formatMoney(result.baseContribution)}</span> ·{" "}
                <span className="font-bold num" style={{ color: effectColor(result.contributionDelta) }}>
                  {formatMoney(result.contributionDelta, { sign: true })}
                </span>
              </dd>
            </div>

            <div className="min-w-0">
              <dt className="text-[0.66rem] font-bold uppercase tracking-[0.1em] text-muted">
                Прибыльность
              </dt>
              <dd
                className="mt-1.5 whitespace-nowrap text-[1.2rem] font-extrabold leading-none tracking-[-0.02em] num sm:text-[1.45rem]"
                style={{ color: result.scenarioMargin < 0 ? "var(--danger)" : "var(--ink)" }}
              >
                {formatPercent(result.scenarioMargin)}
              </dd>
              <dd className="mt-2 text-xs leading-relaxed text-muted">
                было <span className="num">{formatPercent(result.baseMargin)}</span>
                {result.scenarioRevenue !== result.baseRevenue && (
                  <>
                    {" "}
                    · выручка <span className="num">{formatMoney(result.scenarioRevenue)}</span>
                  </>
                )}
              </dd>
            </div>

            <div className="min-w-0">
              <dt className="text-[0.66rem] font-bold uppercase tracking-[0.1em] text-muted">
                Товаров с убытком после склада
              </dt>
              <dd
                className="mt-1.5 whitespace-nowrap text-[1.2rem] font-extrabold leading-none tracking-[-0.02em] num sm:text-[1.45rem]"
                style={{ color: result.negativeAfter > 0 ? "var(--danger)" : "var(--success-ink)" }}
              >
                {result.negativeBefore} → {result.negativeAfter}
              </dd>
              <dd className="mt-2 text-xs leading-relaxed text-muted">
                из <span className="num">{result.remainingCount}</span> оставшихся товаров
              </dd>
            </div>

            <div className="min-w-0">
              <dt className="text-[0.66rem] font-bold uppercase tracking-[0.1em] text-muted">
                Осталось товаров
              </dt>
              <dd className="mt-1.5 whitespace-nowrap text-[1.2rem] font-extrabold leading-none tracking-[-0.02em] text-ink num sm:text-[1.45rem]">
                {result.remainingCount}
              </dd>
              <dd className="mt-2 text-xs leading-relaxed text-muted">
                из <span className="num">{skus.length}</span> · исключено{" "}
                <span className="num">{result.excludedCount}</span>
              </dd>
            </div>
          </dl>
        </section>

        {excludedPositive > 0 && (
          <div
            role="status"
            className="flex items-start gap-3 rounded-[24px] border border-warning/40 bg-warning-bg p-4 text-sm leading-relaxed text-warning-ink sm:p-5"
          >
            <TriangleAlert size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
            <p>
              <span className="font-extrabold">
                Вы исключаете {excludedPositiveCount}{" "}
                {pluralRu(
                  excludedPositiveCount,
                  "товар, который приносит",
                  "товара, которые приносят",
                  "товаров, которые приносят",
                )}{" "}
                {formatMoney(excludedPositive)} прибыли до склада.
              </span>{" "}
              Это уменьшит прибыль после склада: постоянные расходы лягут на оставшиеся товары.
              Убыточных товаров может стать меньше, но денег — тоже.
            </p>
          </div>
        )}

        <section className="card p-5 sm:p-6" aria-labelledby="scenario-breakdown-title">
          <h2 id="scenario-breakdown-title" className="text-[1.1rem] font-extrabold text-ink">
            Из чего сложилась разница
          </h2>
          <ul className="mt-2 divide-y divide-border">
            {breakdown.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.key} className="flex items-center justify-between gap-3 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-soft-ink"
                      aria-hidden="true"
                    >
                      <Icon size={15} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-ink">{item.label}</p>
                      <p className="mt-0.5 break-words text-xs leading-snug text-muted">
                        {item.detail}
                      </p>
                    </div>
                  </div>
                  <span
                    className="shrink-0 whitespace-nowrap text-sm font-extrabold num"
                    style={{ color: effectColor(item.amount) }}
                  >
                    {formatMoney(item.amount, { sign: true })}
                  </span>
                </li>
              );
            })}
          </ul>
          <div className="mt-1 flex items-center justify-between gap-3 border-t border-border pt-3.5">
            <span className="text-sm font-extrabold text-ink">Итого изменение прибыли после склада</span>
            <span
              className="shrink-0 whitespace-nowrap text-base font-extrabold num"
              style={{ color: deltaColor }}
            >
              {formatMoney(result.delta, { sign: true })}
            </span>
          </div>
        </section>

        <div className="card flex items-start gap-3 p-5">
          <span
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-warning-bg text-warning-ink"
            aria-hidden="true"
          >
            <Info size={18} />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold text-ink">Что важно помнить</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">
              Сценарий не прогнозирует спрос: цена и объёмы считаются независимыми. Исключение
              товаров не убирает постоянные расходы — они перераспределяются на оставшиеся. Смотрите
              на прибыль до склада, а не только на прибыль после склада.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
