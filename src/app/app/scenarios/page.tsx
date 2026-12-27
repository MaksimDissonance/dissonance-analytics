import type { Metadata } from "next";
import Link from "next/link";
import { SlidersHorizontal, Upload } from "lucide-react";
import { readCurrentAudit } from "@/lib/audit-store";
import { EmptyState } from "@/components/ui/EmptyState";
import { NoAuditState } from "@/components/ui/NoAuditState";
import { ScenarioWorkbench } from "@/components/scenarios/ScenarioWorkbench";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Сценарии",
  description:
    "Сценарии «что если»: как цена, закупка, доставка и исключение SKU меняют полную и маржинальную прибыль.",
};

export default async function ScenariosPage() {
  const audit = await readCurrentAudit();

  if (!audit) {
    return (
      <NoAuditState
        eyebrow="Сценарии"
        description="Без данных нечего моделировать. Загрузите выгрузку из 1С или откройте демо-аудит — и попробуйте изменить цену, закупку, доставку и состав ассортимента."
      />
    );
  }

  return (
    <div className="container-page py-5 sm:py-8">
      <header className="max-w-3xl">
        <span className="chip chip-accent">
          <SlidersHorizontal size={14} aria-hidden="true" />
          Сценарии
        </span>
        <h1 className="mt-4 text-[2.05rem] leading-[1.04] text-ink sm:text-[2.7rem] lg:text-[3.1rem]">
          Что будет, <span className="text-accent">если</span>?
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">
          Меняйте цену, закупку и доставку, исключайте SKU — и сразу смотрите, что произойдёт с
          полной и маржинальной прибылью. Спрос считается неизменным.
        </p>
      </header>

      {audit.skus.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            icon={<SlidersHorizontal size={28} aria-hidden="true" />}
            eyebrow="Сценарии"
            title="В аудите нет товаров"
            description="Сценарий пока не на чем считать: в активном аудите нет ни одного SKU. Загрузите выгрузку с товарами или откройте демо-аудит."
            actions={
              <Link href="/app/import" className="btn btn-primary btn-lg">
                <Upload size={17} aria-hidden="true" />
                Загрузить выгрузку
              </Link>
            }
          />
        </div>
      ) : (
        <ScenarioWorkbench skus={audit.skus} />
      )}
    </div>
  );
}
