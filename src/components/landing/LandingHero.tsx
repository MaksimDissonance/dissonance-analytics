import Link from "next/link";
import {
  ArrowRight,
  Calculator,
  Database,
  Percent,
  ScanSearch,
  ShieldCheck,
  TrendingDown,
  Warehouse,
} from "lucide-react";
import type { LandingSnapshot } from "@/lib/audit-view";
import { formatCompactMoney, formatMoney, formatPercent, pluralRu } from "@/lib/format";
import { qualityColorByScore } from "@/lib/status";
import { DriverRow } from "@/components/ui/DriverRow";
import { MiniStat } from "@/components/ui/MiniStat";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { AuditChipInfo } from "@/components/landing/AuditChipInfo";

/** Hero лендинга: оффер, мини-статистика и «парящая» карточка прибыли после склада. */
export function LandingHero({ snapshot }: { snapshot: LandingSnapshot }) {
  const s = snapshot;
  const ringColor = qualityColorByScore(s.qualityScore);
  const previewLabel = s.fromAudit ? `Расчёт · ${s.period}` : `Пример · ${s.period}`;
  const itemsWord = pluralRu(s.skuCount, "товар", "товара", "товаров");
  const riskItemsWord = pluralRu(s.riskCount, "товар", "товара", "товаров");

  return (
    <section id="top" className="container-page scroll-mt-24 pt-5 sm:pt-8" aria-labelledby="landing-title">
      <div className="hero-panel grid gap-10 px-5 py-8 sm:px-8 sm:py-11 lg:grid-cols-[minmax(0,1.06fr)_minmax(0,0.94fr)] lg:items-center lg:gap-8 lg:px-12 lg:py-16">
        <div
          className="pointer-events-none absolute -right-20 -top-24 h-80 w-80 rounded-full opacity-35 blur-3xl"
          style={{ background: "var(--accent-gradient)" }}
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-32 left-1/3 h-72 w-72 rounded-full bg-[#dbeafe] opacity-60 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative z-10 min-w-0">
          <AuditChipInfo />
          <h1 id="landing-title" className="hero-title mt-4 text-ink sm:mt-5">
            Где <span className="text-accent">деньги</span> в ассортименте?
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
            Выручка — не прибыль. Покажем, что остаётся у каждого товара после закупки, аренды,
            сборки, доставки и возвратов.
          </p>

          <div className="mt-7 flex flex-col gap-3 min-[420px]:flex-row min-[420px]:flex-wrap">
            <Link href="/app" className="btn btn-primary btn-lg">
              Открыть демо-расчёт
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
            <a href="#how" className="btn btn-outline btn-lg">
              Как это работает
            </a>
          </div>

          <dl className="mt-8 flex flex-wrap gap-x-8 gap-y-4">
            <MiniStat label="В расчёте" value={String(s.skuCount)} unit={itemsWord} />
            <MiniStat label="В зоне риска" value={String(s.riskCount)} unit={riskItemsWord} />
            <MiniStat label="Полнота данных" value={`${s.qualityScore}%`} />
          </dl>
        </div>

        <div className="relative z-10 mx-auto w-full max-w-[420px] px-1 pb-5 pt-3 lg:max-w-[440px]">
          <div
            className="absolute -right-1 top-10 h-[86%] w-[92%] rotate-[5deg] rounded-[24px] opacity-80"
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
            <p className="eyebrow">{previewLabel}</p>
            <div className="mt-2.5 flex items-center justify-between gap-3">
              <p className="text-[0.85rem] font-semibold text-muted">Прибыль после склада</p>
              <ProgressRing
                value={s.qualityScore}
                size={68}
                stroke={7}
                color={ringColor}
                suffix="%"
                caption="полнота"
                ariaLabel={`Полнота данных ${s.qualityScore} из 100`}
              />
            </div>

            <p
              className="mt-1 whitespace-nowrap text-[clamp(1.85rem,7.2vw,2.4rem)] font-extrabold leading-none tracking-[-0.035em] num"
              style={{ color: s.fullProfit < 0 ? "var(--danger)" : "var(--ink)" }}
            >
              {formatMoney(s.fullProfit)}
            </p>
            <p className="mt-2 text-sm font-semibold text-muted">
              <span className="font-extrabold text-ink">{formatPercent(s.fullMargin)}</span> выручки
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              {s.riskCount > 0 ? (
                <span className="badge badge-danger">
                  <TrendingDown size={13} aria-hidden="true" />−{formatCompactMoney(s.riskLoss)}{" "}
                  {pluralRu(s.riskCount, "теряет", "теряют", "теряют")} {s.riskCount} {riskItemsWord}
                </span>
              ) : (
                <span className="badge badge-success">
                  <ShieldCheck size={13} aria-hidden="true" />
                  Товаров из зоны риска нет
                </span>
              )}
            </div>

            <dl className="mt-5 space-y-2.5 border-t border-border pt-4 text-sm">
              <DriverRow
                icon={<Warehouse size={15} />}
                label="Расходы склада и зарплат"
                value={formatCompactMoney(s.allocatedIndirect)}
                title={formatMoney(s.allocatedIndirect)}
              />
              <DriverRow
                icon={<Calculator size={15} />}
                label="Расходы компании"
                value={formatCompactMoney(s.unallocatedIndirect)}
                title={`Не отнесено на товары: ${formatMoney(s.unallocatedIndirect)}`}
              />
              <DriverRow
                icon={<Percent size={15} />}
                label="Прибыль после закупки"
                value={formatPercent(s.grossMargin)}
                title={`Прибыль после закупки ${formatMoney(s.grossProfit)}`}
              />
            </dl>

            <p className="mt-4 flex items-start gap-2 border-t border-border pt-3.5 text-xs font-semibold leading-snug text-muted">
              <ScanSearch size={15} className="mt-px shrink-0 text-accent" aria-hidden="true" />
              Каждое число раскрывается: от выручки до прибыли после склада
            </p>
          </div>

          <span className="chip absolute -bottom-2 -left-2 z-20 hidden -rotate-[2deg] shadow-md sm:inline-flex">
            <ScanSearch size={14} className="text-accent" aria-hidden="true" />
            Каждое число раскрывается
          </span>
          <span className="chip chip-accent absolute -top-2 right-2 z-20 hidden rotate-[2deg] shadow-md sm:inline-flex">
            <Database size={14} aria-hidden="true" />
            1С остаётся вашей системой
          </span>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2 px-1 sm:hidden">
        <span className="chip chip-outline">
          <ScanSearch size={14} className="text-accent" aria-hidden="true" />
          Каждое число раскрывается
        </span>
        <span className="chip chip-accent">
          <Database size={14} aria-hidden="true" />
          1С остаётся вашей системой
        </span>
      </div>
    </section>
  );
}
