import type { ReactNode } from "react";
import { CircleCheck, Info, TriangleAlert } from "lucide-react";
import { STATUS_LABELS, type AuditData, type Sku } from "@/lib/audit-types";
import { deriveOverview } from "@/lib/audit-view";
import { cn } from "@/lib/cn";
import { formatDateRu, formatMoney, formatPercent, pluralRu } from "@/lib/format";
import { qualityBadgeClass, qualityMeta } from "@/lib/status";
import { StatusBadge } from "@/components/ui/StatusBadge";

/* ------------------------------------------------------------------ */
/*  Локальные строительные блоки отчёта                                */
/* ------------------------------------------------------------------ */

function ReportSection({
  id,
  number,
  title,
  subtitle,
  aside,
  children,
  keep = false,
}: {
  id: string;
  number?: string;
  title: string;
  subtitle?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
  keep?: boolean;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={cn(
        "report-section border-t border-ink/10 pt-6 sm:pt-8",
        keep && "report-keep",
      )}
    >
      <div className="report-heading flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
        <div className="flex min-w-0 items-start gap-3">
          {number && (
            <span
              className="mt-1 shrink-0 font-mono text-[0.72rem] font-bold tracking-[0.08em] text-accent num"
              aria-hidden="true"
            >
              {number}
            </span>
          )}
          <div className="min-w-0">
            <h2
              id={`${id}-title`}
              className="text-[1.35rem] leading-[1.12] text-ink sm:text-[1.6rem]"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-muted">{subtitle}</p>
            )}
          </div>
        </div>
        {aside && <div className="shrink-0 max-sm:pl-8">{aside}</div>}
      </div>
      <div className="mt-4 sm:mt-5">{children}</div>
    </section>
  );
}

function amountColor(value: number): string {
  return value < 0 ? "var(--danger)" : "var(--ink)";
}

