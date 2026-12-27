"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { APP_NAV, isNavActive, isNavHidden } from "@/lib/nav";
import { NAV_ICONS } from "./nav-icons";

/** Верхние вкладки разделов для desktop. Активная вкладка определяется по pathname. */
export function AppNav() {
  const pathname = usePathname();
  if (isNavHidden(pathname)) return null;

  return (
    <nav aria-label="Разделы расчёта" className="segmented">
      {APP_NAV.map((item) => {
        const active = isNavActive(pathname, item.href);
        const Icon = NAV_ICONS[item.icon];
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            data-active={active}
            className="segmented-item"
          >
            <Icon size={16} aria-hidden="true" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
