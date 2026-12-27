import type { Metadata } from "next";
import type { ReactNode } from "react";
import { readCurrentAudit } from "@/lib/audit-store";
import { AppHeader, type AppHeaderContext } from "@/components/layout/AppHeader";
import { MobileTabBar } from "@/components/layout/MobileTabBar";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    default: "Обзор",
    template: "%s — Диссонанс Analytics",
  },
  description:
    "Обзор аудита прибыльности ассортимента: полная прибыль, план действий, карта прибыльности и качество данных.",
};

export default async function AppLayout({ children }: { children: ReactNode }) {
  const audit = await readCurrentAudit();
  const context: AppHeaderContext | null = audit
    ? {
        company: audit.meta.company,
        period: audit.meta.period,
        qualityScore: audit.quality.score,
        qualityStatus: audit.quality.status,
      }
    : null;

  return (
    <div className="flex min-h-screen flex-col">
      <AppHeader context={context} />
      <main className="flex-1 pb-24 lg:pb-8">{children}</main>
      <MobileTabBar />
    </div>
  );
}
