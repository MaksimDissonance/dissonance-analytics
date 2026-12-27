import type { SkuStatus } from "@/lib/audit-types";
import { STATUS_COLORS } from "@/lib/status";
import { cn } from "@/lib/cn";

/** Статус SKU: цветная точка + подпись из данных (statusLabel). */
export function StatusBadge({
  status,
  label,
  className,
  dot = true,
}: {
  status: SkuStatus;
  label: string;
  className?: string;
  dot?: boolean;
}) {
  const color = STATUS_COLORS[status] ?? "var(--muted)";
  return (
    <span className={cn("badge status-badge", className)} data-status={status}>
      {dot && <span className="dot" style={{ background: color }} aria-hidden="true" />}
      {label}
    </span>
  );
}
