import {
  FileText,
  LayoutDashboard,
  Package,
  SlidersHorizontal,
  type LucideIcon,
} from "lucide-react";
import type { AppNavIcon } from "@/lib/nav";

/** Иконки разделов для верхних вкладок и мобильной навигации. */
export const NAV_ICONS: Record<AppNavIcon, LucideIcon> = {
  overview: LayoutDashboard,
  products: Package,
  scenarios: SlidersHorizontal,
  report: FileText,
};
