import Link from "next/link";
import { FileSearch, Sparkles, Upload } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";

/** Единое пустое состояние для страниц приложения, когда активного аудита нет. */
export function NoAuditState({
  eyebrow,
  description,
}: {
  eyebrow: string;
  description: string;
}) {
  return (
    <div className="container-page py-6 sm:py-10">
      <EmptyState
        headingLevel={1}
        icon={<FileSearch size={28} aria-hidden="true" />}
        eyebrow={eyebrow}
        title="Пока нет данных для аудита"
        description={description}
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
