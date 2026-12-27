"use client";

import { Printer } from "lucide-react";

/** Кнопка печати отчёта: открывает системный диалог, где можно сохранить PDF. */
export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="btn btn-primary max-sm:w-full"
      title="Откроется окно печати — выберите «Сохранить как PDF»"
    >
      <Printer size={17} aria-hidden="true" />
      Скачать PDF
    </button>
  );
}
