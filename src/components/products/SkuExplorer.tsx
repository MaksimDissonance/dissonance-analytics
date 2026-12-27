"use client";

import { useId, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, RotateCcw, Search, SearchX, X } from "lucide-react";
import type { AuditSummary, Sku, SkuStatus } from "@/lib/audit-types";
import { cn } from "@/lib/cn";
import { formatCompactMoney, formatMoney, formatPercent, pluralRu } from "@/lib/format";
import { skuHref } from "@/lib/nav";
import { StatusBadge } from "@/components/ui/StatusBadge";

type StatusFilter = "all" | "zone" | "star" | "donor" | "stable";
type SortKey = "fullAsc" | "fullDesc" | "revenueDesc" | "marginAsc";

const DEFAULT_SORT: SortKey = "fullAsc";

const STATUS_FILTERS: ReadonlyArray<{ key: StatusFilter; label: string; color: string }> = [
  { key: "all", label: "Все товары", color: "var(--accent)" },
  { key: "zone", label: "Зона риска", color: "var(--status-risk)" },
  { key: "star", label: "Лидеры", color: "var(--status-star)" },
  { key: "donor", label: "Мало прибыли", color: "var(--status-donor)" },
  { key: "stable", label: "Стабильные", color: "var(--status-stable)" },
];

const SORT_OPTIONS: ReadonlyArray<{ value: SortKey; label: string }> = [
  { value: "fullAsc", label: "Прибыль после склада ↑ — сначала убыточные" },
  { value: "fullDesc", label: "Прибыль после склада ↓ — сначала прибыльные" },
  { value: "revenueDesc", label: "Выручка ↓" },
  { value: "marginAsc", label: "Прибыльность ↑ — сначала низкая" },
];

function countForFilter(filter: StatusFilter, summary: AuditSummary): number {
  switch (filter) {
    case "all":
      return summary.skuCount;
    case "zone":
      return summary.counts.risk + summary.counts.ballast;
    case "star":
      return summary.counts.stars;
    case "donor":
      return summary.counts.donors;
    case "stable":
      return summary.counts.stable;
  }
}

function matchesStatus(status: SkuStatus, filter: StatusFilter): boolean {
  if (filter === "all") return true;
  if (filter === "zone") return status === "risk" || status === "ballast";
  return status === filter;
}

function marginColor(margin: number): string {
  if (margin < 0) return "var(--danger)";
  if (margin >= 0.15) return "var(--success-ink)";
  return "var(--ink)";
}

