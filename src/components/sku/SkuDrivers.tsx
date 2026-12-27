import { Boxes, RotateCcw, Truck, Warehouse, Wrench, type LucideIcon } from "lucide-react";
import type { Sku } from "@/lib/audit-types";
import { cn } from "@/lib/cn";
import { formatMoney, formatPercent } from "@/lib/format";
import { buildDrivers, type DriverKey } from "@/lib/sku-view";
import { SectionHeading } from "@/components/ui/SectionHeading";

const DRIVER_ICONS: Record<DriverKey, LucideIcon> = {
  cogs: Boxes,
  delivery: Truck,
  storage: Warehouse,
  assembly: Wrench,
  returns: RotateCcw,
};

/** Блок «Почему так»: что сильнее всего влияет на прибыль и самые крупные статьи расходов. */
export function SkuDrivers({ sku }: { sku: Sku }) {
  const drivers = buildDrivers(sku);

  return (
    <section aria-labelledby="drivers-title" className="mt-10 sm:mt-14">
      <SectionHeading
        id="drivers-title"
        eyebrow="Почему так"
        title="Из чего складывается прибыль товара"
        description="Что сильнее всего влияет на прибыль, и самые крупные статьи расходов. Доли показаны от выручки товара."
      />

      {drivers.length === 0 ? (
        <div className="card mt-5 p-6 text-sm leading-relaxed text-muted">
          В расчёте нет данных о расходах по этому товару — проверьте, что повлияло на расчёт, ниже.
        </div>
      ) : (
        <div className="mt-5 grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
          {drivers.map((driver) => {
            const Icon = DRIVER_ICONS[driver.key];
            return (
              <article
                key={driver.key}
                className={cn(
                  "card flex min-w-0 flex-col p-5",
                  driver.isTop && "border-accent/35",
                )}
                style={
                  driver.isTop
                    ? {
                        background:
                          "linear-gradient(160deg, #f1f6ff 0%, #ffffff 58%, #ffffff 100%)",
                      }
                    : undefined
                }
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={cn(
                      "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px]",
                      driver.isTop
                        ? "bg-accent text-accent-ink"
                        : "bg-accent-soft text-accent-soft-ink",
                    )}
                    aria-hidden="true"
                  >
                    <Icon size={19} />
                  </span>
                  {driver.isTop && <span className="badge badge-accent">Главная причина</span>}
                </div>

                <h3 className="mt-4 text-[1.02rem] font-extrabold leading-tight text-ink">
                  {driver.label}
                </h3>
                <p className="mt-2 whitespace-nowrap text-[1.45rem] font-extrabold leading-none tracking-[-0.025em] text-ink num">
                  {formatMoney(driver.amount)}
                </p>
                <p className="mt-1.5 text-xs font-bold text-muted num">
                  {formatPercent(driver.shareOfRevenue, 0)} выручки
                </p>
                <p className="mt-3 text-sm leading-relaxed text-muted">{driver.explanation}</p>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
