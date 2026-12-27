import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Database,
  Download,
  FileSpreadsheet,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { readCurrentAudit } from "@/lib/audit-store";
import { formatDateRu, pluralRu } from "@/lib/format";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { DemoResetButton } from "@/components/data/DemoResetButton";
import { ImportForm } from "@/components/import/ImportForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Загрузка данных",
  description:
    "Загрузите выгрузку из 1С в Excel по шаблону «Диссонанс Analytics»: один файл — и видно, какие товары зарабатывают после закупки, склада, сборки, доставки и возвратов.",
};

const CODE_CLASS =
  "rounded-md bg-surface-2 px-1.5 py-0.5 font-mono text-[0.78rem] font-semibold text-ink";

export default async function ImportPage() {
  const audit = await readCurrentAudit();

  return (
    <div className="container-page py-4 sm:py-6">
      <Link
        href="/app"
        className="-ml-2 inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-2 text-sm font-bold text-muted no-underline transition-colors hover:text-ink"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        К обзору
      </Link>

      {/* Hero */}
      <section
        aria-labelledby="import-title"
        className="hero-panel mt-2 px-5 py-7 sm:px-8 sm:py-9 lg:px-10 lg:py-10"
      >
        <div
          className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full opacity-35 blur-3xl"
          style={{ background: "var(--accent-gradient)" }}
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-28 left-1/3 h-64 w-64 rounded-full bg-[#dbeafe] opacity-60 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative z-10 max-w-3xl">
          <span className="chip chip-accent">
            <Database size={14} aria-hidden="true" />
            Данные
          </span>
          <h1
            id="import-title"
            className="mt-4 text-[clamp(1.9rem,5.2vw,3rem)] leading-[1.04] text-ink"
          >
            Загрузите свои <span className="text-accent">данные</span>
          </h1>
          <p className="mt-3.5 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
            Один Excel-файл — и видно, какие товары зарабатывают после закупки, склада, сборки,
            доставки и возвратов. 1С остаётся вашей системой.
          </p>
          {audit && (
            <p className="mt-4 inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-full border border-border bg-surface/85 px-3.5 py-1.5 text-xs font-semibold leading-snug text-muted">
              <span className="dot bg-success" aria-hidden="true" />
              <span className="min-w-0 break-words">
                Сейчас открыт:{" "}
                <span className="font-extrabold text-ink">{audit.meta.company}</span> ·{" "}
                {audit.meta.period}
              </span>
            </p>
          )}
        </div>
      </section>

      {/* Загрузка + текущий расчёт и приватность */}
      <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)] lg:items-start lg:gap-5">
        <ImportForm />

        <div className="flex min-w-0 flex-col gap-4">
          <section className="card min-w-0 p-5 sm:p-6" aria-labelledby="current-audit-title">
            {audit ? (
              <>
                <p className="eyebrow">Сейчас открыт</p>
                <h2
                  id="current-audit-title"
                  className="mt-2 text-[1.4rem] leading-tight text-ink"
                >
                  Уже есть данные?
                </h2>
                <dl className="mt-4 grid gap-3 text-sm">
                  <div className="min-w-0">
                    <dt className="text-[0.64rem] font-bold uppercase tracking-[0.1em] text-muted">
                      Компания
                    </dt>
                    <dd className="mt-0.5 break-words font-extrabold text-ink">
                      {audit.meta.company}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-[0.64rem] font-bold uppercase tracking-[0.1em] text-muted">
                      Период
                    </dt>
                    <dd className="mt-0.5 font-semibold text-ink">{audit.meta.period}</dd>
                  </div>
                </dl>
                <p className="mt-3 text-xs leading-relaxed text-muted">
                  {audit.meta.skuCount}{" "}
                  {pluralRu(audit.meta.skuCount, "товар", "товара", "товаров")} ·{" "}
                  {audit.meta.source === "demo" ? "демо-набор" : "ваша выгрузка"} · полнота данных{" "}
                  {audit.quality.score} из 100 · расчёт от {formatDateRu(audit.meta.createdAt)}
                </p>
                <div className="mt-4 flex flex-col gap-2">
                  <Link href="/app" className="btn btn-primary w-full">
                    Открыть обзор
                    <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                  <DemoResetButton redirectTo="/app" buttonClassName="btn btn-outline w-full" />
                </div>
                <p className="mt-3 text-xs leading-relaxed text-muted">
                  Новая загрузка заменит текущий расчёт. Демо-набор можно вернуть в любой момент.
                </p>
              </>
            ) : (
              <>
                <p className="eyebrow">Демо-набор</p>
                <h2
                  id="current-audit-title"
                  className="mt-2 text-[1.4rem] leading-tight text-ink"
                >
                  Пока нет активного расчёта
                </h2>
                <p className="mt-2.5 text-sm leading-relaxed text-muted">
                  Загрузите свои данные или откройте демо-расчёт «ООО «Вектор», III квартал 2026»:
                  36 товаров оптовой компании, чтобы посмотреть, как работает «Диссонанс Analytics».
                </p>
                <div className="mt-4">
                  <DemoResetButton
                    label="Открыть демо-расчёт"
                    loadingLabel="Готовим демо-расчёт…"
                    redirectTo="/app"
                    buttonClassName="btn btn-primary w-full"
                  />
                </div>
                <p className="mt-3 text-xs leading-relaxed text-muted">
                  Демо можно заменить своей выгрузкой в любой момент.
                </p>
              </>
            )}
          </section>

          <section className="card min-w-0 p-5 sm:p-6" aria-labelledby="privacy-title">
            <div className="flex items-start gap-3">
              <span
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-success-bg text-success-ink"
                aria-hidden="true"
              >
                <ShieldCheck size={21} />
              </span>
              <div className="min-w-0">
                <h2 id="privacy-title" className="text-base font-extrabold text-ink sm:text-[1.05rem]">
                  Файл остаётся у вас
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">
                  Файл используется только для расчёта на этом компьютере и удаляется после
                  обработки. Мы не отправляем его во внешние сервисы.
                </p>
              </div>
            </div>
            <Link
              href="/app/data"
              className="mt-2 inline-flex min-h-[44px] items-center gap-1.5 text-sm font-bold text-accent no-underline hover:underline"
            >
              Откуда взялись цифры
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </section>
        </div>
      </div>

      {/* Как это работает */}
      <section aria-labelledby="how-title" className="mt-10 sm:mt-14">
        <SectionHeading
          id="how-title"
          eyebrow="Как это работает"
          title="Три шага до расчёта"
          description="Шаблон уже заполнен примерами — замените их своими данными из 1С или учётной системы. Настраивать и программировать ничего не нужно."
        />

        <ol className="mt-5 grid gap-4 md:grid-cols-3">
          <li className="card flex min-w-0 flex-col p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <span
                className="inline-flex h-11 w-11 items-center justify-center rounded-[14px] bg-accent-soft text-accent-soft-ink"
                aria-hidden="true"
              >
                <Download size={21} />
              </span>
              <span className="text-xs font-extrabold tracking-[0.14em] text-muted num" aria-hidden="true">
                01
              </span>
            </div>
            <h3 className="mt-4 text-lg font-extrabold text-ink">Скачайте шаблон</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Внутри листы «Инструкция», «Параметры», «Продажи» и «Расходы» с примерами строк.
              Лист «Инструкция» подскажет, что вписывать в каждую колонку.
            </p>
            <div className="mt-auto pt-5">
              <a href="/template-dissonance.xlsx" download className="btn btn-dark max-sm:w-full">
                <Download size={16} aria-hidden="true" />
                Скачать шаблон Excel
              </a>
            </div>
          </li>

          <li className="card flex min-w-0 flex-col p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <span
                className="inline-flex h-11 w-11 items-center justify-center rounded-[14px] bg-accent-soft text-accent-soft-ink"
                aria-hidden="true"
              >
                <FileSpreadsheet size={21} />
              </span>
              <span className="text-xs font-extrabold tracking-[0.14em] text-muted num" aria-hidden="true">
                02
              </span>
            </div>
            <h3 className="mt-4 text-lg font-extrabold text-ink">Заполните три листа</h3>
            <ul className="mt-2 space-y-2 text-sm leading-relaxed text-muted">
              <li>
                <strong className="font-bold text-ink">Один товар — одна строка</strong> на листе
                «Продажи». Суммы — без НДС, в рублях.
              </li>
              <li>
                <code className={CODE_CLASS}>cogs_total</code> — закупка нетто проданных товаров
                (себестоимость после возвратов).
              </li>
              <li>
                <code className={CODE_CLASS}>area_days</code> и{" "}
                <code className={CODE_CLASS}>pick_pack_min</code> — показатели, по которым
                распределяются расходы склада и сборки; группы расходов задаются на листе «Расходы».
              </li>
            </ul>
          </li>

          <li className="card flex min-w-0 flex-col p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <span
                className="inline-flex h-11 w-11 items-center justify-center rounded-[14px] bg-accent-soft text-accent-soft-ink"
                aria-hidden="true"
              >
                <Upload size={21} />
              </span>
              <span className="text-xs font-extrabold tracking-[0.14em] text-muted num" aria-hidden="true">
                03
              </span>
            </div>
            <h3 className="mt-4 text-lg font-extrabold text-ink">Загрузите файл</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Перетащите .xlsx в зону загрузки или выберите на компьютере. Расчёт займёт несколько
              секунд. Если в файле ошибка, мы покажем, где именно, и сохраним текущий расчёт.
            </p>
            <div className="mt-auto pt-5">
              <a href="#upload" className="btn btn-soft max-sm:w-full">
                <ArrowUp size={16} aria-hidden="true" />
                К загрузке
              </a>
            </div>
          </li>
        </ol>
      </section>
    </div>
  );
}
