import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight, Store, Tag } from "lucide-react";
import { readCurrentAudit } from "@/lib/audit-store";
import type { Sku } from "@/lib/audit-types";
import { cn } from "@/lib/cn";
import {
  formatMoney,
  formatNumber,
  formatPercent,
  formatUnitPrice,
} from "@/lib/format";
import { NoAuditState } from "@/components/ui/NoAuditState";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ProfitWaterfall } from "@/components/sku/ProfitWaterfall";
import { SkuDrivers } from "@/components/sku/SkuDrivers";
import { SkuActionCard } from "@/components/sku/SkuActionCard";
import { SkuWhatIf } from "@/components/sku/SkuWhatIf";
import { BasisDetails } from "@/components/sku/BasisDetails";

interface SkuPageProps {
  params: Promise<{ sku: string }>;
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** Next может отдать параметр уже декодированным — пробуем оба варианта. */
function findSku(skus: Sku[], raw: string): Sku | null {
  const direct = skus.find((item) => item.sku === raw);
  if (direct) return direct;
  const decoded = safeDecode(raw);
  if (decoded === raw) return null;
  return skus.find((item) => item.sku === decoded) ?? null;
}

export async function generateMetadata({ params }: SkuPageProps): Promise<Metadata> {
  const { sku: raw } = await params;
  const audit = await readCurrentAudit();
  const found = audit ? findSku(audit.skus, raw) : null;
  return {
    title: found ? `${found.sku} · ${found.name}` : "Товар не найден",
    description: found
      ? `Прибыль после склада, прибыльность, цена без убытка и сценарий «что если» для ${found.sku}.`
      : undefined,
  };
}

export default async function SkuPage({ params }: SkuPageProps) {
  const { sku: raw } = await params;
  const audit = await readCurrentAudit();

  if (!audit) {
    return (
      <NoAuditState
        eyebrow="Карточка товара"
        description="Загрузите выгрузку из 1С по шаблону или откройте демо-расчёт — здесь появятся прибыль после склада, шаги от выручки до прибыли и сценарий «что если» по каждому товару."
      />
    );
  }

  const sku = findSku(audit.skus, raw);
  if (!sku) notFound();

  const marginColor =
    sku.fullMargin < 0
      ? "var(--danger)"
      : sku.fullMargin >= 0.15
        ? "var(--success-ink)"
        : "var(--ink)";
  const cushion = sku.unitPrice > 0 ? 1 - sku.breakevenPrice / sku.unitPrice : 0;
  const priceBadge =
    sku.priceLiftToBreakeven > 0
      ? { label: `Нужно +${formatPercent(sku.priceLiftToBreakeven)} к цене`, className: "badge badge-warning" }
      : cushion > 0
        ? { label: `Запас ${formatPercent(cushion)} до безубыточности`, className: "badge badge-success" }
        : { label: "Цена на уровне безубыточности", className: "badge badge-neutral" };

  return (
    <div className="container-page py-5 sm:py-8">
      <Link
        href="/app/products"
        className="inline-flex items-center gap-1.5 rounded-full text-sm font-semibold text-muted no-underline transition-colors hover:text-ink"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        Все товары
      </Link>

      <header className="mt-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="chip chip-accent">
            <Tag size={13} aria-hidden="true" />
            {sku.sku}
          </span>
          <StatusBadge status={sku.status} label={sku.statusLabel} />
          <span className="chip chip-outline">{sku.category}</span>
          <span className="chip chip-outline">
            <Store size={13} aria-hidden="true" />
            {sku.channel}
          </span>
          {sku.qualityEstimated && <span className="badge badge-warning">Есть оценка показателей</span>}
        </div>

        <h1 className="mt-4 max-w-4xl text-[1.9rem] leading-[1.06] text-ink sm:text-[2.5rem] lg:text-[2.85rem]">
          {sku.name}
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted sm:text-base">
          Продано {formatNumber(sku.qtySold)} шт · возвраты {formatPercent(sku.returnRate)} · доля
          выручки компании {formatPercent(sku.revenueShare)} · выручка нетто{" "}
          {formatMoney(sku.revenue)}
        </p>
      </header>

      <section
        aria-label="Ключевые метрики товара"
        className="mt-6 grid gap-3 sm:gap-4 lg:grid-cols-3"
      >
        <article
          className={cn("card min-w-0 p-5 xl:p-6", sku.fullProfit < 0 && "border-danger/30")}
          style={
            sku.fullProfit < 0
              ? { background: "linear-gradient(160deg, #fff5f4 0%, #ffffff 72%)" }
              : undefined
          }
        >
          <p className="text-[0.68rem] font-bold uppercase tracking-[0.12em] text-muted">
            Прибыль после склада
          </p>
          <p
            className="mt-2 whitespace-nowrap text-[1.8rem] font-extrabold leading-none tracking-[-0.03em] num sm:text-[2.1rem] lg:text-[1.9rem] xl:text-[2.2rem]"
            style={{ color: sku.fullProfit < 0 ? "var(--danger)" : "var(--ink)" }}
          >
            {formatMoney(sku.fullProfit)}
          </p>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            После аренды склада и постоянных зарплат · полная прибыль. После переменных расходов —{" "}
            <span className="font-bold text-ink num">{formatMoney(sku.contributionProfit)}</span>.
          </p>
        </article>

        <article className="card min-w-0 p-5 xl:p-6">
          <p className="text-[0.68rem] font-bold uppercase tracking-[0.12em] text-muted">
            Прибыльность
          </p>
          <p
            className="mt-2 whitespace-nowrap text-[1.8rem] font-extrabold leading-none tracking-[-0.03em] num sm:text-[2.1rem] lg:text-[1.9rem] xl:text-[2.2rem]"
            style={{ color: marginColor }}
          >
            {formatPercent(sku.fullMargin)}
          </p>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Доля прибыли в выручке. После закупки —{" "}
            <span className="font-bold text-ink num">{formatPercent(sku.grossMargin)}</span> · после
            переменных расходов —{" "}
            <span className="font-bold text-ink num">{formatPercent(sku.contributionMargin)}</span>.
          </p>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Сколько прибыли после склада остаётся с каждого рубля выручки.
          </p>
        </article>

        <article className="card min-w-0 p-5 xl:p-6">
          <p
            className="text-[0.68rem] font-bold uppercase tracking-[0.12em] text-muted"
            title="Цена безубыточности"
          >
            Цена без убытка
            <span className="sr-only"> (цена безубыточности)</span>
          </p>
          <p className="mt-2 whitespace-nowrap text-[1.8rem] font-extrabold leading-none tracking-[-0.03em] text-ink num sm:text-[2.1rem] lg:text-[1.9rem] xl:text-[2.2rem]">
            {formatUnitPrice(sku.breakevenPrice)}
          </p>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Сейчас:{" "}
            <span className="font-bold text-ink num">{formatUnitPrice(sku.unitPrice)}</span>
          </p>
          <p className="mt-2">
            <span className={priceBadge.className}>{priceBadge.label}</span>
          </p>
        </article>
      </section>

      <ProfitWaterfall sku={sku} />

      <SkuDrivers sku={sku} />

      <div className="mt-8 grid gap-4 sm:mt-10 sm:gap-5 lg:grid-cols-2 lg:items-stretch">
        <SkuActionCard sku={sku} />
        <SkuWhatIf sku={sku} />
      </div>

      <BasisDetails sku={sku} />

      <div className="mt-8 flex flex-col gap-3 min-[440px]:flex-row min-[440px]:flex-wrap">
        <Link href="/app/products" className="btn btn-outline max-sm:justify-center">
          <ArrowLeft size={16} aria-hidden="true" />
          Все товары
        </Link>
        <Link href="/app/report" className="btn btn-ghost max-sm:justify-center">
          Открыть в отчёте
          <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
