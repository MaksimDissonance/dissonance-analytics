import type { ReactNode } from "react";

/** Строка «драйвера» в карточке итога: иконка, подпись и значение. */
export function DriverRow({
  icon,
  label,
  value,
  title,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  title?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="flex min-w-0 items-center gap-2 text-muted">
        <span className="inline-flex shrink-0 text-accent" aria-hidden="true">
          {icon}
        </span>
        <span className="truncate">{label}</span>
      </dt>
      <dd className="shrink-0 font-extrabold text-ink num" title={title}>
        {value}
      </dd>
    </div>
  );
}
