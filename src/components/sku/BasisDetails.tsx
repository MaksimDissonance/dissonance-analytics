import { ChevronDown } from "lucide-react";
import type { Sku } from "@/lib/audit-types";
import { cn } from "@/lib/cn";
import { formatMoney, formatPercent } from "@/lib/format";
import { buildBasisRows } from "@/lib/sku-view";
import { basisBadgeClass } from "@/lib/status";

const HIGHLIGHT_KEYS = new Set(["grossProfit", "variableCosts", "contributionProfit", "allocatedIndirect", "fullProfit"]);

/** Раскрывающийся блок «Что повлияло на расчёт»: компоненты, доли, формулы и источники. */
export function BasisDetails({ sku }: { sku: Sku }) {
  const rows = buildBasisRows(sku);
  const qualityClass = sku.dataQuality === "факт" ? basisBadgeClass("факт") : basisBadgeClass("оценка");

  return (
    <details className="card group mt-10 overflow-hidden sm:mt-14">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5 transition-colors hover:bg-surface-2/40 sm:p-6 [&::-webkit-details-marker]:hidden">
        <div className="min-w-0">
          <p className="eyebrow">Что повлияло на расчёт</p>
          <h2 className="mt-2 text-[1.4rem] leading-tight text-ink sm:text-[1.7rem]">
            Из каких цифр и что мы приняли в расчёте
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Компоненты, доли выручки, формулы и источники.{" "}
            {sku.qualityEstimated
              ? "Часть показателей рассчитана по оценке — такие строки помечены бейджем «оценка»."
              : "Показатели этого товара подтверждены фактами."}
          </p>
        </div>
        <span
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink transition-transform group-open:rotate-180"
          aria-hidden="true"
        >
          <ChevronDown size={18} />
        </span>
      </summary>

      <div className="border-t border-border p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-muted">Полнота данных по товару:</span>
          <span className={qualityClass}>{sku.dataQuality}</span>
          {sku.qualityEstimated && (
            <span className={basisBadgeClass("оценка")}>есть оценка показателей</span>
          )}
        </div>

        {/* Desktop: таблица */}
        <div className="mt-4 hidden overflow-x-auto lg:block">
          <table className="w-full min-w-[860px] border-collapse text-left text-sm">
            <caption className="sr-only">
              Что повлияло на расчёт по товару {sku.sku}: компоненты, суммы, доля выручки и источник
            </caption>
            <thead>
              <tr className="border-b border-border text-[0.66rem] font-bold uppercase tracking-[0.08em] text-muted">
                <th scope="col" className="py-2.5 pl-0 pr-3 font-bold">
                  Компонент
                </th>
                <th scope="col" className="px-3 py-2.5 text-right font-bold">
                  Сумма
                </th>
                <th scope="col" className="px-3 py-2.5 text-right font-bold">
                  Доля выручки
                </th>
                <th scope="col" className="py-2.5 pl-3 pr-0 font-bold">
                  Источник и формула
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.key}
                  className={cn(
                    "border-b border-border align-top last:border-0",
                    HIGHLIGHT_KEYS.has(row.key) && "bg-surface-2/60",
                  )}
                >
                  <th
                    scope="row"
                    className={cn(
                      "py-3 pl-0 pr-3 font-semibold text-ink",
                      HIGHLIGHT_KEYS.has(row.key) && "font-extrabold",
                    )}
                  >
                    <span className="flex flex-wrap items-center gap-1.5">
                      {row.label}
                      {row.estimated && <span className={basisBadgeClass("оценка")}>оценка</span>}
                    </span>
                  </th>
                  <td
                    className="whitespace-nowrap px-3 py-3 text-right font-bold num"
                    style={{ color: row.amount < 0 ? "var(--danger)" : "var(--ink)" }}
                  >
                    {formatMoney(row.amount)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-right text-muted num">
                    {row.shareOfRevenue === null ? "—" : formatPercent(row.shareOfRevenue)}
                  </td>
                  <td className="py-3 pl-3 pr-0">
                    <span className="block text-xs font-semibold leading-snug text-ink">
                      {row.source}
                    </span>
                    <span className="mt-1 block font-mono text-[0.68rem] leading-snug text-muted">
                      {row.formula}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile: карточки строк */}
        <ul className="mt-4 space-y-2.5 lg:hidden">
          {rows.map((row) => (
            <li key={row.key} className="rounded-2xl border border-border bg-surface p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-ink">
                  {row.label}
                  {row.estimated && <span className={basisBadgeClass("оценка")}>оценка</span>}
                </span>
                <span
                  className="whitespace-nowrap text-sm font-extrabold num"
                  style={{ color: row.amount < 0 ? "var(--danger)" : "var(--ink)" }}
                >
                  {formatMoney(row.amount)}
                </span>
              </div>
              <p className="mt-1 text-xs text-muted">
                Доля выручки:{" "}
                <span className="font-bold text-ink num">
                  {row.shareOfRevenue === null ? "—" : formatPercent(row.shareOfRevenue)}
                </span>
              </p>
              <p className="mt-2 text-xs font-semibold leading-snug text-ink">{row.source}</p>
              <p className="mt-1 break-words font-mono text-[0.68rem] leading-snug text-muted">
                {row.formula}
              </p>
            </li>
          ))}
        </ul>

        <div className="mt-5 rounded-2xl bg-surface-2 px-4 py-3.5">
          <p className="text-[0.66rem] font-bold uppercase tracking-[0.12em] text-muted">
            Формула прибыли после склада
          </p>
          <p className="mt-1.5 break-words text-sm leading-relaxed text-ink num">
            {formatMoney(sku.revenue)} − {formatMoney(sku.cogs)} − {formatMoney(sku.variableCosts)} −{" "}
            {formatMoney(sku.allocatedIndirect)} ={" "}
            <span className="font-extrabold">{formatMoney(sku.fullProfit)}</span>
          </p>
          <p className="mt-1 text-xs text-muted">
            Выручка − закупка − переменные расходы − склад и зарплаты
          </p>
        </div>
      </div>
    </details>
  );
}
