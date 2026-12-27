import { Info } from "lucide-react";
import type { AuditData } from "@/lib/audit-types";
import { STATUS_LABELS } from "@/lib/audit-types";
import {
  buildProfitMapDomain,
  deriveOverview,
  type ProfitMapDomain,
  type ProfitMapPoint,
} from "@/lib/audit-view";
import { cn } from "@/lib/cn";
import {
  formatCompactMoney,
  formatMoney,
  formatNumber,
  formatPercent,
  pluralRu,
} from "@/lib/format";
import {
  STATUS_COLORS,
  STATUS_COUNT_KEY,
  STATUS_DESCRIPTIONS,
  STATUS_LEGEND_ORDER,
} from "@/lib/status";
import { SectionHeading } from "@/components/ui/SectionHeading";

type ScatterVariant = "mobile" | "desktop";

interface ScatterLayout {
  width: number;
  height: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  ticks: number;
  minR: number;
  maxR: number;
  tickFont: number;
  zoneFont: number;
  labelFont: number;
  labelSubFont: number;
  /** Повёрнутый заголовок оси Y; на мобильном вместо него HTML-подпись. */
  yTitle: boolean;
}

const LAYOUTS: Record<ScatterVariant, ScatterLayout> = {
  mobile: {
    width: 340,
    height: 334,
    left: 36,
    right: 12,
    top: 20,
    bottom: 44,
    ticks: 4,
    minR: 4,
    maxR: 9.5,
    tickFont: 12,
    zoneFont: 12.5,
    labelFont: 12.5,
    labelSubFont: 11,
    yTitle: false,
  },
  desktop: {
    width: 660,
    height: 460,
    left: 48,
    right: 22,
    top: 30,
    bottom: 48,
    ticks: 5,
    minR: 5,
    maxR: 12,
    tickFont: 12,
    zoneFont: 13,
    labelFont: 12,
    labelSubFont: 10.5,
    yTitle: true,
  },
};

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.min(Math.max(value, min), max);
}

function makeTicks(min: number, max: number, step: number): number[] {
  if (!(step > 0) || !Number.isFinite(min) || !Number.isFinite(max) || max < min) {
    return [min, max];
  }
  const count = Math.max(0, Math.min(40, Math.round((max - min) / step)));
  const ticks: number[] = [];
  for (let index = 0; index <= count; index++) {
    const value = min + index * step;
    ticks.push(Math.abs(value) < 1e-9 ? 0 : Number(value.toFixed(6)));
  }
  return ticks;
}

function tickText(value: number): string {
  return formatNumber(value, { maximumFractionDigits: 1 });
}

/**
 * Scatter «Карта прибыльности» на чистом SVG (без клиентского JS).
 * Два варианта вёрстки — компактный мобильный и подробный десктопный —
 * чтобы подписи оставались читаемыми при любой ширине экрана.
 */
