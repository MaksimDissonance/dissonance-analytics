import type { Metadata } from "next";
import Link from "next/link";
import {
  CircleCheck,
  Database,
  Download,
  Info,
  ShieldCheck,
  TriangleAlert,
  Upload,
} from "lucide-react";
import { readCurrentAudit } from "@/lib/audit-store";
import type { CostPool, QualityIssue } from "@/lib/audit-types";
import { cn } from "@/lib/cn";
import {
  formatCompactMoney,
  formatDateRu,
  formatMoney,
  formatPercent,
  pluralRu,
} from "@/lib/format";
import {
  basisBadgeClass,
  BASIS_LABELS,
  qualityMeta,
} from "@/lib/status";
import { NoAuditState } from "@/components/ui/NoAuditState";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { DemoResetButton } from "@/components/data/DemoResetButton";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Данные и допущения",
  description:
    "Качество данных, покрытие, пулы косвенных расходов, проверки и допущения активного аудита.",
};

const METHOD_NOTES: ReadonlyArray<{ title: string; text: string }> = [
  {
    title: "Три слоя прибыли",
    text: "Валовая прибыль = выручка нетто − себестоимость. Маржинальная = валовая − переменные расходы (упаковка, сборка, доставка, комиссии, обработка возвратов, прочие). Полная = маржинальная − распределённые постоянные расходы (хранение и постоянный ФОТ склада).",
  },
  {
    title: "Драйвер area_days",
    text: "Пул «Склад» распределяется пропорционально площади хранения × дням запаса. Если площадь не заполнена (storage_m2 ≤ 0), она оценивается по объёму: volume_l × avg_stock_qty × days_in_stock / 1000, а SKU помечается как «оценка».",
  },
  {
    title: "Драйвер pick_pack_min",
    text: "Пул складского персонала распределяется пропорционально минутам сборки и упаковки. Стоимость минуты берётся из параметров выгрузки.",
  },
  {
    title: "Нераспределённые расходы",
    text: "Пул с драйвером unallocated (административные, IT и прочие расходы периода) не распределяется на SKU и не уменьшает полную прибыль товара — он остаётся на уровне компании.",
  },
  {
    title: "Сценарии без прогноза спроса",
    text: "В сценариях «что если» цена, закупка и доставка меняют прибыль при прежних объёмах продаж. Исключение SKU не убирает постоянные пулы — они перераспределяются на оставшиеся товары, поэтому вывод SKU с положительным вкладом уменьшает прибыль.",
  },
];