function SkuTable({
  rows,
  caption,
  emptyText,
}: {
  rows: Sku[];
  caption: string;
  emptyText: string;
}) {
  if (rows.length === 0) {
    return (
      <p className="rounded-2xl border border-border p-4 text-sm leading-relaxed text-muted">
        {emptyText}
      </p>
    );
  }

  return (
    <>
      <p className="no-print mb-1.5 text-[0.68rem] font-semibold text-muted sm:hidden">
        Таблица прокручивается вбок →
      </p>
      <div className="report-table-wrap overflow-x-auto">
      <table className="report-table w-full min-w-[620px] border-collapse text-left text-[0.82rem] print:min-w-0">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-ink/20 text-[0.62rem] font-bold uppercase tracking-[0.08em] text-muted">
            <th scope="col" className="py-2 pr-3 font-bold">
              Товар
            </th>
            <th scope="col" className="px-2 py-2 font-bold">
              Статус
            </th>
            <th scope="col" className="px-2 py-2 text-right font-bold">
              Выручка
            </th>
            <th scope="col" className="px-2 py-2 text-right font-bold">
              После переменных
            </th>
            <th scope="col" className="px-2 py-2 text-right font-bold">
              После склада
            </th>
            <th scope="col" className="py-2 pl-2 text-right font-bold">
              Прибыльность
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((item) => (
            <tr key={item.sku} className="border-b border-border last:border-0">
              <td className="py-2.5 pr-3 align-top">
                <span className="block font-mono text-[0.66rem] font-bold tracking-[0.04em] text-accent">
                  {item.sku}
                </span>
                <span className="mt-0.5 block font-semibold leading-snug text-ink">
                  {item.name}
                </span>
              </td>
              <td className="whitespace-nowrap px-2 py-2.5 align-top">
                <StatusBadge status={item.status} label={item.statusLabel} />
              </td>
              <td className="whitespace-nowrap px-2 py-2.5 text-right align-top font-semibold text-ink num">
                {formatMoney(item.revenue)}
              </td>
              <td
                className="whitespace-nowrap px-2 py-2.5 text-right align-top font-semibold num"
                style={{ color: amountColor(item.contributionProfit) }}
              >
                {formatMoney(item.contributionProfit)}
              </td>
              <td
                className="whitespace-nowrap px-2 py-2.5 text-right align-top font-extrabold num"
                style={{ color: amountColor(item.fullProfit) }}
              >
                {formatMoney(item.fullProfit)}
              </td>
              <td
                className="whitespace-nowrap py-2.5 pl-2 text-right align-top font-bold num"
                style={{ color: amountColor(item.fullMargin) }}
              >
                {formatPercent(item.fullMargin)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Отчёт                                                              */
/* ------------------------------------------------------------------ */

/** Печатный отчёт для собственника: 8 разделов и приложение со всеми товарами. */
export function ReportDocument({ audit }: { audit: AuditData }) {
  const { meta, summary, quality, actions, skus } = audit;
  const view = deriveOverview(audit);
  const qMeta = qualityMeta(quality.status);
  const sourceLabel = meta.source === "demo" ? "Демо-набор" : "Загруженные данные";
  const priorityActions = [...actions].sort((a, b) => a.priority - b.priority).slice(0, 3);

  const topProblems = view.topProblems.slice(0, 12);
  const topProfit = [...skus]
    .sort((a, b) => b.fullProfit - a.fullProfit || a.sku.localeCompare(b.sku, "ru"))
    .slice(0, 10);
  const appendix = [...skus].sort((a, b) => a.sku.localeCompare(b.sku, "ru"));

  const zoneLoss = skus.reduce((sum, item) => sum + (item.fullProfit < 0 ? -item.fullProfit : 0), 0);
  const riskSkus = skus.filter((item) => item.status === "risk");
  const ballastSkus = skus.filter((item) => item.status === "ballast");
  const riskLifts = riskSkus
    .map((item) => item.priceLiftToBreakeven)
    .filter((value) => Number.isFinite(value));
  const minLift = riskLifts.length > 0 ? Math.min(...riskLifts) : 0;
  const maxLift = riskLifts.length > 0 ? Math.max(...riskLifts) : 0;

  const estimatedSkus = skus.filter((item) => item.qualityEstimated);
  const estimatedRevenue = estimatedSkus.reduce((sum, item) => sum + item.revenue, 0);
  const estimatedShare = summary.revenue > 0 ? estimatedRevenue / summary.revenue : 0;
  const passedChecks = quality.checks.filter((check) => check.status === "pass").length;

  /* --- Главное: выводы только из данных --- */
  const insights: string[] = [
    `Прибыль после склада (полная прибыль — после аренды склада и постоянных зарплат) за период — ${formatMoney(summary.fullProfit)} при прибыльности ${formatPercent(summary.fullMargin)}. Выручка — ${formatMoney(summary.revenue)}, прибыль после закупки — ${formatMoney(summary.grossProfit)}.`,
  ];
  if (view.problemCount > 0) {
    insights.push(
      `Товаров с убытком после склада — ${view.problemCount}: ${view.riskCount} со статусом «${STATUS_LABELS.risk}» и ${view.ballastCount} — «${STATUS_LABELS.ballast}». Их отрицательная прибыль после склада — ${formatMoney(zoneLoss)}${view.ballastLoss > 0 ? `, из них ${formatMoney(view.ballastLoss)} — убыток после переменных расходов ещё до распределения склада` : ""}.`,
    );
  } else {
    insights.push(
      `Товаров с убытком после склада нет: все ${skus.length} ${pluralRu(skus.length, "товар", "товара", "товаров")} приносят положительную прибыль после склада.`,
    );
  }
  if (summary.top10ProfitShare !== null) {
    insights.push(
      `Топ-10 товаров по прибыли после склада дают ${formatPercent(summary.top10ProfitShare)} положительной прибыли после склада по ассортименту.`,
    );
  }
  if (priorityActions.length > 0) {
    const main = priorityActions[0];
    insights.push(
      `Главное действие — «${main.title}». Эффект: ${main.effectLabel?.trim() || formatMoney(main.effect, { sign: true })}. Владелец — ${main.owner}, уверенность — ${main.confidence}.`,
    );
  } else {
    insights.push("Срочных действий расчёт не предлагает: значимых проблем в ассортименте не найдено.");
  }
  insights.push(
    `Полнота данных — ${quality.score} из 100 (${qMeta.label.toLowerCase()}). ${
      estimatedSkus.length > 0
        ? `${estimatedSkus.length} ${pluralRu(estimatedSkus.length, "товар", "товара", "товаров")} (${formatPercent(estimatedShare, 0)} выручки) ${pluralRu(estimatedSkus.length, "рассчитан", "рассчитаны", "рассчитаны")} по оценке.`
        : "Все показатели подтверждены фактами."
    }`,
  );

  /* --- От выручки к прибыли --- */
  const bridgeRows: Array<{
    key: string;
    op: string;
    label: string;
    note: string;
    amount: number;
    flow: number;
    margin: number | null;
    kind: "total" | "subtract" | "subtotal" | "result" | "memo";
  }> = [
    {
      key: "revenue",
      op: "",
      label: "Выручка",
      note: "продажи − скидки − возвраты, без НДС",
      amount: summary.revenue,
      flow: summary.revenue,
      margin: 1,
      kind: "total",
    },
    {
      key: "cogs",
      op: "−",
      label: "Закупка",
      note: "себестоимость проданных товаров",
      amount: summary.cogs,
      flow: -summary.cogs,
      margin: null,
      kind: "subtract",
    },
    {
      key: "grossProfit",
      op: "=",
      label: "Прибыль после закупки",
      note: "валовая прибыль",
      amount: summary.grossProfit,
      flow: summary.grossProfit,
      margin: summary.grossMargin,
      kind: "subtotal",
    },
    {
      key: "variableCosts",
      op: "−",
      label: "Переменные расходы",
      note: "упаковка, сборка, доставка, комиссии, возвраты",
      amount: summary.variableCosts,
      flow: -summary.variableCosts,
      margin: null,
      kind: "subtract",
    },
    {
      key: "contributionProfit",
      op: "=",
      label: "Прибыль после переменных расходов",
      note: "маржинальная прибыль",
      amount: summary.contributionProfit,
      flow: summary.contributionProfit,
      margin: summary.contributionMargin,
      kind: "subtotal",
    },
    {
      key: "allocatedIndirect",
      op: "−",
      label: "Расходы склада и зарплат",
      note: "склад — по площади и дням хранения, зарплаты — по минутам сборки",
      amount: summary.allocatedIndirect,
      flow: -summary.allocatedIndirect,
      margin: null,
      kind: "subtract",
    },
    {
      key: "fullProfit",
      op: "=",
      label: "Прибыль после склада",
      note: "полная прибыль",
      amount: summary.fullProfit,
      flow: summary.fullProfit,
      margin: summary.fullMargin,
      kind: "result",
    },
    {
      key: "unallocatedIndirect",
      op: "—",
      label: "Административные и IT-расходы",
      note: "справочно, не уменьшают прибыль после склада по товарам",
      amount: summary.unallocatedIndirect,
      flow: summary.unallocatedIndirect,
      margin: null,
      kind: "memo",
    },
  ];

  /* --- Что будет, если… (статичный пример) --- */
  const scenarioRows: Array<{ key: string; title: string; detail: string; effect: number }> = [];
  if (riskSkus.length > 0 && view.riskLoss > 0) {
    scenarioRows.push({
      key: "price-risk",
      title: `Поднять цену для ${riskSkus.length} ${pluralRu(riskSkus.length, "товара", "товаров", "товаров")} со статусом «${STATUS_LABELS.risk}» до безубыточной`,
      effect: view.riskLoss,
      detail: `Цена вырастет на ${formatPercent(minLift)}–${formatPercent(maxLift)} в зависимости от товара. Прибыль после склада вырастет с ${formatMoney(summary.fullProfit)} до ${formatMoney(summary.fullProfit + view.riskLoss)}.`,
    });
  }
  if (ballastSkus.length > 0 && view.ballastLoss > 0) {
    scenarioRows.push({
      key: "exit-ballast",
      title: `Вывести ${ballastSkus.length} ${pluralRu(ballastSkus.length, "товар", "товара", "товаров")} со статусом «${STATUS_LABELS.ballast}»`,
      effect: view.ballastLoss,
      detail: `Прибыль после склада вырастет на ${formatMoney(view.ballastLoss)} — расходы склада и зарплат перераспределятся на оставшиеся товары.`,
    });
  }

  /* --- Как считаем --- */
  const methodNotes = [
    "Прибыль после закупки (валовая прибыль) = выручка без НДС, скидок и возвратов − закупка (себестоимость проданных товаров).",
    "Прибыль после переменных расходов (маржинальная прибыль) = прибыль после закупки − упаковка − сборка (минуты × стоимость минуты) − доставка − комиссии − обработка возвратов − прочие переменные расходы.",
    "Прибыль после склада (полная прибыль) = прибыль после переменных расходов − расходы склада (по площади и дням хранения, area_days) − постоянные зарплаты склада (по минутам сборки и упаковки, pick_pack_min). Если площадь хранения не заполнена, её оцениваем по объёму — такие товары помечены как «оценка».",
    "Административные и IT-расходы (unallocated) не относим на товары — они остаются на уровне компании и не уменьшают прибыль после склада по товарам.",
    "Драйвер (база распределения) — показатель, по которому делим общие расходы между товарами: площадь × дни хранения и минуты сборки и упаковки.",
    "Статусы: «Лидер по прибыли» — прибыльность после склада ≥ 15%; «Мало прибыли» — прибыльность после склада < 8% при доле выручки ≥ 4%; «Съедает прибыль» — прибыль после склада < 0, хотя прибыль после переменных расходов положительна; «Убыток до склада» — прибыль после переменных расходов отрицательна; «Стабильный» — остальные.",
    "Сценарии «что если» не прогнозируют спрос: цена, закупка и доставка меняют прибыль при прежних объёмах, а исключение товара перераспределяет расходы склада и зарплат на оставшиеся товары.",
  ];

  return (
    <article className="report-page card mt-4 overflow-hidden p-5 sm:p-8 lg:p-10">
      {/* Титул */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-ink pb-5 sm:pb-6">
        <div className="min-w-0">
          <p className="text-[0.7rem] font-extrabold uppercase tracking-[0.18em] text-accent">
            Диссонанс Analytics · отчёт для собственника
          </p>
          <h1 className="mt-3 max-w-3xl text-[2rem] leading-[1.04] text-ink sm:text-[2.5rem] lg:text-[2.9rem]">
            Отчёт о прибыльности товаров
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="badge badge-accent">{sourceLabel}</span>
          <span className={qualityBadgeClass(quality.status)}>
            {qMeta.label} · {quality.score}/100
          </span>
        </div>
      </div>

      <dl className="mt-5 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-[0.64rem] font-bold uppercase tracking-[0.12em] text-muted">
            Компания
          </dt>
          <dd className="mt-1 font-extrabold text-ink">{meta.company}</dd>
        </div>
        <div>
          <dt className="text-[0.64rem] font-bold uppercase tracking-[0.12em] text-muted">
            Период
          </dt>
          <dd className="mt-1 font-semibold text-ink">{meta.period}</dd>
        </div>
        <div>
          <dt className="text-[0.64rem] font-bold uppercase tracking-[0.12em] text-muted">
            Дата отчёта
          </dt>
          <dd className="mt-1 font-semibold text-ink">{formatDateRu(meta.createdAt)}</dd>
        </div>
      </dl>

      <p className="mt-4 max-w-4xl text-xs leading-relaxed text-muted">
        Управленческая оценка, а не бухгалтерская отчётность. Все суммы — в рублях. Сценарии
        предполагают неизменный спрос; что приняли в расчёте и откуда данные — в разделах 07–08.
      </p>

      <div className="mt-7 space-y-7 sm:mt-9 sm:space-y-9">
        {/* 01. Главное */}
        <ReportSection
          id="summary"
          number="01"
          title="Главное"
          subtitle="Выводы из активного расчёта. Прибыль после склада — после аренды склада и постоянных зарплат (полная прибыль); прибыль после переменных расходов — после доставки, сборки, комиссий и возвратов (маржинальная прибыль)."
        >
          <dl className="report-keep grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              {
                label: "Прибыль после склада",
                value: formatMoney(summary.fullProfit),
                sub: `прибыльность ${formatPercent(summary.fullMargin)} · полная прибыль`,
                color: amountColor(summary.fullProfit),
              },
              {
                label: "Прибыль после переменных расходов",
                value: formatMoney(summary.contributionProfit),
                sub: `прибыльность ${formatPercent(summary.contributionMargin)} · маржинальная прибыль`,
                color: amountColor(summary.contributionProfit),
              },
              {
                label: "Выручка",
                value: formatMoney(summary.revenue),
                sub: `прибыльность после закупки ${formatPercent(summary.grossMargin)}`,
                color: "var(--ink)",
              },
              {
                label: "Товары с убытком",
                value: `${view.problemCount} ${pluralRu(view.problemCount, "товар", "товара", "товаров")}`,
                sub: view.problemCount > 0 ? `потеря ${formatMoney(zoneLoss)}` : "потерь нет",
                color: view.problemCount > 0 ? "var(--danger)" : "var(--success-ink)",
              },
            ].map((metric) => (
              <div
                key={metric.label}
                className="report-tint rounded-2xl border border-border bg-surface-2/50 p-4"
              >
                <dt className="text-[0.62rem] font-bold uppercase tracking-[0.1em] text-muted">
                  {metric.label}
                </dt>
                <dd
                  className="mt-1.5 whitespace-nowrap text-[1.15rem] font-extrabold leading-tight tracking-[-0.02em] num sm:text-[1.3rem]"
                  style={{ color: metric.color }}
                >
                  {metric.value}
                </dd>
                <dd className="mt-1 text-xs font-semibold text-muted num">{metric.sub}</dd>
              </div>
            ))}
          </dl>

          <ol className="mt-5 space-y-3">
            {insights.map((text, index) => (
              <li key={index} className="flex items-start gap-3">
                <span
                  className="report-bullet mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[0.7rem] font-extrabold text-accent-soft-ink num"
                  aria-hidden="true"
                >
                  {index + 1}
                </span>
                <p className="text-sm leading-relaxed text-ink sm:text-[0.95rem]">{text}</p>
              </li>
            ))}
          </ol>
        </ReportSection>

        {/* 02. От выручки к прибыли */}
        <ReportSection
          id="bridge"
          number="02"
          title="От выручки к прибыли"
          subtitle="Как выручка превращается в прибыль после склада. Административные и IT-расходы показаны отдельно."
          keep
        >
          <div className="report-table-wrap overflow-x-auto">
            <table className="report-table w-full border-collapse text-left text-[0.85rem]">
              <caption className="sr-only">
                От выручки к прибыли: выручка, закупка, прибыль после закупки, переменные расходы,
                прибыль после переменных расходов, расходы склада и зарплат, прибыль после склада и
                административные расходы
              </caption>
              <thead>
                <tr className="border-b border-ink/20 text-[0.62rem] font-bold uppercase tracking-[0.08em] text-muted">
                  <th scope="col" className="py-2 pr-3 font-bold">
                    Показатель
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-bold">
                    Сумма
                  </th>
                  <th scope="col" className="py-2 pl-3 text-right font-bold">
                    Прибыльность
                  </th>
                </tr>
              </thead>
              <tbody>
                {bridgeRows.map((row) => {
                  const isResult = row.kind === "result";
                  const isMemo = row.kind === "memo";
                  return (
                    <tr
                      key={row.key}
                      className={cn(
                        "border-b border-border last:border-0",
                        isResult && "border-y-2 border-ink/30",
                        isMemo && "text-muted",
                      )}
                    >
                      <th scope="row" className="py-2.5 pr-3 text-left align-top font-normal">
                        <span
                          className={cn(
                            "flex min-w-0 items-baseline gap-2",
                            isResult ? "font-extrabold text-ink" : "text-ink",
                          )}
                        >
                          <span
                            className="inline-flex w-3 shrink-0 justify-center font-extrabold text-muted"
                            aria-hidden="true"
                          >
                            {row.op}
                          </span>
                          <span className="min-w-0">
                            <span className={cn(isResult && "text-[1rem]")}>{row.label}</span>
                            {row.note && (
                              <span className="mt-0.5 block text-[0.7rem] font-normal leading-snug text-muted">
                                {row.note}
                              </span>
                            )}
                          </span>
                        </span>
                      </th>
                      <td
                        className={cn(
                          "whitespace-nowrap px-3 py-2.5 text-right align-top num",
                          isResult ? "text-[1rem] font-extrabold" : "font-bold",
                        )}
                        style={{
                          color: isMemo
                            ? "var(--muted)"
                            : row.kind === "result"
                              ? amountColor(row.amount)
                              : amountColor(row.flow),
                        }}
                      >
                        {isMemo
                          ? formatMoney(row.amount)
                          : formatMoney(row.kind === "subtract" ? row.flow : row.amount)}
                      </td>
                      <td className="whitespace-nowrap py-2.5 pl-3 text-right align-top font-semibold text-muted num">
                        {row.margin === null ? "—" : formatPercent(row.margin)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted">
            Административные и IT-расходы ({formatMoney(summary.unallocatedIndirect)}) остаются на
            уровне компании и не уменьшают прибыль после склада по товарам.
          </p>
        </ReportSection>

        {/* 03. Кто съедает прибыль */}
        <ReportSection
          id="loss"
          number="03"
          title="Топ-12 товаров, которые съедают прибыль"
          subtitle={
            view.problemCount > 12
              ? `Показаны 12 из ${view.problemCount} товаров с убытком после склада — худшие по прибыли после склада.`
              : "Все товары с убытком после склада, отсортированы по прибыли: худшие сверху."
          }
          aside={
            view.problemCount > 0 ? (
              <span className="badge badge-danger">
                {view.problemCount} {pluralRu(view.problemCount, "товар", "товара", "товаров")} ·{" "}
                {formatMoney(-zoneLoss)}
              </span>
            ) : undefined
          }
        >
          <SkuTable
            rows={topProblems}
            caption="Товары с убытком после склада: выручка, прибыль после переменных расходов, прибыль после склада и прибыльность"
            emptyText="Товаров с убытком после склада нет."
          />
        </ReportSection>

        {/* 04. Кто приносит прибыль */}
        <ReportSection
          id="profit"
          number="04"
          title="Топ-10 товаров по прибыли"
          subtitle="Товары, которые зарабатывают для компании больше всего после склада и зарплат."
        >
          <SkuTable
            rows={topProfit}
            caption="Топ-10 товаров по прибыли после склада: выручка, прибыль после переменных расходов, прибыль после склада и прибыльность"
            emptyText="В расчёте нет товаров для рейтинга прибыльности."
          />
        </ReportSection>

        {/* 05. Что сделать */}
        <ReportSection
          id="plan"
          number="05"
          title="Что сделать"
          subtitle="Три действия по приоритету: эффект — оценка изменения прибыли после склада за период при неизменном спросе."
        >
          {priorityActions.length === 0 ? (
            <p className="rounded-2xl border border-border p-4 text-sm leading-relaxed text-muted">
              Срочных действий расчёт не предлагает: значимых проблем в ассортименте не найдено.
            </p>
          ) : (
            <ol className="space-y-3">
              {priorityActions.map((action) => (
                <li
                  key={action.id}
                  className="report-keep rounded-2xl border border-border bg-surface p-4 sm:p-5"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-5">
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        className="report-priority inline-flex h-8 min-w-8 shrink-0 items-center justify-center rounded-full bg-accent px-2 text-[0.76rem] font-extrabold text-white num"
                        aria-hidden="true"
                      >
                        {String(action.priority).padStart(2, "0")}
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-[1.05rem] font-extrabold leading-snug text-ink">
                          {action.title}
                        </h3>
                        <p className="mt-1.5 text-sm leading-relaxed text-muted">
                          {action.description}
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0 pl-11 sm:pl-0 sm:text-right">
                      <p className="text-[0.62rem] font-bold uppercase tracking-[0.12em] text-muted">
                        Эффект
                      </p>
                      <p
                        className="mt-1 text-[0.95rem] font-extrabold leading-snug num"
                        style={{
                          color: action.effect >= 0 ? "var(--success-ink)" : "var(--danger)",
                        }}
                      >
                        {action.effectLabel?.trim() || formatMoney(action.effect, { sign: true })}
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 border-t border-border pt-3 text-xs leading-relaxed text-muted">
                    Владелец: <span className="font-bold text-ink">{action.owner}</span> ·
                    уверенность: <span className="font-bold text-ink">{action.confidence}</span>
                    {action.skuIds.length > 0 && (
                      <>
                        {" "}
                        · товары: <span className="font-semibold text-ink">{action.skuIds.join(", ")}</span>
                      </>
                    )}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </ReportSection>

        {/* 06. Что будет, если… */}
        <ReportSection
          id="scenario"
          number="06"
          title="Что будет, если…"
          subtitle="Статичный пример из активного расчёта — без интерактивных рычагов."
          aside={<span className="badge badge-warning">Оценка · спрос не меняется</span>}
        >
          {scenarioRows.length === 0 ? (
            <p className="rounded-2xl border border-border p-4 text-sm leading-relaxed text-muted">
              В активном расчёте нет товаров, требующих подъёма цены до безубыточности или вывода.
            </p>
          ) : (
            <ul className="space-y-3">
              {scenarioRows.map((row) => (
                <li
                  key={row.key}
                  className="report-keep report-tint rounded-2xl border border-border bg-surface-2/50 p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
                    <h3 className="text-sm font-extrabold leading-snug text-ink sm:text-base">
                      {row.title}
                    </h3>
                    <span className="badge badge-success">
                      {formatMoney(row.effect, { sign: true })} прибыли после склада
                    </span>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{row.detail}</p>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs leading-relaxed text-muted">
            Что приняли в сценарии: спрос не меняется, комиссии и расходы склада и зарплат остаются
            прежними; если исключить товар, расходы склада и зарплат перераспределяются на
            оставшиеся товары. Интерактивная версия — в разделе «Сценарии».
          </p>
        </ReportSection>

        {/* 07. Полнота данных */}
        <ReportSection
          id="quality"
          number="07"
          title="Полнота данных"
          subtitle="Насколько полны данные и что приняли в расчёте."
          aside={
            <span className={qualityBadgeClass(quality.status)}>
              {quality.score}/100 · {qMeta.label}
            </span>
          }
        >
          <p className="report-keep text-sm leading-relaxed text-ink">
            {qMeta.description}{" "}
            {estimatedSkus.length > 0
              ? `${estimatedSkus.length} ${pluralRu(estimatedSkus.length, "товар", "товара", "товаров")} (${formatPercent(estimatedShare, 0)} выручки) ${pluralRu(estimatedSkus.length, "рассчитан", "рассчитаны", "рассчитаны")} по оценке.`
              : "Все показатели подтверждены фактами."}{" "}
            Проверки данных: пройдено {passedChecks} из {quality.checks.length}.
          </p>

          <div className="report-keep mt-4 grid gap-4 sm:grid-cols-2">
            <div className="report-tint rounded-2xl border border-border bg-surface-2/50 p-4">
              <h3 className="text-sm font-extrabold text-ink">Что учли в данных</h3>
              {quality.coverage.length === 0 ? (
                <p className="mt-2 text-xs text-muted">Покрытие не рассчитано.</p>
              ) : (
                <ul className="mt-3 space-y-3">
                  {quality.coverage.map((item) => {
                    const share = Math.max(
                      0,
                      Math.min(1, Number.isFinite(item.value) ? item.value : 0),
                    );
                    return (
                      <li key={item.key}>
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="text-xs font-bold text-ink">{item.label}</span>
                          <span className="shrink-0 text-xs font-extrabold text-ink num">
                            {formatPercent(item.value, 0)}
                          </span>
                        </div>
                        <div
                          className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-border"
                          role="img"
                          aria-label={`${item.label}: ${formatPercent(item.value, 0)}`}
                        >
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.round(share * 100)}%`,
                              background:
                                share >= 0.85 ? "var(--accent)" : "var(--warning-ink)",
                            }}
                          />
                        </div>
                        <p className="mt-1 text-[0.7rem] leading-snug text-muted">{item.detail}</p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="report-tint rounded-2xl border border-border bg-surface-2/50 p-4">
              <h3 className="text-sm font-extrabold text-ink">Замечания и проверки</h3>
              {quality.issues.length === 0 ? (
                <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-muted">
                  <CircleCheck size={15} className="mt-px shrink-0 text-success-ink" aria-hidden="true" />
                  Критичных проблем не найдено.
                </p>
              ) : (
                <ul className="mt-3 space-y-3">
                  {quality.issues.map((issue) => {
                    const warning = issue.severity === "warning";
                    const Icon = warning ? TriangleAlert : Info;
                    return (
                      <li key={issue.title} className="flex items-start gap-2.5">
                        <Icon
                          size={15}
                          className={cn(
                            "mt-0.5 shrink-0",
                            warning ? "text-warning-ink" : "text-accent",
                          )}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold leading-snug text-ink">
                            {issue.title}
                            <span className="sr-only">
                              {warning ? " (предупреждение)" : " (информация)"}
                            </span>
                          </p>
                          <p className="mt-0.5 text-[0.7rem] leading-snug text-muted">
                            {issue.description}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              {quality.checks.length > 0 && (
                <ul className="mt-4 space-y-1.5 border-t border-border pt-3">
                  {quality.checks.map((check) => {
                    const pass = check.status === "pass";
                    const Icon = pass ? CircleCheck : TriangleAlert;
                    return (
                      <li key={check.name} className="flex items-start gap-2 text-xs">
                        <Icon
                          size={14}
                          className={cn(
                            "mt-0.5 shrink-0",
                            pass ? "text-success-ink" : "text-warning-ink",
                          )}
                          aria-hidden="true"
                        />
                        <span className="text-ink">
                          {check.name}
                          <span className="sr-only">
                            {pass ? " — пройдено" : " — предупреждение"}
                          </span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>

          {quality.assumptions.length > 0 && (
            <div className="mt-4">
              <h3 className="text-sm font-extrabold text-ink">Что приняли в расчёте</h3>
              <ul className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                {quality.assumptions.map((assumption) => (
                  <li
                    key={assumption.title}
                    className="report-keep rounded-2xl border border-border p-3.5"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-xs font-extrabold leading-snug text-ink">
                        {assumption.title}
                      </p>
                      <span className="shrink-0 text-[0.62rem] font-bold uppercase tracking-[0.08em] text-muted">
                        {assumption.basis}
                      </span>
                    </div>
                    <p className="mt-1 text-[0.72rem] leading-snug text-muted">
                      {assumption.description}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </ReportSection>

        {/* 08. Как считаем */}
        <ReportSection
          id="method"
          number="08"
          title="Как считаем"
          subtitle="Коротко о том, как считаются три слоя прибыли и распределяются расходы склада и зарплат."
        >
          <ol className="space-y-3">
            {methodNotes.map((note, index) => (
              <li key={index} className="flex items-start gap-3">
                <span
                  className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border text-[0.68rem] font-extrabold text-ink num"
                  aria-hidden="true"
                >
                  {index + 1}
                </span>
                <p className="text-sm leading-relaxed text-ink">{note}</p>
              </li>
            ))}
          </ol>
        </ReportSection>

        {/* Приложение */}
        <ReportSection
          id="appendix"
          title="Приложение: все товары"
          subtitle={`Все ${skus.length} ${pluralRu(skus.length, "товар", "товара", "товаров")} активного расчёта, отсортированы по артикулу.`}
        >
          {appendix.length === 0 ? (
            <p className="rounded-2xl border border-border p-4 text-sm leading-relaxed text-muted">
              В активном расчёте нет товаров.
            </p>
          ) : (
            <>
              <p className="no-print mb-1.5 text-[0.68rem] font-semibold text-muted sm:hidden">
                Таблица прокручивается вбок →
              </p>
              <div className="report-table-wrap overflow-x-auto">
              <table className="report-table w-full min-w-[620px] border-collapse text-left text-[0.8rem] print:min-w-0">
                <caption className="sr-only">
                  Все товары: артикул, название, выручка, прибыль после склада, прибыльность и статус
                </caption>
                <thead>
                  <tr className="border-b border-ink/20 text-[0.62rem] font-bold uppercase tracking-[0.08em] text-muted">
                    <th scope="col" className="py-2 pr-3 font-bold">
                      Артикул
                    </th>
                    <th scope="col" className="px-2 py-2 font-bold">
                      Название
                    </th>
                    <th scope="col" className="px-2 py-2 text-right font-bold">
                      Выручка
                    </th>
                    <th scope="col" className="px-2 py-2 text-right font-bold">
                      После склада
                    </th>
                    <th scope="col" className="px-2 py-2 text-right font-bold">
                      Прибыльность
                    </th>
                    <th scope="col" className="py-2 pl-2 font-bold">
                      Статус
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {appendix.map((item) => (
                    <tr key={item.sku} className="border-b border-border">
                      <td className="whitespace-nowrap py-2 pr-3 align-top font-mono text-[0.68rem] font-bold text-accent">
                        {item.sku}
                      </td>
                      <td className="px-2 py-2 align-top font-semibold leading-snug text-ink">
                        {item.name}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2 text-right align-top font-semibold text-ink num">
                        {formatMoney(item.revenue)}
                      </td>
                      <td
                        className="whitespace-nowrap px-2 py-2 text-right align-top font-extrabold num"
                        style={{ color: amountColor(item.fullProfit) }}
                      >
                        {formatMoney(item.fullProfit)}
                      </td>
                      <td
                        className="whitespace-nowrap px-2 py-2 text-right align-top font-bold num"
                        style={{ color: amountColor(item.fullMargin) }}
                      >
                        {formatPercent(item.fullMargin)}
                      </td>
                      <td className="whitespace-nowrap py-2 pl-2 align-top">
                        <StatusBadge status={item.status} label={item.statusLabel} />
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-ink/30 font-extrabold text-ink">
                    <th scope="row" colSpan={2} className="py-2.5 pr-3 text-left">
                      Итого · {appendix.length} {pluralRu(appendix.length, "товар", "товара", "товаров")}
                    </th>
                    <td className="whitespace-nowrap px-2 py-2.5 text-right num">
                      {formatMoney(summary.revenue)}
                    </td>
                    <td
                      className="whitespace-nowrap px-2 py-2.5 text-right num"
                      style={{ color: amountColor(summary.fullProfit) }}
                    >
                      {formatMoney(summary.fullProfit)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-2.5 text-right num">
                      {formatPercent(summary.fullMargin)}
                    </td>
                    <td className="py-2.5 pl-2" />
                  </tr>
                </tfoot>
              </table>
              </div>
            </>
          )}
        </ReportSection>
      </div>

      {/* Подвал отчёта */}
      <div className="mt-8 flex flex-col gap-2 border-t border-ink/15 pt-4 text-[0.7rem] leading-relaxed text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>
          Отчёт сформирован в «Диссонанс Analytics» · {meta.company} · {meta.period} ·{" "}
          {formatDateRu(meta.createdAt)}
        </p>
        <p>Управленческая оценка. Не является бухгалтерской отчётностью.</p>
      </div>
    </article>
  );
}
