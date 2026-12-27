import { ArrowRight, Layers, Route, SlidersHorizontal } from "lucide-react";
import type { LandingSnapshot } from "@/lib/audit-view";
import { formatCompactMoney, formatPercent } from "@/lib/format";
import { SectionHeading } from "@/components/ui/SectionHeading";

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

/** Секция «Почему выручка не равна прибыли»: три карточки-боли с мини-визуализациями. */
export function WhySection({ snapshot }: { snapshot: LandingSnapshot }) {
  const s = snapshot;
  const gross = Math.max(0, s.grossMargin);
  const margins = [
    {
      label: "Прибыль после закупки",
      hint: "после закупки",
      value: s.grossMargin,
      width: clampPercent(gross > 0 ? (s.grossMargin / gross) * 100 : 0),
      strong: false,
    },
    {
      label: "После доставки и сборки",
      hint: "после доставки, сборки и возвратов",
      value: s.contributionMargin,
      width: clampPercent(gross > 0 ? (s.contributionMargin / gross) * 100 : 0),
      strong: false,
    },
    {
      label: "После склада и зарплат",
      hint: "после аренды склада и постоянных зарплат",
      value: s.fullMargin,
      width: clampPercent(gross > 0 ? (s.fullMargin / gross) * 100 : 0),
      strong: true,
    },
  ];
  const scenarioEffect = Math.round(s.revenue * 0.05);

  return (
    <section id="how" className="container-page mt-16 sm:mt-24" aria-labelledby="why-title">
      <SectionHeading
        id="why-title"
        eyebrow="Зачем это нужно"
        title="Почему выручка не равна прибыли"
        description="В отчёте о продажах прибыльными выглядят почти все товары. Пока в расчёт не попадут склад, сборка, доставка и возвраты."
      />

      <div className="mt-7 grid gap-4 sm:mt-9 md:grid-cols-3">
        <article className="card card-hover flex min-w-0 flex-col p-5 sm:p-6">
          <span
            className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-accent-soft text-accent-soft-ink"
            aria-hidden="true"
          >
            <Layers size={21} />
          </span>
          <h3 className="mt-4 text-xl text-ink">Три слоя прибыли</h3>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Прибыль после закупки показывает, что осталось после закупки товара. После доставки и
            сборки — что осталось после доставки, сборки и возвратов. После склада и зарплат — что
            осталось после аренды склада и постоянных зарплат. Решения принимают по прибыли после
            склада.
          </p>
          <div className="mt-5 space-y-3 rounded-2xl bg-surface-2 p-4">
            {margins.map((margin, index) => (
              <div key={margin.label}>
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span
                    className={
                      margin.strong ? "font-bold text-ink" : "font-semibold text-muted"
                    }
                  >
                    {margin.label}
                  </span>
                  <span
                    className={
                      margin.strong
                        ? "font-extrabold text-ink num"
                        : "font-bold text-ink num"
                    }
                  >
                    {formatPercent(margin.value)}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${margin.width}%`,
                      background: "var(--accent)",
                      opacity: 1 - index * 0.24,
                    }}
                  />
                </div>
              </div>
            ))}
            <p className="pt-1 text-[0.7rem] leading-snug text-muted">
              Ширина полосы — относительно прибыли после закупки, чтобы слои было видно рядом.
            </p>
          </div>
        </article>

        <article className="card card-hover flex min-w-0 flex-col p-5 sm:p-6">
          <span
            className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-accent-soft text-accent-soft-ink"
            aria-hidden="true"
          >
            <Route size={21} />
          </span>
          <h3 className="mt-4 text-xl text-ink">Расходы — по реальным причинам, а не по среднему проценту</h3>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Склад делим по площади и дням хранения, зарплаты сборщиков — по минутам сборки, доставку
            — по заказам. Поэтому у лежалого товара прибыль после склада тает, даже когда цена
            выглядит красиво.
          </p>
          <ul className="mt-5 space-y-2.5 rounded-2xl bg-surface-2 p-4">
            {s.drivers.map((driver) => (
              <li key={driver.label} className="flex items-center justify-between gap-3 text-xs">
                <span className="flex min-w-0 items-center gap-2 font-semibold text-ink">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                  <span className="truncate">{driver.label}</span>
                </span>
                {driver.amount !== null && (
                  <span className="shrink-0 font-bold text-ink num">
                    {formatCompactMoney(driver.amount)}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </article>

        <article className="card card-hover flex min-w-0 flex-col p-5 sm:p-6">
          <span
            className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-accent-soft text-accent-soft-ink"
            aria-hidden="true"
          >
            <SlidersHorizontal size={21} />
          </span>
          <h3 className="mt-4 text-xl text-ink">Сценарий → решение</h3>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Что если поднять цену на 5% или вывести убыточный товар? Сценарий показывает эффект на
            прибыль после склада и после переменных расходов до решения, а не после отчётного
            периода.
          </p>
          <div className="mt-5 rounded-2xl bg-surface-2 p-4">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="chip bg-white font-semibold">Цена +5%</span>
              <ArrowRight size={15} className="shrink-0 text-muted" aria-hidden="true" />
              <span className="font-extrabold text-success-ink num">
                {formatCompactMoney(scenarioEffect, { sign: true })}
              </span>
            </div>
            <div className="relative mt-4 h-1.5 rounded-full bg-white">
              <div className="absolute inset-y-0 left-0 w-[62%] rounded-full bg-accent" />
              <span className="absolute left-[62%] top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-accent bg-white shadow-sm" />
            </div>
            <p className="mt-3 text-[0.7rem] leading-snug text-muted">
              Пример: +5% к цене при неизменном спросе. Спрос принят неизменным — это не прогноз.
            </p>
          </div>
        </article>
      </div>
    </section>
  );
}
