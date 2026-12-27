import Link from "next/link";
import { ArrowRight, Info, ShieldCheck, TriangleAlert } from "lucide-react";
import type { AuditQuality } from "@/lib/audit-types";
import { formatPercent, pluralRu } from "@/lib/format";
import { qualityMeta } from "@/lib/status";
import { ProgressRing } from "@/components/ui/ProgressRing";

const COVERAGE_LIMIT = 3;
const ISSUES_LIMIT = 2;

/** Секция «Полнота данных»: кольцо полноты, покрытие, ключевые замечания. */
export function QualityCard({ quality }: { quality: AuditQuality }) {
  const meta = qualityMeta(quality.status);
  const coverage = quality.coverage.slice(0, COVERAGE_LIMIT);
  const issues = quality.issues.slice(0, ISSUES_LIMIT);
  const hiddenIssues = Math.max(0, quality.issues.length - ISSUES_LIMIT);

  return (
    <section id="quality" aria-labelledby="quality-title" className="card overflow-hidden">
      <div className="grid gap-7 p-5 sm:p-7 lg:grid-cols-[minmax(0,330px)_minmax(0,1fr)] lg:gap-10 lg:p-8">
        <div className="min-w-0">
          <p className="eyebrow">Полнота данных</p>
          <h2
            id="quality-title"
            className="mt-2 text-[1.7rem] leading-[1.08] text-ink sm:text-[2rem]"
          >
            Насколько можно доверять цифрам
          </h2>

          <div className="mt-5 flex items-center gap-4">
            <ProgressRing
              value={quality.score}
              size={104}
              stroke={10}
              color={meta.color}
              suffix="%"
              caption="полнота"
              ariaLabel={`Полнота данных ${quality.score} из 100`}
            />
            <div className="min-w-0">
              <p className="text-lg font-extrabold leading-tight text-ink">{meta.label}</p>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{meta.description}</p>
            </div>
          </div>

          <p className="mt-5 text-xs leading-relaxed text-muted">
            Это управленческая оценка, а не бухгалтерская отчётность. Всё, что мы приняли в
            расчёте, перечислено на экране данных.
          </p>

          <Link href="/app/data" className="btn btn-outline mt-5 whitespace-normal max-sm:w-full">
            Как считаем и что приняли в расчёте
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>

        <div className="grid min-w-0 gap-6 sm:grid-cols-2 sm:gap-7">
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold text-ink">Из чего складывается полнота данных</h3>
            <ul className="mt-4 space-y-4">
              {coverage.map((item) => {
                const share = Math.max(0, Math.min(1, Number.isFinite(item.value) ? item.value : 0));
                return (
                  <li key={item.key}>
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="font-semibold text-ink">{item.label}</span>
                      <span className="shrink-0 font-extrabold text-ink num">
                        {formatPercent(item.value, 0)}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.round(share * 100)}%`,
                          background: share >= 0.85 ? "var(--accent)" : "var(--warning-ink)",
                        }}
                      />
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-muted">{item.detail}</p>
                  </li>
                );
              })}
              {coverage.length === 0 && (
                <li className="text-xs leading-relaxed text-muted">
                  Покрытие данных не рассчитано.
                </li>
              )}
            </ul>
          </div>

          <div className="min-w-0">
            <h3 className="text-sm font-extrabold text-ink">Что стоит знать</h3>
            <ul className="mt-4 space-y-3">
              {issues.map((issue) => {
                const isWarning = issue.severity === "warning";
                const Icon = isWarning ? TriangleAlert : Info;
                return (
                  <li
                    key={issue.title}
                    className="rounded-2xl border border-border bg-surface-2/60 p-3.5"
                  >
                    <div className="flex items-start gap-2.5">
                      <span
                        className={
                          isWarning
                            ? "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-warning-bg text-warning-ink"
                            : "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-soft-ink"
                        }
                        aria-hidden="true"
                      >
                        <Icon size={15} />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold leading-snug text-ink">{issue.title}</p>
                        <p className="mt-1 text-xs leading-relaxed text-muted">
                          {issue.description}
                        </p>
                      </div>
                    </div>
                  </li>
                );
              })}
              {issues.length === 0 && (
                <li className="rounded-2xl border border-border bg-surface-2/60 p-3.5">
                  <div className="flex items-start gap-2.5">
                    <span
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-success-bg text-success-ink"
                      aria-hidden="true"
                    >
                      <ShieldCheck size={15} />
                    </span>
                    <p className="text-xs leading-relaxed text-muted">
                      Замечаний к данным нет — можно принимать решения.
                    </p>
                  </div>
                </li>
              )}
            </ul>
            {hiddenIssues > 0 && (
              <p className="mt-3 text-xs leading-relaxed text-muted">
                И ещё {hiddenIssues} {pluralRu(hiddenIssues, "замечание", "замечания", "замечаний")} —
                на экране данных и расчёта.
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
