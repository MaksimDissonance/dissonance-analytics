import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Package } from "lucide-react";
import { readCurrentAudit } from "@/lib/audit-store";
import { formatCompactMoney, formatPercent, pluralRu } from "@/lib/format";
import { NoAuditState } from "@/components/ui/NoAuditState";
import { SkuExplorer } from "@/components/products/SkuExplorer";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Товары",
  description: "Каталог товаров: выручка, прибыль после склада, прибыльность и что делать по каждому товару.",
};

export default async function ProductsPage() {
  const audit = await readCurrentAudit();

  if (!audit) {
    return (
      <NoAuditState
        eyebrow="Товары"
        description="Загрузите выгрузку из 1С по нашему шаблону или откройте демо-расчёт — каталог товаров с прибылью, прибыльностью и действиями появится здесь."
      />
    );
  }

  const { summary } = audit;

  return (
    <div className="container-page py-5 sm:py-8">
      <Link
        href="/app"
        className="inline-flex items-center gap-1.5 rounded-full text-sm font-semibold text-muted no-underline transition-colors hover:text-ink"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        К обзору
      </Link>

      <header className="mt-4 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 max-w-3xl">
          <span className="chip chip-accent">
            <Package size={14} aria-hidden="true" />
            Товары
          </span>
          <h1 className="mt-4 text-[2.05rem] leading-[1.04] text-ink sm:text-[2.7rem] lg:text-[3.1rem]">
            Все товары <span className="text-accent">под контролем</span>
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">
            {summary.skuCount} {pluralRu(summary.skuCount, "товар", "товара", "товаров")} с выручкой{" "}
            {formatCompactMoney(summary.revenue)} и прибылью после склада{" "}
            {formatCompactMoney(summary.fullProfit)}. Сначала показываем убыточные — разберитесь, кто
            съедает прибыль, а кто её приносит.
          </p>
        </div>

        <dl className="grid shrink-0 grid-cols-3 gap-x-5 gap-y-3 sm:gap-x-8 lg:text-right">
          <div>
            <dt className="text-[0.64rem] font-bold uppercase tracking-[0.12em] text-muted">
              Выручка
            </dt>
            <dd
              className="mt-1 whitespace-nowrap text-base font-extrabold tracking-[-0.02em] text-ink num sm:text-xl"
              title={formatCompactMoney(summary.revenue)}
            >
              {formatCompactMoney(summary.revenue)}
            </dd>
          </div>
          <div>
            <dt className="text-[0.64rem] font-bold uppercase tracking-[0.12em] text-muted">
              Прибыль после склада
            </dt>
            <dd
              className="mt-1 whitespace-nowrap text-base font-extrabold tracking-[-0.02em] num sm:text-xl"
              style={{ color: summary.fullProfit < 0 ? "var(--danger)" : "var(--ink)" }}
            >
              {formatCompactMoney(summary.fullProfit)}
            </dd>
          </div>
          <div>
            <dt className="text-[0.64rem] font-bold uppercase tracking-[0.12em] text-muted">
              Прибыльность
            </dt>
            <dd className="mt-1 whitespace-nowrap text-base font-extrabold tracking-[-0.02em] text-ink num sm:text-xl">
              {formatPercent(summary.fullMargin)}
            </dd>
          </div>
        </dl>
      </header>

      <SkuExplorer skus={audit.skus} summary={summary} />
    </div>
  );
}
