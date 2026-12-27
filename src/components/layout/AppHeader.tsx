import Link from "next/link";
import { Upload } from "lucide-react";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { qualityMeta } from "@/lib/status";
import { AppNav } from "./AppNav";
import { Logo } from "./Logo";

export interface AppHeaderContext {
  company: string;
  period: string;
  qualityScore: number;
  qualityStatus: "high" | "medium" | "low";
}

/**
 * Шапка приложения: логотип, компания и период, вкладки разделов,
 * чип полноты данных и кнопка загрузки. Без расчёта цифры не показываются.
 */
export function AppHeader({ context }: { context: AppHeaderContext | null }) {
  const quality = context ? qualityMeta(context.qualityStatus) : null;

  return (
    <header className="site-header">
      <div className="container-page flex h-[68px] items-center gap-3">
        <Logo />

        {context && (
          <>
            <span className="hidden h-6 w-px shrink-0 bg-border lg:block" aria-hidden="true" />
            <div
              className="hidden min-w-0 lg:block"
              title={`${context.company} · ${context.period}`}
            >
              <p className="max-w-[150px] truncate text-[0.82rem] font-bold leading-tight text-ink">
                {context.company}
              </p>
              <p className="max-w-[150px] truncate text-xs leading-tight text-muted">
                {context.period}
              </p>
            </div>
          </>
        )}

        <div className="ml-2 hidden lg:flex">
          <AppNav />
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-2">
          {context && quality && (
            <Link
              href="/app/data"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-border bg-surface pl-1.5 pr-3 text-[0.8rem] font-semibold text-ink no-underline transition-colors hover:border-accent hover:bg-accent-soft/40"
              aria-label={`Полнота данных: ${context.qualityScore} из 100. Открыть данные и то, что приняли в расчёте`}
              title="Данные и что приняли в расчёте"
            >
              <ProgressRing
                value={context.qualityScore}
                size={26}
                stroke={3.5}
                color={quality.color}
                ariaLabel={`Полнота данных ${context.qualityScore} из 100`}
              />
              <span className="whitespace-nowrap">
                Данные{" "}
                <span className="font-extrabold num" style={{ color: quality.color }}>
                  {context.qualityScore}%
                </span>
              </span>
            </Link>
          )}
          <Link href="/app/import" className="icon-btn" aria-label="Загрузить ещё" title="Загрузить ещё">
            <Upload size={18} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </header>
  );
}
