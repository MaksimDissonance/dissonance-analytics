"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { APP_NAV, isNavActive, isNavHidden } from "@/lib/nav";
import { NAV_ICONS } from "./nav-icons";

/** Мобильная нижняя навигация: 4 вкладки, безопасная зона, цели ≥ 44 px. */
export function MobileTabBar() {
  const pathname = usePathname();
  if (isNavHidden(pathname)) return null;

  return (
    <nav className="mobile-tab-bar lg:hidden" aria-label="Мобильная навигация">
      <div className="grid w-full max-w-md grid-cols-4 gap-1">
        {APP_NAV.map((item) => {
          const active = isNavActive(pathname, item.href);
          const Icon = NAV_ICONS[item.icon];
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className="flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-2xl px-1 py-1.5 text-[0.7rem] font-semibold no-underline transition-colors"
              style={{
                color: active ? "var(--accent)" : "var(--muted)",
                background: active ? "var(--accent-soft)" : "transparent",
              }}
            >
              <Icon size={21} strokeWidth={active ? 2.4 : 2} aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
