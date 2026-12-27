export type AppNavIcon = "overview" | "products" | "scenarios" | "report";

export interface AppNavItem {
  href: string;
  label: string;
  icon: AppNavIcon;
}

/** Разделы приложения: используются в верхних вкладках и в мобильной нижней навигации. */
export const APP_NAV: readonly AppNavItem[] = [
  { href: "/app", label: "Обзор", icon: "overview" },
  { href: "/app/products", label: "Товары", icon: "products" },
  { href: "/app/scenarios", label: "Сценарии", icon: "scenarios" },
  { href: "/app/report", label: "Отчёт", icon: "report" },
];

/** На этих экранах навигация скрыта (например, мастер загрузки выгрузки). */
export const NAV_HIDDEN_PREFIXES: readonly string[] = ["/app/import"];

function normalizePath(pathname: string): string {
  if (!pathname) return "/";
  return pathname.length > 1 ? pathname.replace(/\/+$/, "") || "/" : pathname;
}

function matchesPrefix(pathname: string, base: string): boolean {
  return pathname === base || pathname.startsWith(`${base}/`);
}

/** Активна ли вкладка: «Обзор» — только на /app, остальные — на своей странице и вложенных маршрутах. */
export function isNavActive(pathname: string, href: string): boolean {
  const clean = normalizePath(pathname);
  if (href === "/app") return clean === "/app";
  return matchesPrefix(clean, href);
}

export function isNavHidden(pathname: string): boolean {
  const clean = normalizePath(pathname);
  return NAV_HIDDEN_PREFIXES.some((prefix) => matchesPrefix(clean, prefix));
}

/** Ссылка на карточку SKU: код экранируется, включая слэши и пробелы. */
export function skuHref(sku: string): string {
  return `/app/products/${encodeURIComponent(sku)}`;
}
