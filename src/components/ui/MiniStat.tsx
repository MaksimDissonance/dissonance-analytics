/** Мини-показатель в hero: подпись сверху, крупное значение снизу. */
export function MiniStat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div>
      <dt className="text-[0.68rem] font-bold uppercase tracking-[0.12em] text-muted">{label}</dt>
      <dd className="mt-1 text-2xl font-extrabold tracking-[-0.02em] text-ink num">
        {value}
        {unit && <span className="ml-1.5 text-sm font-semibold text-muted">{unit}</span>}
      </dd>
    </div>
  );
}
