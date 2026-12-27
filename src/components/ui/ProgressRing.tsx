import { cn } from "@/lib/cn";

export interface ProgressRingProps {
  value: number;
  max?: number;
  size?: number;
  stroke?: number;
  color?: string;
  trackColor?: string;
  /** Крупное число в центре; по умолчанию — округлённое value. */
  display?: string;
  /** Маленький суффикс рядом с числом, например «%». */
  suffix?: string;
  /** Подпись под числом внутри кольца. */
  caption?: string;
  ariaLabel?: string;
  className?: string;
}

/**
 * Кольцо прогресса на SVG. При size < 44 текст внутри не выводится —
 * остаётся только доступное описание (aria-label).
 */
export function ProgressRing({
  value,
  max = 100,
  size = 96,
  stroke = 9,
  color = "var(--accent)",
  trackColor = "var(--border)",
  display,
  suffix,
  caption,
  ariaLabel,
  className,
}: ProgressRingProps) {
  const safeMax = max > 0 ? max : 100;
  const clamped = Math.max(0, Math.min(Number.isFinite(value) ? value : 0, safeMax));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const dash = (circumference * clamped) / safeMax;
  const showText = size >= 44;
  const label = ariaLabel ?? `${Math.round(clamped)} из ${Math.round(safeMax)}${caption ? ` — ${caption}` : ""}`;

  return (
    <span
      className={cn("relative inline-flex shrink-0 items-center justify-center", className)}
      style={{ width: size, height: size }}
      role="img"
      aria-label={label}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={trackColor} strokeWidth={stroke} />
        {dash > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${dash} ${circumference - dash}`}
          />
        )}
      </svg>
      {showText && (
        <span className="absolute inset-0 flex flex-col items-center justify-center" aria-hidden="true">
          <span
            className="flex items-baseline font-extrabold leading-none tracking-[-0.03em] text-ink num"
            style={{ fontSize: Math.round(size * 0.27) }}
          >
            {display ?? Math.round(clamped)}
            {suffix && (
              <span className="font-extrabold text-muted" style={{ fontSize: "0.52em" }}>
                {suffix}
              </span>
            )}
          </span>
          {caption && (
            <span
              className="mt-1 font-semibold leading-none text-muted"
              style={{ fontSize: Math.max(9, Math.round(size * 0.105)) }}
            >
              {caption}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
