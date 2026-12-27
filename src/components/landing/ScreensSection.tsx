import Link from "next/link";
import {
  ArrowUpRight,
  FileText,
  LayoutDashboard,
  Package,
  SlidersHorizontal,
  type LucideIcon,
} from "lucide-react";
import { SectionHeading } from "@/components/ui/SectionHeading";

type ScreenKey = "overview" | "products" | "scenarios" | "report";

interface ScreenCard {
  key: ScreenKey;
  title: string;
  text: string;
  linkLabel: string;
  icon: LucideIcon;
  href: string;
}

const SCREENS: readonly ScreenCard[] = [
  {
    key: "overview",
    title: "Обзор",
    text: "Прибыль после склада, полнота данных, три первых действия и карта прибыльности всего ассортимента.",
    linkLabel: "Открыть обзор",
    icon: LayoutDashboard,
    href: "/app",
  },
  {
    key: "products",
    title: "Товары",
    text: "Все товары с поиском, фильтрами и сортировкой по прибыли после склада. Видно, кто кормит, а кто кормится.",
    linkLabel: "К товарам",
    icon: Package,
    href: "/app/products",
  },
  {
    key: "scenarios",
    title: "Сценарии",
    text: "Цена, закупка, доставка и исключение товаров. Эффект на прибыль — сразу, при неизменном спросе.",
    linkLabel: "Попробовать сценарий",
    icon: SlidersHorizontal,
    href: "/app/scenarios",
  },
  {
    key: "report",
    title: "Отчёт",
    text: "Готовый отчёт для собственника: резюме, путь от выручки до прибыли, проблемные товары, план действий и то, как мы считаем. Печать в PDF.",
    linkLabel: "Посмотреть отчёт",
    icon: FileText,
    href: "/app/report",
  },
];

function BarChartPreview() {
  const bars = [38, 52, 30, 68, 44, 84, 58];
  return (
    <div className="mini-frame">
      <div className="flex items-center justify-between gap-2">
        <div className="space-y-1.5">
          <div className="h-2 w-20 rounded-full bg-accent/70" />
          <div className="h-2 w-12 rounded-full bg-ink/15" />
        </div>
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white text-[0.62rem] font-extrabold text-ink shadow-sm">
          90%
        </span>
      </div>
      <div className="mt-3 flex h-[46px] items-end gap-1.5">
        {bars.map((height, index) => (
          <span
            key={index}
            className="flex-1 rounded-t-[4px]"
            style={{
              height: `${height}%`,
              background: index === 5 ? "var(--accent)" : "#c7dbff",
            }}
          />
        ))}
      </div>
    </div>
  );
}

function ProductRowsPreview() {
  const rows = [
    { code: "VEC-001", color: "#2563EB", value: "+4,13 млн ₽", tone: "text-success-ink" },
    { code: "VEC-022", color: "#E11D48", value: "−495 тыс. ₽", tone: "text-danger" },
    { code: "VEC-007", color: "#D97706", value: "2,9% прибыльности", tone: "text-ink" },
  ];
  return (
    <div className="mini-frame space-y-2">
      {rows.map((row) => (
        <div
          key={row.code}
          className="flex items-center justify-between gap-2 rounded-lg bg-white/85 px-2.5 py-2 text-[0.66rem] font-bold"
        >
          <span className="flex items-center gap-1.5 text-ink">
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ background: row.color }}
              aria-hidden="true"
            />
            {row.code}
          </span>
          <span className={`num ${row.tone}`}>{row.value}</span>
        </div>
      ))}
    </div>
  );
}

function ScenarioPreview() {
  return (
    <div className="mini-frame">
      <div className="flex items-center justify-between text-[0.66rem] font-bold">
        <span className="text-muted">Цена</span>
        <span className="text-ink">+5%</span>
      </div>
      <div className="relative mt-2.5 h-1.5 rounded-full bg-white">
        <div className="absolute inset-y-0 left-0 w-[58%] rounded-full bg-accent" />
        <span className="absolute left-[58%] top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-accent bg-white" />
      </div>
      <div className="mt-3.5 flex items-center justify-between gap-2 rounded-xl bg-white/85 px-3 py-2">
        <span className="text-[0.64rem] font-bold text-muted">Δ прибыли после склада</span>
        <span className="whitespace-nowrap text-[0.8rem] font-extrabold text-success-ink num">
          +6,42 млн ₽
        </span>
      </div>
      <p className="mt-2 text-[0.62rem] font-semibold text-muted">Спрос не меняется</p>
    </div>
  );
}

function ReportPreview() {
  return (
    <div className="mini-frame">
      <div className="mx-auto w-[86%] rounded-xl border border-border bg-white p-3 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div className="h-2 w-20 rounded-full bg-ink/70" />
          <span className="rounded-full bg-accent-soft px-1.5 py-0.5 text-[0.55rem] font-extrabold text-accent-soft-ink">
            PDF
          </span>
        </div>
        <div className="mt-2.5 space-y-1.5">
          {[100, 86, 92, 70, 80].map((width, index) => (
            <div
              key={index}
              className="h-1.5 rounded-full"
              style={{ width: `${width}%`, background: index === 1 ? "var(--accent)" : "#e4e7ec" }}
            />
          ))}
        </div>
        <div className="mt-2.5 flex gap-1.5">
          {[46, 30, 24].map((width, index) => (
            <div
              key={index}
              className="h-5 rounded-md"
              style={{ width: `${width}%`, background: index === 0 ? "#dbeafe" : "#f1f3f6" }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function ScreenPreview({ kind }: { kind: ScreenKey }) {
  switch (kind) {
    case "overview":
      return <BarChartPreview />;
    case "products":
      return <ProductRowsPreview />;
    case "scenarios":
      return <ScenarioPreview />;
    case "report":
      return <ReportPreview />;
  }
}

/** Секция «Что увидите внутри»: четыре карточки-превью экранов продукта. */
export function ScreensSection() {
  return (
    <section id="inside" className="container-page mt-16 sm:mt-24" aria-labelledby="inside-title">
      <SectionHeading
        id="inside-title"
        eyebrow="Внутри продукта"
        title="Что увидите внутри"
        description="Четыре экрана, которые ведут от вопроса «где деньги?» к конкретному решению по каждому товару."
      />

      <div className="mt-7 grid gap-4 sm:grid-cols-2 sm:mt-9 xl:grid-cols-4">
        {SCREENS.map((screen) => {
          const Icon = screen.icon;
          return (
            <article
              key={screen.key}
              className="card card-hover relative flex min-w-0 flex-col p-5"
            >
              <ScreenPreview kind={screen.key} />
              <div className="mt-4 flex items-center gap-2">
                <span
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-accent-soft text-accent-soft-ink"
                  aria-hidden="true"
                >
                  <Icon size={16} />
                </span>
                <h3 className="text-lg text-ink">
                  <Link
                    href={screen.href}
                    className="text-ink no-underline after:absolute after:inset-0 after:rounded-[24px] after:content-['']"
                  >
                    {screen.title}
                  </Link>
                </h3>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-muted">{screen.text}</p>
              <p className="mt-4 flex items-center gap-1.5 text-sm font-bold text-accent">
                {screen.linkLabel}
                <ArrowUpRight size={15} aria-hidden="true" />
              </p>
            </article>
          );
        })}
      </div>
    </section>
  );
}
