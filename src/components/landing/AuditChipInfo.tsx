"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChartNoAxesColumnIncreasing, Info, X } from "lucide-react";

/**
 * Плашка «Прибыль по каждому товару» и маленькая кнопка-справка слева.
 * Кнопка открывает короткое объяснение, формулу и ссылки на демо-расчёт и раздел «Как это работает».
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
        aria-label="Как считается прибыль по товару — открыть пояснение"
        aria-expanded={open}
        aria-controls={panelId}
        title="Что это значит?"
        className="inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full border border-white/90 bg-white/75 text-accent-soft-ink shadow-[0_4px_14px_rgba(37,99,235,0.10)] backdrop-blur-md transition-all duration-200 ease-out hover:-translate-y-0.5 hover:bg-white hover:shadow-[0_8px_20px_rgba(37,99,235,0.16)] active:translate-y-0 active:scale-95 aria-expanded:border-white aria-expanded:bg-accent-soft aria-expanded:shadow-[0_6px_18px_rgba(37,99,235,0.14)]"
      >
        <Info size={14} strokeWidth={2.2} aria-hidden="true" />
      </button>

      <span className="chip chip-accent">
        <ChartNoAxesColumnIncreasing size={14} aria-hidden="true" />
        Прибыль по каждому товару
      </span>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label="Как считается прибыль по товару"
          className="audit-info-popover absolute left-0 top-full z-30 mt-2.5 w-[min(22rem,calc(100vw-4rem))] overflow-hidden rounded-[26px] border border-white/90 bg-white/95 p-5 text-left shadow-[0_24px_60px_rgba(16,17,20,0.14)] backdrop-blur-xl"
        >
          <div
            className="pointer-events-none absolute -right-10 -top-12 h-28 w-28 rounded-full bg-accent/10 blur-2xl"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -bottom-16 -left-10 h-28 w-28 rounded-full bg-[#dbeafe]/70 blur-2xl"
            aria-hidden="true"
          />

          <div className="relative">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 text-[0.6rem] font-extrabold uppercase tracking-[0.14em] text-accent-soft-ink">
                  <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
                  Простыми словами
                </span>
                <p className="mt-3 text-[0.95rem] font-extrabold leading-snug tracking-[-0.02em] text-ink">
                  Как считается прибыль по товару
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  buttonRef.current?.focus();
                }}
                aria-label="Закрыть пояснение"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-2/80 text-muted transition-colors duration-200 hover:bg-accent-soft hover:text-accent-soft-ink"
              >
                <X size={14} aria-hidden="true" />
              </button>
            </div>

            <p className="mt-2.5 text-[0.8rem] leading-relaxed text-muted">
              Считаем, сколько остаётся от каждого товара после закупки, доставки, сборки и склада.
              Видно, какие товары зарабатывают, а какие съедают чужую прибыль.
            </p>

            <p className="mt-3.5 rounded-2xl bg-accent-soft/70 px-3.5 py-3 text-[0.74rem] font-semibold leading-relaxed text-accent-soft-ink">
              Выручка − закупка − доставка и сборка − склад и зарплаты = прибыль после склада
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-bold">
              <Link
                href="/app"
                className="inline-flex items-center gap-1 text-accent no-underline transition-colors hover:text-accent-hover"
                onClick={() => setOpen(false)}
              >
                Открыть демо-расчёт
                <ArrowRight size={13} aria-hidden="true" />
              </Link>
              <a
                href="#how"
                className="text-ink no-underline transition-colors hover:text-accent"
                onClick={() => setOpen(false)}
              >
                Как это работает
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
