import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { readCurrentAudit } from "@/lib/audit-store";
import { NoAuditState } from "@/components/ui/NoAuditState";
import { PrintButton } from "@/components/report/PrintButton";
import { ReportDocument } from "@/components/report/ReportDocument";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Отчёт о прибыльности товаров",
  description:
    "Печатный отчёт о прибыльности товаров: главное, от выручки к прибыли, топ товаров, что сделать, что будет, если…, полнота данных и как считаем.",
};

export default async function ReportPage() {
  const audit = await readCurrentAudit();

  if (!audit) {
    return (
      <NoAuditState
        eyebrow="Отчёт"
        description="Отчёт собирается из активного расчёта. Загрузите выгрузку из 1С или откройте демо-расчёт — и здесь появится готовый документ для печати и PDF."
      />
    );
  }

  return (
    <div className="container-page py-5 sm:py-8">
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Link
          href="/app"
          className="inline-flex items-center gap-1.5 self-start rounded-full text-sm font-semibold text-muted no-underline transition-colors hover:text-ink"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          К обзору
        </Link>
        <div className="flex flex-col gap-2 min-[440px]:flex-row min-[440px]:items-center">
          <p className="text-xs leading-relaxed text-muted">
            PDF через печать браузера: в диалоге выберите «Сохранить как PDF».
          </p>
          <PrintButton />
        </div>
      </div>

      <ReportDocument audit={audit} />
    </div>
  );
}
