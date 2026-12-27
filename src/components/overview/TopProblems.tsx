import Link from "next/link";
import { ArrowUpRight, ShieldCheck } from "lucide-react";
import type { AuditData } from "@/lib/audit-types";
import { deriveOverview } from "@/lib/audit-view";
import { formatCompactMoney, formatMoney, formatPercent, pluralRu } from "@/lib/format";
import { skuHref } from "@/lib/nav";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { StatusBadge } from "@/components/ui/StatusBadge";

const MAX_ROWS = 7;

/** Товары, которые съедают прибыль (risk/ballast), по прибыли после склада: таблица на desktop, карточки на мобильном. */
export function TopProblems({ audit }: { audit: AuditData }) {
  const view = deriveOverview(audit);
  const rows = view.topProblems.slice(0, MAX_ROWS);
  const total = view.topProblems.length;

  return (
    <section id="problem-skus" aria-labelledby="problems-title">
      <SectionHeading
        id="problems-title"
        eyebrow="Зона риска"
        title="Товары, которые съедают прибыль"
        description="Отсортированы по прибыли после склада: сверху — самые убыточные. Нажмите на строку, чтобы открыть карточку товара."
        aside={
          view.riskCount > 0 ? (
            <span className="badge badge-danger">
              <span className="dot" style={{ background: "var(--status-risk)" }} aria-hidden="true" />
              −{formatCompactMoney(view.riskLoss)} у {view.riskCount}{" "}
              {pluralRu(view.riskCount, "товара", "товаров", "товаров")}
            </span>
          ) : undefined
        }
      />

      {rows.length === 0 ? (
        <div className="card mt-6 flex flex-col items-start gap-3 p-6 sm:flex-row sm:items-center">
          <span
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-success-bg text-success-ink"
            aria-hidden="true"
          >
            <ShieldCheck size={21} />
          </span>
          <div>
            <p className="font-bold text-ink">Проблемных товаров нет</p>
            <p className="mt-0.5 text-sm text-muted">
              Все товары в текущем расчёте приносят положительную прибыль после склада.
            </p>
          </div>
        </div>
      ) : (
        <div className="card mt-6 overflow-hidden">
          {/* Desktop: таблица */}
          <div className="hidden lg:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[880px] border-collapse text-left text-sm">
                <caption className="sr-only">
                  Товары, которые съедают прибыль: {rows.length} из {total}
                </caption>
                <thead>
                  <tr className="border-b border-border bg-surface-2/70 text-[0.68rem] font-bold uppercase tracking-[0.08em] text-muted">
                    <th scope="col" className="px-6 py-3.5 font-bold">
                      Товар / артикул
                    </th>
                    <th scope="col" className="px-3 py-3.5 font-bold">
                      Статус
                    </th>
                    <th scope="col" className="px-3 py-3.5 text-right font-bold">
                      Выручка
                    </th>
                    <th scope="col" className="px-3 py-3.5 text-right font-bold">
                      Прибыль после склада
                    </th>
                    <th scope="col" className="px-3 py-3.5 text-right font-bold">
                      Прибыльность
                    </th>
                    <th scope="col" className="px-6 py-3.5 font-bold">
                      Что делать
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((sku) => (
                    <tr
                      key={sku.sku}
                      className="relative border-b border-border transition-colors last:border-0 hover:bg-accent-soft/40"
                    >
                      <td className="px-6 py-4">
                        <Link
                          href={skuHref(sku.sku)}
                          className="block rounded-lg no-underline after:absolute after:inset-0 after:content-['']"
                        >
                          <span className="block text-[0.7rem] font-extrabold uppercase tracking-[0.08em] text-accent">
                            {sku.sku}
                          </span>
                          <span className="mt-0.5 block max-w-[280px] font-bold leading-snug text-ink">
                            {sku.name}
                          </span>
                        </Link>
                      </td>
                      <td className="px-3 py-4">
                        <StatusBadge status={sku.status} label={sku.statusLabel} />
                      </td>
                      <td className="whitespace-nowrap px-3 py-4 text-right font-semibold text-ink num">
                        {formatMoney(sku.revenue)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-4 text-right font-extrabold text-danger num">
                        {formatMoney(sku.fullProfit)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-4 text-right font-bold text-danger num">
                        {formatPercent(sku.fullMargin)}
                      </td>
                      <td className="px-6 py-4">
                        <span className="inline-flex items-start gap-1.5 text-xs font-semibold leading-snug text-muted">
                          {sku.actionTitle}
                          <ArrowUpRight
                            size={14}
                            className="mt-0.5 shrink-0 text-accent"
                            aria-hidden="true"
                          />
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
            {rows.map((sku) => (
              <li key={sku.sku} className="min-w-0">
                <Link
                  href={skuHref(sku.sku)}
                  className="group flex h-full flex-col gap-3 rounded-2xl border border-border bg-surface p-4 no-underline transition-colors hover:border-accent/50 hover:bg-accent-soft/20"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[0.7rem] font-extrabold uppercase tracking-[0.08em] text-accent">
                        {sku.sku}
                      </p>
                      <p className="mt-1 font-bold leading-snug text-ink">{sku.name}</p>
                    </div>
                    <StatusBadge
                      status={sku.status}
                      label={sku.statusLabel}
                      className="shrink-0"
                    />
                  </div>

                  <div className="flex items-end justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[0.64rem] font-bold uppercase tracking-[0.1em] text-muted">
                        Прибыль после склада
                      </p>
                      <p className="mt-1 whitespace-nowrap text-xl font-extrabold leading-none tracking-[-0.02em] text-danger num">
                        {formatCompactMoney(sku.fullProfit)}
                      </p>
                    </div>
                    <dl className="shrink-0 space-y-1.5 text-right text-xs leading-none">
                      <div className="flex items-center justify-end gap-2">
                        <dt className="text-muted">Выручка</dt>
                        <dd className="whitespace-nowrap font-bold text-ink num">
                          {formatCompactMoney(sku.revenue)}
                        </dd>
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <dt className="text-muted">Прибыльность</dt>
                        <dd className="whitespace-nowrap font-bold text-danger num">
                          {formatPercent(sku.fullMargin)}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <div className="mt-auto flex items-start justify-between gap-2 border-t border-border pt-3 text-xs leading-snug">
                    <span className="text-muted">
                      Что делать: <span className="font-semibold text-ink">{sku.actionTitle}</span>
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

          <div className="flex flex-col gap-3 border-t border-border px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p className="text-xs leading-relaxed text-muted">
              Показаны {rows.length} из {total} · зона риска и убыток до склада.
              {view.riskCount > 0 && (
                <> Зона риска забирает {formatCompactMoney(view.riskLoss)}.</>
              )}
            </p>
            <Link href="/app/products" className="btn btn-outline btn-sm self-start sm:self-auto">
              Все товары
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}