/** Каталог товаров: фильтры по статусу, поиск, категория и канал, сортировка, таблица на desktop и карточки на мобильном. */
export function SkuExplorer({ skus, summary }: { skus: Sku[]; summary: AuditSummary }) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [channel, setChannel] = useState("all");
  const [sort, setSort] = useState<SortKey>(DEFAULT_SORT);
  const baseId = useId();

  const searchId = `${baseId}-search`;
  const categoryId = `${baseId}-category`;
  const channelId = `${baseId}-channel`;
  const sortId = `${baseId}-sort`;

  const categories = useMemo(
    () => Array.from(new Set(skus.map((item) => item.category))).sort((a, b) => a.localeCompare(b, "ru")),
    [skus],
  );
  const channels = useMemo(
    () => Array.from(new Set(skus.map((item) => item.channel))).sort((a, b) => a.localeCompare(b, "ru")),
    [skus],
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("ru");
    const list = skus.filter((item) => {
      if (!matchesStatus(item.status, statusFilter)) return false;
      if (category !== "all" && item.category !== category) return false;
      if (channel !== "all" && item.channel !== channel) return false;
      if (!needle) return true;
      return (
        item.name.toLocaleLowerCase("ru").includes(needle) ||
        item.sku.toLocaleLowerCase("ru").includes(needle)
      );
    });

    const byCode = (a: Sku, b: Sku) => a.sku.localeCompare(b.sku, "ru");
    switch (sort) {
      case "fullAsc":
        list.sort((a, b) => a.fullProfit - b.fullProfit || byCode(a, b));
        break;
      case "fullDesc":
        list.sort((a, b) => b.fullProfit - a.fullProfit || byCode(a, b));
        break;
      case "revenueDesc":
        list.sort((a, b) => b.revenue - a.revenue || byCode(a, b));
        break;
      case "marginAsc":
        list.sort((a, b) => a.fullMargin - b.fullMargin || a.fullProfit - b.fullProfit || byCode(a, b));
        break;
    }
    return list;
  }, [skus, statusFilter, category, channel, query, sort]);

  const isDirty =
    statusFilter !== "all" || query.trim() !== "" || category !== "all" || channel !== "all" || sort !== DEFAULT_SORT;

  function resetFilters() {
    setStatusFilter("all");
    setQuery("");
    setCategory("all");
    setChannel("all");
    setSort(DEFAULT_SORT);
  }

  const resetButton = (
    <button type="button" onClick={resetFilters} className="btn btn-ghost btn-sm">
      <RotateCcw size={15} aria-hidden="true" />
      Сбросить фильтры
    </button>
  );

  return (
    <section aria-labelledby="sku-list-title" className="mt-6 sm:mt-8">
      <h2 id="sku-list-title" className="sr-only">
        Список товаров
      </h2>

      <div role="group" aria-label="Фильтр по статусу" className="flex flex-wrap gap-2">
        {STATUS_FILTERS.map((filter) => {
          const active = statusFilter === filter.key;
          return (
            <button
              key={filter.key}
              type="button"
              aria-pressed={active}
              onClick={() => setStatusFilter(filter.key)}
              className={cn(
                "inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 py-2 text-sm font-bold transition-colors",
                active
                  ? "border-accent bg-accent text-accent-ink shadow-[0_8px_22px_rgba(37,99,235,0.24)]"
                  : "border-border bg-surface text-ink hover:border-accent/50 hover:bg-accent-soft/40",
              )}
            >
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ background: active ? "#ffffff" : filter.color }}
                aria-hidden="true"
              />
              {filter.label}
              <span
                className={cn(
                  "num rounded-full px-2 py-0.5 text-xs font-extrabold",
                  active ? "bg-white/20 text-white" : "bg-surface-2 text-muted",
                )}
              >
                {countForFilter(filter.key, summary)}
              </span>
            </button>
          );
        })}
      </div>

      <div className="card mt-4 p-4 sm:p-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.3fr)] lg:items-end">
          <div className="min-w-0 sm:col-span-2 lg:col-span-1">
            <label
              htmlFor={searchId}
              className="block text-[0.68rem] font-bold uppercase tracking-[0.1em] text-muted"
            >
              Поиск
            </label>
            <div className="relative mt-1.5">
              <Search
                size={17}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                id={searchId}
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Название или артикул"
                className="h-11 w-full rounded-[14px] border border-border bg-surface pl-10 pr-10 text-sm font-medium text-ink outline-none transition-colors placeholder:text-muted/80 focus:border-accent"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Очистить поиск"
                  className="absolute right-1.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-2 hover:text-ink"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <div className="min-w-0">
            <label
              htmlFor={categoryId}
              className="block text-[0.68rem] font-bold uppercase tracking-[0.1em] text-muted"
            >
              Категория
            </label>
            <select
              id={categoryId}
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              className="mt-1.5 h-11 w-full rounded-[14px] border border-border bg-surface px-3 text-sm font-semibold text-ink outline-none transition-colors focus:border-accent"
            >
              <option value="all">Все категории</option>
              {categories.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label
              htmlFor={channelId}
              className="block text-[0.68rem] font-bold uppercase tracking-[0.1em] text-muted"
            >
              Канал
            </label>
            <select
              id={channelId}
              value={channel}
              onChange={(event) => setChannel(event.target.value)}
              className="mt-1.5 h-11 w-full rounded-[14px] border border-border bg-surface px-3 text-sm font-semibold text-ink outline-none transition-colors focus:border-accent"
            >
              <option value="all">Все каналы</option>
              {channels.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0 sm:col-span-2 lg:col-span-1">
            <label
              htmlFor={sortId}
              className="block text-[0.68rem] font-bold uppercase tracking-[0.1em] text-muted"
            >
              Сортировка
            </label>
            <select
              id={sortId}
              value={sort}
              onChange={(event) => setSort(event.target.value as SortKey)}
              className="mt-1.5 h-11 w-full rounded-[14px] border border-border bg-surface px-3 text-sm font-semibold text-ink outline-none transition-colors focus:border-accent"
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted" aria-live="polite">
            Показано <span className="font-extrabold text-ink num">{filtered.length}</span> из{" "}
            <span className="font-extrabold text-ink num">{skus.length}</span>
          </p>
          {isDirty && resetButton}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="card mt-4 flex flex-col items-center px-5 py-12 text-center sm:py-16">
          <span
            className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-accent-soft text-accent-soft-ink"
            aria-hidden="true"
          >
            <SearchX size={24} />
          </span>
          <h3 className="mt-4 text-2xl text-ink">
            {skus.length === 0 ? "В расчёте нет товаров" : "Ничего не нашлось"}
          </h3>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
            {skus.length === 0
              ? "Загрузите выгрузку с товарами, чтобы увидеть каталог."
              : `Попробуйте изменить запрос или сбросить фильтры — в каталоге ${skus.length} ${pluralRu(skus.length, "товар", "товара", "товаров")}.`}
          </p>
          {skus.length > 0 && (
            <button type="button" onClick={resetFilters} className="btn btn-primary mt-5">
              <RotateCcw size={16} aria-hidden="true" />
              Сбросить фильтры
            </button>
          )}
        </div>
      ) : (
        <div className="card mt-4 overflow-hidden">
          {/* Desktop: таблица с внутренним горизонтальным скроллом */}
          <div className="hidden lg:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[940px] border-collapse text-left text-sm">
                <caption className="sr-only">
                  Каталог товаров: показано {filtered.length} из {skus.length}. По умолчанию сначала
                  убыточные.
                </caption>
                <thead>
                  <tr className="border-b border-border bg-surface-2/70 text-[0.68rem] font-bold uppercase tracking-[0.08em] text-muted">
                    <th scope="col" className="px-5 py-3.5 font-bold">
                      Товар / артикул
                    </th>
                    <th scope="col" className="px-3 py-3.5 font-bold">
                      Статус
                    </th>
                    <th scope="col" className="px-3 py-3.5 text-right font-bold">
                      Выручка
                    </th>
                    <th scope="col" className="px-3 py-3.5 text-right font-bold">
                      После закупки
                    </th>
                    <th scope="col" className="px-3 py-3.5 text-right font-bold">
                      После склада
                    </th>
                    <th scope="col" className="px-3 py-3.5 text-right font-bold">
                      Прибыльность
                    </th>
                    <th scope="col" className="px-5 py-3.5 font-bold">
                      Что делать
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((item) => (
                    <tr
                      key={item.sku}
                      className="relative border-b border-border transition-colors last:border-0 hover:bg-accent-soft/40 focus-within:bg-accent-soft/40"
                    >
                      <td className="px-5 py-3.5">
                        <Link
                          href={skuHref(item.sku)}
                          className="block rounded-lg no-underline after:absolute after:inset-0 after:content-['']"
                        >
                          <span className="block text-[0.7rem] font-extrabold uppercase tracking-[0.08em] text-accent">
                            {item.sku}
                          </span>
                          <span className="mt-0.5 block max-w-[250px] font-bold leading-snug text-ink">
                            {item.name}
                          </span>
                        </Link>
                      </td>
                      <td className="px-3 py-3.5">
                        <StatusBadge status={item.status} label={item.statusLabel} />
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-right font-semibold text-ink num">
                        {formatMoney(item.revenue)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-right font-semibold text-ink num">
                        {formatMoney(item.grossProfit)}
                      </td>
                      <td
                        className="whitespace-nowrap px-3 py-3.5 text-right font-extrabold num"
                        style={{ color: item.fullProfit < 0 ? "var(--danger)" : "var(--ink)" }}
                      >
                        {formatMoney(item.fullProfit)}
                      </td>
                      <td
                        className="whitespace-nowrap px-3 py-3.5 text-right font-bold num"
                        style={{ color: marginColor(item.fullMargin) }}
                      >
                        {formatPercent(item.fullMargin)}
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className="line-clamp-2 block max-w-[200px] text-xs font-semibold leading-snug text-muted"
                          title={item.actionTitle}
                        >
                          {item.actionTitle}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile / tablet: карточки */}
          <ul className="grid gap-3 p-3 sm:grid-cols-2 sm:p-4 lg:hidden">
            {filtered.map((item) => (
              <li key={item.sku} className="min-w-0">
                <Link
                  href={skuHref(item.sku)}
                  className="group flex h-full flex-col gap-3 rounded-2xl border border-border bg-surface p-4 no-underline transition-colors hover:border-accent/50 hover:bg-accent-soft/20"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[0.7rem] font-extrabold uppercase tracking-[0.08em] text-accent">
                      {item.sku}
                    </span>
                    <StatusBadge status={item.status} label={item.statusLabel} />
                  </div>
                  <p className="break-words font-bold leading-snug text-ink">{item.name}</p>

                  <div className="flex items-end justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[0.64rem] font-bold uppercase tracking-[0.1em] text-muted">
                        Прибыль после склада
                      </p>
                      <p
                        className="mt-1 whitespace-nowrap text-xl font-extrabold leading-none tracking-[-0.02em] num"
                        style={{ color: item.fullProfit < 0 ? "var(--danger)" : "var(--ink)" }}
                      >
                        {formatMoney(item.fullProfit)}
                      </p>
                    </div>
                    <dl className="shrink-0 space-y-1.5 text-right text-xs leading-none">
                      <div className="flex items-center justify-end gap-2">
                        <dt className="text-muted">Выручка</dt>
                        <dd className="whitespace-nowrap font-bold text-ink num">
                          {formatCompactMoney(item.revenue)}
                        </dd>
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <dt className="text-muted">Прибыльность</dt>
                        <dd
                          className="whitespace-nowrap font-bold num"
                          style={{ color: marginColor(item.fullMargin) }}
                        >
                          {formatPercent(item.fullMargin)}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <div className="mt-auto flex items-start justify-between gap-2 border-t border-border pt-3 text-xs leading-snug">
                    <span className="min-w-0 text-muted">
                      Что делать: <span className="font-semibold text-ink">{item.actionTitle}</span>
                    </span>
                    <ArrowUpRight
                      size={16}
                      className="mt-0.5 shrink-0 text-accent transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
