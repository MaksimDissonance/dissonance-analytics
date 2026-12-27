import type { ReactNode } from "react";

/** Пустое состояние: иконка, заголовок, пояснение и кнопки действий. */
export function EmptyState({
  icon,
  eyebrow,
  title,
  description,
  actions,
  note,
  headingLevel = 2,
}: {
  icon: ReactNode;
  eyebrow?: string;
  title: string;
  description: ReactNode;
  actions?: ReactNode;
  note?: ReactNode;
  headingLevel?: 1 | 2;
}) {
  return (
    <section className="card relative overflow-hidden px-5 py-12 text-center sm:px-10 sm:py-16">
      <div
        className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full opacity-30 blur-3xl"
        style={{ background: "var(--accent-gradient)" }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-28 -left-16 h-64 w-64 rounded-full bg-[#dbeafe] opacity-60 blur-3xl"
        aria-hidden="true"
      />
      <div className="relative z-10 mx-auto flex max-w-xl flex-col items-center">
        <span
          className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-accent-soft text-accent-soft-ink"
          style={{ boxShadow: "0 12px 30px rgba(37, 99, 235, 0.18)" }}
          aria-hidden="true"
        >
          {icon}
        </span>
        {eyebrow && <p className="eyebrow mt-5">{eyebrow}</p>}
        {headingLevel === 1 ? (
          <h1 className="mt-2 text-[1.9rem] leading-[1.06] text-ink sm:text-4xl">{title}</h1>
        ) : (
          <h2 className="mt-2 text-[1.9rem] leading-[1.06] text-ink sm:text-4xl">{title}</h2>
        )}
        <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">{description}</p>
        {actions && (
          <div className="mt-7 flex w-full flex-col items-stretch justify-center gap-3 min-[440px]:w-auto min-[440px]:flex-row min-[440px]:flex-wrap">
            {actions}
          </div>
        )}
        {note && <p className="mt-5 max-w-md text-xs leading-relaxed text-muted">{note}</p>}
      </div>
    </section>
  );
}
