import Link from "next/link";

/** Футер лендинга: название, дисклеймер и быстрые ссылки. */
export function LandingFooter() {
  return (
    <footer className="mt-16 border-t border-border sm:mt-24">
      <div className="container-page flex flex-col gap-4 py-7 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
        <div className="min-w-0">
          <p className="text-sm font-extrabold tracking-[-0.02em] text-ink">
            Диссонанс Analytics <span className="font-medium text-muted">· MVP 2026</span>
          </p>
          <p className="mt-2 max-w-md text-xs leading-relaxed text-muted">
            Управленческая оценка, не бухгалтерская отчётность. Расходы склада и зарплат
            распределены по реальным показателям; сценарии не прогнозируют спрос.
          </p>
        </div>
        <nav className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-semibold" aria-label="Ссылки в подвале">
          <Link href="/app" className="text-ink no-underline transition-colors hover:text-accent">
            Демо-расчёт
          </Link>
          <Link href="/app/import" className="text-ink no-underline transition-colors hover:text-accent">
            Загрузить свои данные
          </Link>
          <a href="#top" className="text-ink no-underline transition-colors hover:text-accent">
            Наверх
          </a>
        </nav>
      </div>
    </footer>
  );
}
