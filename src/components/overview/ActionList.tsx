import Link from "next/link";
import {
  ArrowRight,
  Check,
  Layers,
  PackageX,
  Tag,
  TrendingUp,
  Truck,
  type LucideIcon,
} from "lucide-react";
import type { AuditAction, AuditData } from "@/lib/audit-types";
import { formatMoney, pluralRu } from "@/lib/format";
import { SectionHeading } from "@/components/ui/SectionHeading";

const ACTION_ICONS: Record<AuditAction["icon"], LucideIcon> = {
  price: Tag,
  truck: Truck,
  exit: PackageX,
  grow: TrendingUp,
  layers: Layers,
};

const REPORT_ANCHOR = "/app/report#plan";

/** Секция «Что сделать первым»: до трёх действий из расчёта по приоритету. */
export function ActionList({ audit }: { audit: AuditData }) {
  const actions = [...audit.actions].sort((a, b) => a.priority - b.priority).slice(0, 3);

  return (
    <section id="actions" aria-labelledby="actions-title">
      <SectionHeading
        id="actions-title"
        eyebrow="План действий"
        title="Что сделать первым"
        description="Три шага с наибольшим эффектом на прибыль после склада. Спрос принят неизменным."
        aside={
          <Link href={REPORT_ANCHOR} className="btn btn-outline btn-sm">
            Весь план в отчёте
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        }
      />

      {actions.length === 0 ? (
        <div className="card mt-6 flex flex-col items-start gap-3 p-6 sm:flex-row sm:items-center">
          <span
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-success-bg text-success-ink"
            aria-hidden="true"
          >
            <Check size={21} />
          </span>
          <p className="text-sm leading-relaxed text-muted">
            <span className="font-bold text-ink">Действий не требуется.</span> В текущем расчёте нет
            товаров, которые тянут прибыль вниз.
          </p>
        </div>
      ) : (
        <div className="mt-6 grid gap-4 lg:grid-cols-3">
          {actions.map((action) => {
            const Icon = ACTION_ICONS[action.icon] ?? Layers;
            const effectText = action.effectLabel?.trim() || formatMoney(action.effect, { sign: true });
            return (
              <article
                key={action.id}
                className="card card-hover relative flex min-w-0 flex-col overflow-hidden p-5 sm:p-6"
              >
                <div
                  className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full opacity-[0.08]"
                  style={{ background: "var(--accent-gradient)" }}
                  aria-hidden="true"
                />
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2">
                    <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-full bg-accent-soft px-2.5 text-[0.78rem] font-extrabold tracking-[0.08em] text-accent-soft-ink num">
                      {String(action.priority).padStart(2, "0")}
                    </span>
                    {action.skuIds.length > 0 && (
                      <span className="text-xs font-semibold text-muted">
                        {action.skuIds.length}{" "}
                        {pluralRu(action.skuIds.length, "товар", "товара", "товаров")}
                      </span>
                    )}
                  </span>
                  <span
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-ink"
                    style={{ boxShadow: "0 8px 20px rgba(37, 99, 235, 0.25)" }}
                    aria-hidden="true"
                  >
                    <Icon size={21} />
                  </span>
                </div>

                <h3 className="mt-4 text-[1.18rem] leading-[1.2] text-ink">
                  <Link
                    href={REPORT_ANCHOR}
                    className="text-ink no-underline decoration-accent decoration-2 underline-offset-4 hover:underline after:absolute after:inset-0 after:rounded-[24px] after:content-['']"
                  >
                    {action.title}
                  </Link>
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-muted">{action.description}</p>

                <div className="mt-auto pt-5">
                  <div className="rounded-2xl bg-surface-2 px-4 py-3">
                    <p className="text-[0.66rem] font-bold uppercase tracking-[0.12em] text-muted">
                      Эффект на прибыль после склада
                    </p>
                    <p
                      className="mt-1 text-[1.05rem] font-extrabold leading-snug tracking-[-0.01em] num"
                      style={{ color: action.effect >= 0 ? "var(--success-ink)" : "var(--danger)" }}
                    >
                      {effectText}
                    </p>
                  </div>
                  <p className="mt-4 text-xs leading-relaxed text-muted">
                    Владелец: <span className="font-bold text-ink">{action.owner}</span> · уверенность:{" "}
                    <span className="font-bold text-ink">{action.confidence}</span>
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
