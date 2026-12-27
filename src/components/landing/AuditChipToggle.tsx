"use client";

import { useState } from "react";
import { ArrowLeftRight, Sparkles } from "lucide-react";

/**
 * Плашка «Аудит прибыльности SKU» с маленьким переключателем слева.
 * Переключает только эту плашку: вариант со звёздочкой / без звёздочки.
 */
export function AuditChipToggle() {
  const [withStar, setWithStar] = useState(true);
  const nextLabel = withStar ? "без звёздочки" : "со звёздочкой";

  return (
    <div className="inline-flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => setWithStar((value) => !value)}
        aria-label={`Переключить вид плашки: показать вариант ${nextLabel}`}
        title={`Показать вариант ${nextLabel}`}
        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-muted transition-colors hover:border-accent hover:text-accent"
      >
        <ArrowLeftRight size={13} aria-hidden="true" />
      </button>
      <span className="chip chip-accent">
        {withStar && <Sparkles size={14} aria-hidden="true" />}
        Аудит прибыльности SKU
      </span>
    </div>
  );
}