function IssueCard({ issue }: { issue: QualityIssue }) {
  const warning = issue.severity === "warning";
  const Icon = warning ? TriangleAlert : Info;
  return (
    <li className="rounded-2xl border border-border bg-surface-2/50 p-4">
      <div className="flex items-start gap-3">
        <span
          className={cn(
            "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
            warning ? "bg-warning-bg text-warning-ink" : "bg-accent-soft text-accent-soft-ink",
          )}
          aria-hidden="true"
        >
          <Icon size={16} />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-extrabold leading-snug text-ink">{issue.title}</p>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">{issue.description}</p>
          {issue.skuIds.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="SKU, которых касается замечание">
              {issue.skuIds.map((code) => (
                <li key={code}>
                  <Link
                    href={`/app/products/${encodeURIComponent(code)}`}
                    className="inline-flex min-h-[30px] items-center rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-bold text-accent no-underline transition-colors hover:border-accent hover:bg-accent-soft"
                  >
                    {code}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </li>
  );
}

function PoolMobileCard({ pool }: { pool: CostPool }) {
  return (
    <li className="rounded-2xl border border-border bg-surface p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 break-words text-sm font-extrabold leading-snug text-ink">
          {pool.name}
        </p>
        <span className={cn("shrink-0", basisBadgeClass(pool.basis))}>
          {BASIS_LABELS[pool.basis]}
        </span>
      </div>
      <p className="mt-1.5 text-xs leading-relaxed text-muted">{pool.method}</p>
      <dl className="mt-3.5 grid grid-cols-2 gap-x-3 gap-y-3 border-t border-border pt-3.5 text-sm">
        <div className="min-w-0">
          <dt className="text-[0.64rem] font-bold uppercase tracking-[0.1em] text-muted">Сумма</dt>
          <dd className="mt-1 whitespace-nowrap font-extrabold text-ink num">
            {formatMoney(pool.amount)}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-[0.64rem] font-bold uppercase tracking-[0.1em] text-muted">
            Распределено
          </dt>
          <dd
            className="mt-1 font-extrabold num"
            style={{ color: pool.allocated === 0 ? "var(--muted)" : "var(--ink)" }}
          >
            {pool.allocated === 0 ? "не распределён" : formatMoney(pool.allocated)}
          </dd>
        </div>
        <div className="col-span-2 min-w-0">
          <dt className="text-[0.64rem] font-bold uppercase tracking-[0.1em] text-muted">
            Драйвер
          </dt>
          <dd className="mt-1 font-semibold text-ink">
            {pool.driverLabel}{" "}
            <span className="font-mono text-[0.68rem] font-normal text-muted">
              ({pool.driver})
            </span>
          </dd>
        </div>
      </dl>
    </li>
  );
}

export default async function DataPage() {
  const audit = await readCurrentAudit();

  if (!audit) {
    return (
      <NoAuditState
        eyebrow="Данные"
        description="Здесь появятся качество данных, покрытие, пулы косвенных расходов, проверки и допущения — как только будет активный аудит."
      />
    );
  }

  const { meta, summary, quality, pools, skus } = audit;
  const qMeta = qualityMeta(quality.status);
  const estimatedSkus = skus.filter((item) => item.qualityEstimated);
  const estimatedRevenue = estimatedSkus.reduce((sum, item) => sum + item.revenue, 0);
  const estimatedShare = summary.revenue > 0 ? estimatedRevenue / summary.revenue : 0;
  const passedChecks = quality.checks.filter((check) => check.status === "pass").length;
  const poolsTotal = summary.allocatedIndirect + summary.unallocatedIndirect;
  const allocatedShare = poolsTotal > 0 ? summary.allocatedIndirect / poolsTotal : 0;

  const qualitySummary =
    estimatedSkus.length > 0
      ? `Из ${skus.length} ${pluralRu(skus.length, "SKU", "SKU", "SKU")} ${estimatedSkus.length} ${pluralRu(estimatedSkus.length, "рассчитан", "рассчитаны", "рассчитаны")} по оценке — это ${formatPercent(estimatedShare, 0)} выручки. Остальные опираются на фактические драйверы.`
      : `Все ${skus.length} ${pluralRu(skus.length, "SKU", "SKU", "SKU")} рассчитаны по фактическим драйверам.`;

  return (
    <div className="container-page py-5 sm:py-8">
      <header className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 max-w-2xl">
          <span className="chip chip-accent">
            <Database size={14} aria-hidden="true" />
            Данные
          </span>
          <h1 className="mt-4 text-[2.05rem] leading-[1.04] text-ink sm:text-[2.7rem] lg:text-[3.1rem]">
            Откуда взялись <span className="text-accent">цифры</span>
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">
            Управленческая оценка: каждое допущение можно проверить и заменить фактом.
          </p>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            {meta.company} · {meta.period} ·{" "}
            {meta.source === "demo" ? "демо-набор" : "загруженные данные"} · дата расчёта{" "}
            {formatDateRu(meta.createdAt)} · методика v{meta.methodologyVersion}
          </p>
        </div>

        <div className="flex shrink-0 flex-col gap-2 min-[440px]:flex-row min-[440px]:flex-wrap lg:max-w-[430px] lg:justify-end">
          <a
            href="/template-dissonance.xlsx"
            download
            className="btn btn-outline max-sm:justify-center"
          >
            <Download size={16} aria-hidden="true" />
            Скачать шаблон Excel
          </a>
          <Link href="/app/import" className="btn btn-primary max-sm:justify-center">
            <Upload size={16} aria-hidden="true" />
            Загрузить свои данные
          </Link>
        </div>
      </header>

      {/* Качество данных */}
      <section
        aria-labelledby="quality-hero-title"
        className="hero-panel mt-6 grid gap-7 p-5 sm:p-8 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:items-center lg:gap-10 lg:p-10"
      >
        <div
          className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full opacity-30 blur-3xl"
          style={{ background: "var(--accent-gradient)" }}
          aria-hidden="true"
        />
        <div className="relative z-10 flex items-center gap-5">
          <ProgressRing
            value={quality.score}
            size={132}
            stroke={11}
            color={qMeta.color}
            display={String(quality.score)}
            suffix="/100"
            ariaLabel={`Оценка качества данных: ${quality.score} из 100`}
          />
          <div className="min-w-0">
            <p className="eyebrow">Качество данных</p>
            <h2
              id="quality-hero-title"
              className="mt-2 text-[1.65rem] leading-[1.08] text-ink sm:text-[1.95rem]"
            >
              {qMeta.label}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">{qMeta.description}</p>
          </div>
        </div>

        <div className="relative z-10 min-w-0">
          <p className="text-base leading-relaxed text-ink sm:text-[1.05rem]">{qualitySummary}</p>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Распределено {formatMoney(summary.allocatedIndirect)} из {formatMoney(poolsTotal)}{" "}
            постоянных расходов. Пройдено {passedChecks} из {quality.checks.length} проверок
            целостности.
          </p>

          <dl className="mt-5 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-border bg-surface/85 px-4 py-3">
              <dt className="text-[0.62rem] font-bold uppercase tracking-[0.12em] text-muted">
                Оценка драйверов
              </dt>
              <dd className="mt-1 text-lg font-extrabold leading-tight text-ink num">
                {estimatedSkus.length} SKU
              </dd>
              <dd className="text-xs font-semibold text-muted num">
                {formatPercent(estimatedShare, 0)} выручки
              </dd>
            </div>
            <div className="rounded-2xl border border-border bg-surface/85 px-4 py-3">
              <dt className="text-[0.62rem] font-bold uppercase tracking-[0.12em] text-muted">
                Распределено пулов
              </dt>
              <dd className="mt-1 text-lg font-extrabold leading-tight text-ink num">
                {formatPercent(allocatedShare, 0)}
              </dd>
              <dd className="text-xs font-semibold text-muted">
                {formatCompactMoney(summary.allocatedIndirect)} из{" "}
                {formatCompactMoney(poolsTotal)}
              </dd>
            </div>
            <div className="rounded-2xl border border-border bg-surface/85 px-4 py-3">
              <dt className="text-[0.62rem] font-bold uppercase tracking-[0.12em] text-muted">
                Проверки
              </dt>
              <dd className="mt-1 text-lg font-extrabold leading-tight text-ink num">
                {passedChecks} из {quality.checks.length}
              </dd>
              <dd className="text-xs font-semibold text-muted">пройдено</dd>
            </div>
          </dl>
        </div>
      </section>

      {/* Покрытие и проблемы */}
      <div className="mt-5 grid gap-4 lg:grid-cols-2 lg:gap-5">
        <section aria-labelledby="coverage-title" className="card min-w-0 p-5 sm:p-6">
          <p className="eyebrow">Покрытие</p>
          <h2 id="coverage-title" className="mt-2 text-[1.45rem] leading-tight text-ink sm:text-[1.65rem]">
            Насколько полны данные
          </h2>
          {quality.coverage.length === 0 ? (
            <p className="mt-4 text-sm leading-relaxed text-muted">Покрытие данных не рассчитано.</p>
          ) : (
            <ul className="mt-5 space-y-5">
              {quality.coverage.map((item) => {
                const share = Math.max(
                  0,
                  Math.min(1, Number.isFinite(item.value) ? item.value : 0),
                );
                return (
                  <li key={item.key}>
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-sm font-bold text-ink">{item.label}</span>
                      <span className="shrink-0 text-base font-extrabold text-ink num">
                        {formatPercent(item.value, 0)}
                      </span>
                    </div>
                    <div
                      className="mt-2 h-2 w-full overflow-hidden rounded-full bg-surface-2"
                      role="img"
                      aria-label={`${item.label}: ${formatPercent(item.value, 0)}`}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.round(share * 100)}%`,
                          background: share >= 0.85 ? "var(--accent)" : "var(--warning-ink)",
                        }}
                      />
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-muted">{item.detail}</p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="issues-title" className="card min-w-0 p-5 sm:p-6">
          <p className="eyebrow">Проблемы</p>
          <h2 id="issues-title" className="mt-2 text-[1.45rem] leading-tight text-ink sm:text-[1.65rem]">
            Что требует внимания
          </h2>
          {quality.issues.length === 0 ? (
            <div className="mt-5 flex items-start gap-3 rounded-2xl border border-border bg-success-bg/50 p-4">
              <span
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-success-bg text-success-ink"
                aria-hidden="true"
              >
                <ShieldCheck size={16} />
              </span>
              <div>
                <p className="text-sm font-extrabold text-ink">Критичных проблем не найдено</p>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  Данные прошли проверки целостности — явных пробелов и расхождений нет.
                </p>
              </div>
            </div>
          ) : (
            <ul className="mt-5 space-y-3">
              {quality.issues.map((issue) => (
                <IssueCard key={issue.title} issue={issue} />
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Пулы косвенных расходов */}
      <section aria-labelledby="pools-title" className="card mt-5 overflow-hidden">
        <div className="p-5 pb-0 sm:p-6 sm:pb-0">
          <p className="eyebrow">Постоянные расходы</p>
          <h2 id="pools-title" className="mt-2 text-[1.45rem] leading-tight text-ink sm:text-[1.65rem]">
            Пулы и драйверы распределения
          </h2>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
            Каждый распределяемый пул делится между SKU по своему драйверу. Нераспределённые пулы
            остаются на уровне компании.
          </p>
        </div>

        {pools.length === 0 ? (
          <p className="p-5 text-sm leading-relaxed text-muted sm:p-6">
            Пулов косвенных расходов нет — распределение не требуется.
          </p>
        ) : (
          <>
            {/* Desktop: таблица */}
            <div className="mt-4 hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[960px] border-collapse text-left text-sm">
                <caption className="sr-only">
                  Пулы косвенных расходов: сумма, драйвер, метод, база и распределённая сумма
                </caption>
                <thead>
                  <tr className="border-y border-border bg-surface-2/70 text-[0.68rem] font-bold uppercase tracking-[0.08em] text-muted">
                    <th scope="col" className="px-6 py-3.5 font-bold">
                      Пул и метод
                    </th>
                    <th scope="col" className="px-3 py-3.5 text-right font-bold">
                      Сумма
                    </th>
                    <th scope="col" className="px-3 py-3.5 font-bold">
                      Драйвер
                    </th>
                    <th scope="col" className="px-3 py-3.5 font-bold">
                      База
                    </th>
                    <th scope="col" className="px-6 py-3.5 text-right font-bold">
                      Распределено
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {pools.map((pool) => (
                    <tr key={pool.id} className="border-b border-border last:border-b-0">
                      <td className="px-6 py-4 align-top">
                        <p className="font-bold leading-snug text-ink">{pool.name}</p>
                        <p className="mt-1 max-w-[420px] text-xs leading-relaxed text-muted">
                          {pool.method}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-3 py-4 text-right align-top font-bold text-ink num">
                        {formatMoney(pool.amount)}
                      </td>
                      <td className="px-3 py-4 align-top">
                        <p className="font-semibold leading-snug text-ink">{pool.driverLabel}</p>
                        <p className="mt-0.5 font-mono text-[0.68rem] text-muted">{pool.driver}</p>
                      </td>
                      <td className="whitespace-nowrap px-3 py-4 align-top">
                        <span className={basisBadgeClass(pool.basis)}>
                          {BASIS_LABELS[pool.basis]}
                        </span>
                      </td>
                      <td
                        className="whitespace-nowrap px-6 py-4 text-right align-top font-extrabold num"
                        style={{ color: pool.allocated === 0 ? "var(--muted)" : "var(--ink)" }}
                      >
                        {pool.allocated === 0 ? "не распределён" : formatMoney(pool.allocated)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile: карточки */}
            <ul className="mt-4 grid gap-3 p-3 sm:grid-cols-2 sm:p-4 lg:hidden">
              {pools.map((pool) => (
                <PoolMobileCard key={pool.id} pool={pool} />
              ))}
            </ul>

            <div className="flex flex-col gap-2 border-t border-border bg-surface-2/40 px-5 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
              <p className="text-sm text-muted">
                Распределено{" "}
                <span className="font-extrabold text-ink num">
                  {formatMoney(summary.allocatedIndirect)}
                </span>{" "}
                · не распределено{" "}
                <span className="font-extrabold text-ink num">
                  {formatMoney(summary.unallocatedIndirect)}
                </span>
              </p>
              <p className="text-xs leading-relaxed text-muted lg:max-w-[430px] lg:text-right">
                Нераспределённые расходы остаются на уровне компании и не уменьшают полную прибыль
                SKU.
              </p>
            </div>
          </>
        )}
      </section>

      {/* Проверки */}
      <section aria-labelledby="checks-title" className="card mt-5 p-5 sm:p-6">
        <p className="eyebrow">Проверки</p>
        <h2 id="checks-title" className="mt-2 text-[1.45rem] leading-tight text-ink sm:text-[1.65rem]">
          Целостность расчёта
        </h2>
        {quality.checks.length === 0 ? (
          <p className="mt-4 text-sm leading-relaxed text-muted">Проверки не выполнялись.</p>
        ) : (
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {quality.checks.map((check) => {
              const pass = check.status === "pass";
              const Icon = pass ? CircleCheck : TriangleAlert;
              return (
                <li
                  key={check.name}
                  className="flex items-start gap-3 rounded-2xl border border-border bg-surface-2/40 p-4"
                >
                  <span
                    className={cn(
                      "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
                      pass ? "bg-success-bg text-success-ink" : "bg-warning-bg text-warning-ink",
                    )}
                    aria-hidden="true"
                  >
                    <Icon size={17} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold leading-snug text-ink">
                      {check.name}
                      <span className="sr-only">
                        {pass ? " — проверка пройдена" : " — есть предупреждение"}
                      </span>
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-muted">{check.detail}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Допущения и методика */}
      <section aria-labelledby="assumptions-title" className="mt-10 sm:mt-14">
        <SectionHeading
          id="assumptions-title"
          eyebrow="Допущения и методика"
          title="Что мы допускаем"
          description="Допущения из расчёта и базовая методика. Их можно проверить и заменить фактами в своей выгрузке."
        />

        {quality.assumptions.length > 0 && (
          <div className="mt-5 grid gap-3 sm:grid-cols-2 sm:gap-4">
            {quality.assumptions.map((assumption) => (
              <article key={assumption.title} className="card min-w-0 p-5">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="min-w-0 text-base font-extrabold leading-snug text-ink">
                    {assumption.title}
                  </h3>
                  <span className={cn("shrink-0", basisBadgeClass(assumption.basis))}>
                    {BASIS_LABELS[assumption.basis]}
                  </span>
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-muted">
                  {assumption.description}
                </p>
              </article>
            ))}
          </div>
        )}

        <div className="card mt-4 p-5 sm:p-6">
          <h3 className="text-base font-extrabold text-ink sm:text-lg">Как считается прибыль</h3>
          <ol className="mt-4 space-y-4">
            {METHOD_NOTES.map((note, index) => (
              <li key={note.title} className="flex items-start gap-3.5">
                <span
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-extrabold text-accent-soft-ink num"
                  aria-hidden="true"
                >
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-ink">{note.title}</p>
                  <p className="mt-1 text-sm leading-relaxed text-muted">{note.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Управление данными */}
      <section
        aria-labelledby="reset-title"
        className="card mt-5 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:gap-8 sm:p-6"
      >
        <div className="min-w-0 max-w-2xl flex-1">
          <h2 id="reset-title" className="text-[1.15rem] font-extrabold text-ink">
            Вернуть демо-набор
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">
            Сбросит активный аудит к демо-набору «ООО «Вектор», III квартал 2026»: 36 SKU оптовой
            компании. Текущие данные будут заменены.
          </p>
        </div>
        <DemoResetButton />
      </section>
    </div>
  );
}
