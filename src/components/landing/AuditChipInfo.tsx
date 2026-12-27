"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChartNoAxesColumnIncreasing, Info, X } from "lucide-react";

/**
 * Плашка «Аудит прибыльности SKU» и маленькая кнопка-справка слева.
 * Кнопка открывает короткое объяснение термина, формулу и ссылки на демо и раздел «Как это работает».
 */
export function AuditChipInfo() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative inline-flex items-center gap-1.5">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label="Что такое аудит прибыльности SKU — открыть пояснение"
        aria-expanded={open}
        aria-controls={panelId}
        title="Что это значит?"
        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-muted transition-colors hover:border-accent hover:text-accent aria-expanded:border-accent aria-expanded:bg-accent-soft aria-expanded:text-accent-soft-ink"
      >
        <Info size={14} aria-hidden="true" />
      </button>

      <span className="chip chip-accent">
        <ChartNoAxesColumnIncreasing size={14} aria-hidden="true" />
        Аудит прибыльности SKU
      </span>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label="Что такое аудит прибыльности SKU"
          className="absolute left-0 top-full z-30 mt-2 w-[min(19rem,calc(100vw-4rem))] rounded-[22px] border border-border bg-surface p-4 text-left shadow-[var(--shadow-card)]"
        >
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              buttonRef.current?.focus();
            }}
            aria-label="Закрыть пояснение"
            className="absolute right-2.5 top-2.5 inline-flex h-7 w-7 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-2 hover:text-ink"
          >
            <X size={14} aria-hidden="true" />
          </button>

          <p className="text-[0.6rem] font-extrabold uppercase tracking-[0.16em] text-accent">
            Простыми словами
          </p>
          <p className="mt-2 pr-7 text-sm font-extrabold leading-snug text-ink">
            Что такое аудит прибыльности SKU
          </p>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            Считаем, сколько остаётся от каждого товара после закупки, доставки, склада, сборки и
            возвратов. Видно, какие SKU зарабатывают, а какие съедают чужую прибыль.
          </p>
          <p className="mt-3 rounded-2xl bg-surface-2 px-3 py-2 text-[0.72rem] font-semibold leading-relaxed text-ink">
            Выручка − закупка − доставка − склад = полная прибыль SKU
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-bold">
            <Link
              href="/app"
              className="inline-flex items-center gap-1 text-accent no-underline hover:text-accent-hover"
              onClick={() => setOpen(false)}
            >
              Открыть демо-аудит
              <ArrowRight size={13} aria-hidden="true" />
            </Link>
            <a
              href="#how"
              className="text-ink no-underline hover:text-accent"
              onClick={() => setOpen(false)}
            >
              Как это работает
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