export function ProfitScatter({
  audit,
  variant = "desktop",
  domain: externalDomain,
  className,
}: {
  audit: Pick<AuditData, "skus" | "summary">;
  variant?: ScatterVariant;
  domain?: ProfitMapDomain;
  className?: string;
}) {
  const layout = LAYOUTS[variant];
  const domain = externalDomain ?? buildProfitMapDomain(audit, layout.ticks);
  if (!domain) return null;

  const { points, xMax, xStep, yMin, yMax, yStep, negativeCount } = domain;
  const { width, height, left, right, top, bottom } = layout;
  const plotW = width - left - right;
  const plotH = height - top - bottom;
  const plotBottom = top + plotH;
  const plotRight = left + plotW;
  const xSpan = xMax > 0 ? xMax : 1;
  const ySpan = yMax - yMin > 0 ? yMax - yMin : 1;

  const sx = (x: number) => left + (clamp(x, 0, xMax) / xSpan) * plotW;
  const sy = (y: number) => top + ((yMax - clamp(y, yMin, yMax)) / ySpan) * plotH;
  const zeroY = sy(0);
  const hasNegativeZone = yMin < 0;

  const xTicks = makeTicks(0, xMax, xStep);
  const yTicks = makeTicks(yMin, yMax, yStep);

  const radiusOf = (point: ProfitMapPoint) =>
    layout.minR + (layout.maxR - layout.minR) * clamp(point.sizeFactor, 0, 1);
  const sortedPoints = [...points].sort((a, b) => radiusOf(a) - radiusOf(b));

  const labelCodes = new Set(deriveOverview(audit).topProfitSkus.map((sku) => sku.sku));
  const labelPoints = points.filter((point) => labelCodes.has(point.sku.sku));

  const totalCount = points.length;
  const zoneLabelY = Math.min(
    plotBottom - layout.zoneFont * 0.7,
    zeroY + Math.max(layout.zoneFont * 1.5, (plotBottom - zeroY) * 0.58),
  );

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={cn("profit-scatter", className)}
      role="img"
      aria-label={`Карта прибыльности: ${totalCount} ${pluralRu(totalCount, "товар", "товара", "товаров")}. По горизонтали — доля выручки, по вертикали — доля прибыли после склада. ${negativeCount > 0 ? `${negativeCount} ${pluralRu(negativeCount, "товар", "товара", "товаров")} ниже нуля.` : "Все товары выше нуля."}`}
    >
      <title>Карта прибыльности ассортимента</title>
      <desc>
        {`Горизонтальная ось — доля выручки товара в процентах, вертикальная — доля прибыли после склада. ${negativeCount} ${pluralRu(negativeCount, "товар расположен", "товара расположены", "товаров расположены")} ниже нуля и уменьшают общую прибыль.`}
      </desc>

      {hasNegativeZone && (
        <rect
          x={left}
          y={zeroY}
          width={plotW}
          height={Math.max(0, plotBottom - zeroY)}
          fill="#E11D48"
          opacity={0.055}
        />
      )}

      {yTicks.map((tick) => {
        const y = sy(tick);
        const isZero = Math.abs(tick) < 1e-9;
        return (
          <g key={`y-tick-${tick}`}>
            {!isZero && (
              <line x1={left} x2={plotRight} y1={y} y2={y} stroke="var(--border)" strokeWidth={1} />
            )}
            <text
              x={left - 8}
              y={y + layout.tickFont * 0.36}
              textAnchor="end"
              fontSize={layout.tickFont}
              fontWeight={600}
              fill="var(--muted)"
            >
              {tickText(tick)}
            </text>
          </g>
        );
      })}

      {xTicks.map((tick) => {
        const x = sx(tick);
        return (
          <g key={`x-tick-${tick}`}>
            {tick > 0 && (
              <line
                x1={x}
                x2={x}
                y1={top}
                y2={plotBottom}
                stroke="var(--border)"
                strokeWidth={1}
                opacity={0.55}
              />
            )}
            <text
              x={x}
              y={plotBottom + layout.tickFont + 4}
              textAnchor="middle"
              fontSize={layout.tickFont}
              fontWeight={600}
              fill="var(--muted)"
            >
              {tickText(tick)}
            </text>
          </g>
        );
      })}

      <line x1={left} x2={left} y1={top} y2={plotBottom} stroke="var(--border)" strokeWidth={1} />
      <line
        x1={left}
        x2={plotRight}
        y1={plotBottom}
        y2={plotBottom}
        stroke="var(--border)"
        strokeWidth={1}
      />
      <line x1={left} x2={plotRight} y1={zeroY} y2={zeroY} stroke="#98A2B3" strokeWidth={1.4} />

      <g
        pointerEvents="none"
        fontWeight={800}
        fontSize={layout.zoneFont}
        stroke="var(--surface)"
        strokeWidth={3}
        strokeLinejoin="round"
        strokeOpacity={0.8}
        paintOrder="stroke"
      >
        <text x={left + 8} y={top + layout.zoneFont * 0.95} textAnchor="start" fill="var(--accent)" fillOpacity={0.55}>
          Лидеры по прибыли
        </text>
        <text
          x={plotRight - 6}
          y={zeroY - layout.zoneFont * 0.55}
          textAnchor="end"
          fill="var(--muted)"
          fillOpacity={0.8}
        >
          Мало прибыли
        </text>
        {hasNegativeZone && (
          <text x={plotRight - 6} y={zoneLabelY} textAnchor="end" fill="#E11D48" fillOpacity={0.6}>
            Зона риска
          </text>
        )}
      </g>

      {sortedPoints.map((point) => {
        const cx = sx(point.x);
        const cy = sy(point.y);
        const r = radiusOf(point);
        const color = STATUS_COLORS[point.sku.status] ?? "#94A3B8";
        return (
          <g key={point.sku.sku} className="scatter-point">
            <circle cx={cx} cy={cy} r={r} fill={color} fillOpacity={0.24} stroke={color} strokeWidth={1.8} />
            <title>
              {`${point.sku.sku} · ${point.sku.name}: прибыль после склада ${formatMoney(point.sku.fullProfit)}, прибыльность ${formatPercent(point.sku.fullMargin)}`}
            </title>
          </g>
        );
      })}

      {labelPoints.map((point) => {
        const cx = sx(point.x);
        const cy = sy(point.y);
        const r = radiusOf(point);
        const amount = formatCompactMoney(point.sku.fullProfit, { sign: true });
        const halfWidth =
          Math.max(
            point.sku.sku.length * layout.labelFont * 0.34,
            amount.length * layout.labelSubFont * 0.33,
          ) + 4;
        const lx = clamp(cx, left + halfWidth, plotRight - halfWidth);
        const gap = 7;
        const lineGap = layout.labelSubFont + 1.5;
        const amountAboveY = cy - r - gap;
        const codeAboveY = amountAboveY - lineGap;
        const fitsAbove = codeAboveY - layout.labelFont >= top + 2;
        const codeY = fitsAbove ? codeAboveY : cy + r + gap + layout.labelFont;
        const amountY = fitsAbove ? amountAboveY : codeY + lineGap;
        const amountFill = point.sku.fullProfit < 0 ? "var(--danger)" : "var(--muted)";
        return (
          <g key={`label-${point.sku.sku}`} pointerEvents="none">
            <text
              x={lx}
              y={codeY}
              textAnchor="middle"
              fontSize={layout.labelFont}
              fontWeight={800}
              fill="var(--ink)"
              stroke="var(--surface)"
              strokeWidth={3}
              strokeLinejoin="round"
              paintOrder="stroke"
            >
              {point.sku.sku}
            </text>
            <text
              x={lx}
              y={amountY}
              textAnchor="middle"
              fontSize={layout.labelSubFont}
              fontWeight={700}
              fill={amountFill}
              stroke="var(--surface)"
              strokeWidth={3}
              strokeLinejoin="round"
              paintOrder="stroke"
            >
              {amount}
            </text>
          </g>
        );
      })}

      <text
        x={left + plotW / 2}
        y={height - 7}
        textAnchor="middle"
        fontSize={layout.tickFont}
        fontWeight={600}
        fill="var(--muted)"
      >
        Доля выручки, %
      </text>
      {layout.yTitle && (
        <text
          transform={`translate(13 ${top + plotH / 2}) rotate(-90)`}
          textAnchor="middle"
          fontSize={layout.tickFont}
          fontWeight={600}
          fill="var(--muted)"
        >
          Доля прибыли после склада, %
        </text>
      )}
    </svg>
  );
}

