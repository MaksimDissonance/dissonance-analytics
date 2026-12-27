import type { Metadata } from "next";
import { readCurrentAudit } from "@/lib/audit-store";
import { buildLandingSnapshot } from "@/lib/audit-view";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingHero } from "@/components/landing/LandingHero";
import { WhySection } from "@/components/landing/WhySection";
import { ScreensSection } from "@/components/landing/ScreensSection";
import { OfferSection } from "@/components/landing/OfferSection";
import { LandingFooter } from "@/components/landing/LandingFooter";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Диссонанс Analytics — где деньги в ассортименте" },
  description:
    "Прибыль по каждому товару: покажем, что остаётся у каждого товара после закупки, аренды, сборки, доставки и возвратов. Пилот за 3 недели — 49 000 ₽.",
};

export default async function LandingPage() {
  const audit = await readCurrentAudit();
  const snapshot = buildLandingSnapshot(audit);

  return (
    <div className="flex min-h-screen flex-col">
      <LandingHeader />
      <main className="flex-1 pb-4">
        <LandingHero snapshot={snapshot} />
        <WhySection snapshot={snapshot} />
        <ScreensSection />
        <OfferSection />
      </main>
      <LandingFooter />
    </div>
  );
}
