import type { Metadata } from "next";
import Link from "next/link";
import { FileSearch, Sparkles, Upload } from "lucide-react";
import { readCurrentAudit } from "@/lib/audit-store";
import { EmptyState } from "@/components/ui/EmptyState";
import { HeroSummary } from "@/components/overview/HeroSummary";
import { KpiGrid } from "@/components/overview/KpiGrid";
import { ActionList } from "@/components/overview/ActionList";
import { ProfitMap } from "@/components/overview/ProfitMap";
import { TopProblems } from "@/components/overview/TopProblems";
import { QualityCard } from "@/components/overview/QualityCard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Обзор",
};

export default async function OverviewPage() {
  const audit = await readCurrentAudit();

  if (!audit) {
    return (
      <div className="container-page py-6 sm:py-10">
        <EmptyState
          headingLevel={1}
          icon={<FileSearch size={28} aria-hidden="true" />}
          eyebrow="Обзор"
          title="Пока нет данных для аудита"
          description="Загрузите выгрузку из 1С по нашему шаблону или откройте демо-аудит — и здесь появятся полная прибыль, карта прибыльности, топ проблемных SKU и план действий."
          actions={
            <>
              <Link href="/app/import" className="btn btn-primary btn-lg">
                <Sparkles size={17} aria-hidden="true" />
                Открыть демо-аудит
              </Link>
              <Link href="/app/import" className="btn btn-outline btn-lg">
                <Upload size={17} aria-hidden="true" />
                Загрузить выгрузку
              </Link>
            </>
          }
          note="Демо-набор: оптовая компания, 36 SKU, III квартал 2026. Свои данные загружаются по шаблону Excel — 1С остаётся вашей системой."
        />
      </div>
    );
  }

  return (
    <div className="container-page py-5 sm:py-8">
      <HeroSummary audit={audit} />

      <div className="mt-5 sm:mt-6">
        <KpiGrid audit={audit} />
      </div>

      <div className="mt-12 sm:mt-16">
        <ActionList audit={audit} />
      </div>

      <div className="mt-12 sm:mt-16">
        <ProfitMap audit={audit} />
      </div>

      <div className="mt-12 sm:mt-16">
        <TopProblems audit={audit} />
      </div>

      <div className="mt-12 sm:mt-16">
        <QualityCard quality={audit.quality} />
      </div>
    </div>
  );
}
