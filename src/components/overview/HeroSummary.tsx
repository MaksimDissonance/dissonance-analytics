import Link from "next/link";
import {
  ArrowDown,
  Building2,
  Calculator,
  FileText,
  Percent,
  ScanSearch,
  ShieldCheck,
  TrendingDown,
  Warehouse,
} from "lucide-react";
import type { AuditData } from "@/lib/audit-types";
import { deriveOverview } from "@/lib/audit-view";
import {
  formatCompactMoney,
  formatMoney,
  formatPercent,
  pluralRu,
} from "@/lib/format";
import { qualityMeta } from "@/lib/status";
import { DriverRow } from "@/components/ui/DriverRow";
import { ProgressRing } from "@/components/ui/ProgressRing";

function HeroMetric({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <dt className="text-[0.68rem] font-bold uppercase tracking-[0.12em] text-muted">{label}</dt>
      <dd
        className="mt-1 whitespace-nowrap text-lg font-extrabold tracking-[-0.02em] text-ink num sm:text-xl"
        title={formatMoney(value)}
      >
        {formatCompactMoney(value)}
      </dd>
    </div>
  );
}

/** Hero экрана «Обзор»: главный вопрос, CTA и карточка итога с кольцом качества. */
export function HeroSummary({ audit }: { audit: AuditData }) {
  const { meta, summary, quality } = audit;
  const view = deriveOverview(audit);
  const qualityInfo = qualityMeta(quality.status);
  const ctaLabel =
    view.riskCount > 0
      ? `Смотреть ${view.riskCount} ${pluralRu(
          view.riskCount,
          "проблемный товар",
          "проблемных товара",
          "проблемных товаров",
        )}`
      : "Смотреть проблемные товары";
  const riskWord = pluralRu(view.riskCount, "товар", "товара", "товаров");
  const trustClass =
    quality.status === "high"
      ? "badge-success"
      : quality.status === "medium"
        ? "badge-warning"
        : "badge-danger";
  const trustLabel =
    quality.status === "high"
      ? `Данные достоверны на ${quality.score}%`
      : `${qualityInfo.label}: ${quality.score}%`;

  return (
    <section
      aria-labelledby="overview-title"
      className="hero-panel grid gap-8 px-5 py-7 sm:px-8 sm:py-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-center lg:gap-10 lg:px-12 lg:py-14"
    >
      <div
        className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full opacity-35 blur-3xl"
        style={{ background: "var(--accent-gradient)" }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-32 left-1/4 h-72 w-72 rounded-full bg-[#dbeafe] opacity-60 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative z-10 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="chip chip-accent">Расчёт · {meta.period}</span>
          <span className="chip chip-outline lg:hidden">
            <Building2 size={13} aria-hidden="true" />
            {meta.company}
          </span>
        </div>

        <h1
          id="overview-title"
          className="mt-4 text-[2.2rem] leading-[1.03] text-ink sm:text-5xl lg:text-[3.5rem] xl:text-[3.75rem]"
        >
          Где <span className="text-accent">деньги</span> в ассортименте?
        </h1>

        <p className="mt-4 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
          Выручка — ещё не прибыль. После закупки, доставки, склада и сборки остаётся{" "}
          <span className="font-bold text-ink">{formatPercent(summary.fullMargin)}</span> выручки.
          Показываем, какие товары её создают, а какие съедают.
        </p>

        <div className="mt-6 flex flex-col gap-3 min-[420px]:flex-row min-[420px]:flex-wrap">
          <a
            href="#problem-skus"
            className="btn btn-primary btn-lg whitespace-normal max-[400px]:gap-1.5 max-[400px]:px-4 max-[400px]:text-[0.9rem]"
          >
            {ctaLabel}
            <ArrowDown size={18} className="shrink-0 max-[400px]:h-4 max-[400px]:w-4" aria-hidden="true" />
          </a>
          <Link href="/app/report" className="btn btn-outline btn-lg">
            <FileText size={17} aria-hidden="true" />
            Открыть отчёт
          </Link>
        </div>

        <dl className="mt-7 flex flex-wrap gap-x-7 gap-y-3.5">
          <HeroMetric label="Выручка" value={summary.revenue} />
          <HeroMetric label="Прибыль после закупки" value={summary.grossProfit} />
          <HeroMetric label="Прибыль после склада" value={summary.fullProfit} />
        </dl>
      </div>

      <div className="relative z-10 mx-auto w-full max-w-[430px] px-1 pb-5 pt-2 lg:max-w-[440px]">
        <div
          className="absolute -right-1 top-7 h-[88%] w-[92%] rotate-[5deg] rounded-[24px] opacity-80"
          style={{ background: "var(--accent-gradient)" }}
          aria-hidden="true"
        />
        <div
          className="absolute -left-2 bottom-0 h-[58%] w-[56%] -rotate-[7deg] rounded-[26px] border bg-surface"
          aria-hidden="true"
        />

        <div
          className="relative rounded-[24px] border border-border bg-surface p-5 sm:p-6"
          style={{ boxShadow: "var(--shadow-card)" }}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 pt-0.5">
              <p className="text-[0.68rem] font-extrabold uppercase tracking-[0.14em] text-muted">
                Прибыль после склада
              </p>
              <p className="mt-2 max-w-[210px] text-xs leading-snug text-muted">
                после аренды склада и постоянных зарплат · полная прибыль
              </p>
            </div>
            <ProgressRing
              value={quality.score}
              size={76}
              stroke={8}
              color={qualityInfo.color}
              suffix="%"
              caption="полнота"
              ariaLabel={`Полнота данных ${quality.score} из 100`}
            />
          </div>

          <p
            className="mt-2 whitespace-nowrap text-[clamp(1.75rem,6.6vw,2.4rem)] font-extrabold leading-none tracking-[-0.035em] num"
            style={{ color: summary.fullProfit < 0 ? "var(--danger)" : "var(--ink)" }}
          >
            {formatMoney(summary.fullProfit)}
          </p>
          <p className="mt-2 text-sm font-semibold text-muted">
            <span className="font-extrabold text-ink">{formatPercent(summary.fullMargin)}</span>{" "}
            выручки
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            <span className={`badge ${trustClass}`}>
              <ShieldCheck size={13} aria-hidden="true" />
              {trustLabel}
            </span>
            {view.riskCount > 0 && (
              <span className="badge badge-danger">
                <TrendingDown size={13} aria-hidden="true" />−{formatCompactMoney(view.riskLoss)}{" "}
                {pluralRu(view.riskCount, "теряет", "теряют", "теряют")} {view.riskCount} {riskWord}
              </span>
            )}
          </div>

          <dl className="mt-5 space-y-2.5 border-t border-border pt-4 text-sm">
            <DriverRow
              icon={<Warehouse size={15} />}
              label="Расходы склада и зарплат"
              value={formatCompactMoney(summary.allocatedIndirect)}
              title={formatMoney(summary.allocatedIndirect)}
            />
            <DriverRow
              icon={<Calculator size={15} />}
              label="Расходы компании"
              value={formatCompactMoney(summary.unallocatedIndirect)}
              title={`Не отнесено на товары: ${formatMoney(summary.unallocatedIndirect)}`}
            />
            <DriverRow
              icon={<Percent size={15} />}
              label="Прибыль после закупки"
              value={formatPercent(summary.grossMargin)}
              title={`Прибыль после закупки ${formatMoney(summary.grossProfit)}`}
            />
          </dl>

          <p className="mt-4 flex items-start gap-2 border-t border-border pt-3.5 text-xs font-semibold leading-snug text-muted">
            <ScanSearch size={15} className="mt-px shrink-0 text-accent" aria-hidden="true" />
            Каждое число раскрывается: от выручки до прибыли после склада
          </p>
        </div>
      </div>
    </section>
  );
}