/** Секция «Карта прибыльности»: объяснение, легенда статусов и SVG-диаграмма. */
export function ProfitMap({ audit }: { audit: AuditData }) {
  const { summary, skus } = audit;
  const domainInfo = buildProfitMapDomain(audit, LAYOUTS.desktop.ticks);
  const counts = summary.counts;

  return (
    <section id="profit-map" aria-labelledby="map-title">
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,0.78fr)_minmax(0,1.22fr)] lg:gap-8">
        <div className="min-w-0 lg:pt-1">
          <SectionHeading
            id="map-title"
            eyebrow="Карта прибыльности"
            title="Кто зарабатывает, а кто теряет"
            description="По горизонтали — доля выручки, по вертикали — доля прибыли после склада. Точки ниже нуля съедают чужую прибыль."
          />

          <ul
            className="mt-6 grid gap-2 min-[440px]:grid-cols-2 lg:grid-cols-1"
            aria-label="Статусы товаров"
          >
            {STATUS_LEGEND_ORDER.map((status) => (
              <li
                key={status}
                className="flex items-center justify-between gap-3 rounded-xl bg-surface-2/70 px-3 py-2 text-sm"
                title={STATUS_DESCRIPTIONS[status]}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="dot"
                    style={{ background: STATUS_COLORS[status] }}
                    aria-hidden="true"
                  />
                  <span className="truncate font-semibold text-ink">{STATUS_LABELS[status]}</span>
                </span>
                <span className="shrink-0 text-xs font-bold text-muted num">
                  {counts[STATUS_COUNT_KEY[status]]}
                </span>
              </li>
            ))}
          </ul>

          {summary.top10ProfitShare !== null && (
            <p className="mt-4 flex items-start gap-2 text-sm leading-relaxed text-muted">
              <Info size={16} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
              <span>
                Топ-10 товаров дают{" "}
                <span className="font-bold text-ink">{formatPercent(summary.top10ProfitShare)}</span>{" "}
                прибыли после склада.
              </span>
            </p>
          )}
        </div>

        <div className="card min-w-0 p-3 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-1 pb-2 text-xs font-semibold text-muted">
            <span>Размер точки — доля выручки товара</span>
            <span className="num">
              {skus.length} {pluralRu(skus.length, "товар", "товара", "товаров")}
              {domainInfo && domainInfo.negativeCount > 0 ? ` · ${domainInfo.negativeCount} ниже нуля` : ""}
            </span>
          </div>

          {domainInfo ? (
            <>
              <p className="px-1 pb-2 text-[0.7rem] font-semibold leading-snug text-muted sm:hidden">
                По вертикали — доля прибыли после склада, % · по горизонтали — доля выручки, %
              </p>
              <div className="sm:hidden">
                <ProfitScatter audit={audit} variant="mobile" />
              </div>
              <div className="hidden sm:block">
                <ProfitScatter audit={audit} variant="desktop" />
              </div>
              {domainInfo.axisNote && (
                <p className="mt-2 px-1 text-xs leading-relaxed text-muted">{domainInfo.axisNote}</p>
              )}
            </>
          ) : (
            <p className="px-1 py-10 text-center text-sm text-muted">
              В расчёте нет товаров, чтобы построить карту.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
