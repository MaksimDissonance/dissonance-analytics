import Link from "next/link";
import { cn } from "@/lib/cn";

/** Логотип «Диссонанс Analytics»: синий знак с белой ломаной и двухстрочный wordmark. */
export function Logo({
  href = "/",
  compact = false,
  className,
  ariaLabel = "Диссонанс Analytics — на главную",
}: {
  href?: string;
  compact?: boolean;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <Link
      href={href}
      aria-label={ariaLabel}
      className={cn("inline-flex shrink-0 items-center gap-2.5 rounded-full no-underline", className)}
    >
      <span
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] text-white"
        style={{ background: "var(--accent)", boxShadow: "0 6px 16px rgba(37, 99, 235, 0.28)" }}
        aria-hidden="true"
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
          <path
            d="M4.5 17.5 9.5 11.5 13.5 13.8 19.5 6.5"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="19.5" cy="6.5" r="1.7" fill="currentColor" />
        </svg>
      </span>
      {!compact && (
        <span className="flex flex-col justify-center leading-none">
          <span className="text-[1.08rem] font-extrabold leading-none tracking-[-0.045em] text-ink">
            диссонанс
          </span>
          <span className="mt-0.5 text-[0.56rem] font-extrabold uppercase leading-none tracking-[0.24em] text-accent">
            analytics
          </span>
        </span>
      )}
    </Link>
  );
}
