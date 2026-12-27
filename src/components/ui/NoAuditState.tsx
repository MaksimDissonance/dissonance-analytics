import Link from "next/link";
import { FileSearch, Upload } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";

/** Единое пустое состояние для страниц приложения, когда активного расчёта нет. */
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
        title="Пока нет данных для расчёта"
        description={description}
        actions={
          <>
            <Link href="/app/import" className="btn btn-primary btn-lg">
              Открыть демо-расчёт
            </Link>
            <Link href="/app/import" className="btn btn-outline btn-lg">
              <Upload size={17} aria-hidden="true" />
              Загрузить свои данные
            </Link>
          </>
        }
        note="Демо-набор: оптовая компания, 36 товаров, III квартал 2026. Свои данные загружаются по шаблону Excel — 1С остаётся вашей системой."
      />
    </div>
  );
}
