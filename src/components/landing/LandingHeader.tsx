import Link from "next/link";
import { Logo } from "@/components/layout/Logo";

const NAV_LINKS = [
  { href: "#how", label: "Как это работает" },
  { href: "#inside", label: "Что внутри" },
  { href: "#offer", label: "Пилот" },
];

/** Шапка лендинга: логотип, якорные ссылки и CTA. На мобильном — только логотип и кнопка демо. */
export function LandingHeader() {
  return (
    <header className="site-header">
      <div className="container-page flex h-[68px] items-center justify-between gap-3">
        <Logo />

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Основная навигация">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="rounded-full px-3.5 py-2 text-sm font-semibold text-ink no-underline transition-colors hover:bg-surface-2"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <Link href="/app/import" className="btn btn-outline btn-sm hidden sm:inline-flex">
            Загрузить свои данные
          </Link>
          <Link href="/app" className="btn btn-primary">
            Открыть демо-расчёт
          </Link>
        </div>
      </div>
    </header>
  );
}
