import Link from "next/link";
import { ArrowRight, Check, Sparkles } from "lucide-react";

const INCLUDED = [
  "Аудит до 2 000 SKU по выгрузке из 1С",
  "Распределение склада, сборки и доставки по драйверам",
  "Карта прибыльности, топ-проблем и план из 3 действий",
  "Отчёт для собственника и встреча-разбор результатов",
];

const TIMELINE = [
  { week: "Неделя 1", text: "Собираем выгрузку и проверяем данные" },
  { week: "Неделя 2", text: "Считаем полную прибыль и строим карту" },
  { week: "Неделя 3", text: "Сценарии, отчёт и разбор с собственником" },
];

/** Оффер пилота: 49 000 ₽, 3 недели, состав работ и CTA. */
export function OfferSection() {
  return (
    <section id="offer" className="container-page mt-16 sm:mt-24" aria-labelledby="offer-title">
      <div
        className="relative overflow-hidden rounded-[32px] px-5 py-8 text-white sm:px-10 sm:py-12 lg:px-14 lg:py-14"
        style={{ background: "linear-gradient(135deg, #101114 0%, #151b2e 55%, #1c2a4d 100%)" }}
      >
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full opacity-30 blur-3xl"
          style={{ background: "var(--accent-gradient)" }}
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-32 left-1/4 h-72 w-72 rounded-full bg-[#2563eb] opacity-20 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative z-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)] lg:items-center lg:gap-12">
          <div className="min-w-0">
            <span className="chip bg-white/10 text-[#dbe6ff]">
              <Sparkles size={14} aria-hidden="true" />
              Пилот · 3 недели
            </span>
            <h2
              id="offer-title"
              className="mt-4 text-3xl leading-[1.06] text-white sm:text-4xl lg:text-[2.75rem]"
            >
              Пилот «Где деньги в ассортименте»
            </h2>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-[#b9c2d6]">
              За три недели разложим вашу выручку на себестоимость, логистику, склад и сборку — и
              покажем, какие SKU приносят полную прибыль, а какие её съедают.
            </p>

            <ul className="mt-6 grid gap-3 text-sm text-[#e6ebf5] sm:grid-cols-2">
              {INCLUDED.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <span
                    className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent text-white"
                    aria-hidden="true"
                  >
                    <Check size={12} strokeWidth={3} />
                  </span>
                  <span className="leading-relaxed">{item}</span>
                </li>
              ))}
            </ul>

            <div className="mt-7 flex flex-col gap-3 min-[440px]:flex-row min-[440px]:flex-wrap">
              <Link href="/app" className="btn btn-primary btn-lg">
                Открыть демо-аудит
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <Link href="/app/import" className="btn btn-outline-light btn-lg">
                Загрузить выгрузку
              </Link>
            </div>
          </div>

          <div className="rounded-[28px] border border-white/10 bg-white/[0.06] p-6 backdrop-blur-sm sm:p-7">
            <p className="text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[#9fb4e0]">
              Стоимость пилота
            </p>
            <div className="mt-2 flex flex-wrap items-end gap-x-3 gap-y-1">
              <span className="text-[2.6rem] font-extrabold leading-none tracking-[-0.04em] text-white num sm:text-[3rem]">
                49 000 ₽
              </span>
              <span className="pb-1 text-sm font-semibold text-[#b9c2d6]">· 3 недели</span>
            </div>

            <ol className="mt-6 space-y-4 border-t border-white/10 pt-5">
              {TIMELINE.map((step, index) => (
                <li key={step.week} className="flex items-start gap-3">
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-extrabold text-[#9fb4e0] num">
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white">{step.week}</p>
                    <p className="mt-0.5 text-sm leading-relaxed text-[#b9c2d6]">{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>

            <p className="mt-6 border-t border-white/10 pt-4 text-xs leading-relaxed text-[#9aa6bf]">
              Управленческая оценка, не бухгалтерская отчётность. 1С остаётся вашей системой — мы
              работаем с выгрузкой по шаблону.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
