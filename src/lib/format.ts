const NBSP = "\u00A0";
const MINUS = "\u2212";
const DASH = "—";

export interface NumberFormatOptions {
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
}

export interface SignFormatOptions {
  /** Показывать «+» у положительных значений. Минус ставится всегда. */
  sign?: boolean;
}

function isFiniteNumber(value: number): boolean {
  return typeof value === "number" && Number.isFinite(value);
}

/** Округляет половину вверх по модулю и никогда не возвращает «−0». */
function roundTo(value: number, digits: number): number {
  if (!isFiniteNumber(value)) return Number.NaN;
  const factor = 10 ** digits;
  const rounded = Math.round((Math.abs(value) + Number.EPSILON * Math.abs(value) * 4) * factor) / factor;
  if (rounded === 0) return 0;
  return value < 0 ? -rounded : rounded;
}

function trimFraction(fixed: string): string {
  if (!fixed.includes(".")) return fixed;
  return fixed.replace(/0+$/, "").replace(/\.$/, "");
}

function withComma(fixed: string): string {
  return fixed.replace(".", ",");
}

function signPrefix(value: number, sign?: boolean): string {
  return sign && value > 0 ? "+" : "";
}

function resolveDigits(options: NumberFormatOptions): { min: number; max: number } {
  const max = Math.max(0, Math.min(6, Math.trunc(options.maximumFractionDigits ?? 0)));
  const min = Math.max(0, Math.min(max, Math.trunc(options.minimumFractionDigits ?? 0)));
  return { min, max };
}

/**
 * Форматирует число в русской локали: группы разрядов разделяются неразрывным пробелом,
 * дробная часть — запятой, минус — типографский «−».
 */
export function formatNumber(value: number, options: NumberFormatOptions = {}): string {
  if (!isFiniteNumber(value)) return DASH;
  const { min, max } = resolveDigits(options);
  const rounded = roundTo(value, max);
  const negative = rounded < 0;
  const [intPart, fracRaw = ""] = Math.abs(rounded).toFixed(max).split(".");
  let frac = fracRaw;
  while (frac.length > min && frac.endsWith("0")) frac = frac.slice(0, -1);
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  const body = frac ? `${grouped},${frac}` : grouped;
  return negative ? `${MINUS}${body}` : body;
}

/** Деньги в рублях: `1 234 567 ₽`, `−321 769 ₽`, с `{ sign: true }` — `+1 240 216 ₽`. */
export function formatMoney(value: number, options: SignFormatOptions = {}): string {
  if (!isFiniteNumber(value)) return DASH;
  const rounded = roundTo(value, 0);
  return `${signPrefix(rounded, options.sign)}${formatNumber(rounded)}${NBSP}₽`;
}

interface CompactUnit {
  value: number;
  label: string;
  digits: number;
}

const COMPACT_UNITS: readonly CompactUnit[] = [
  { value: 1_000_000_000, label: "млрд", digits: 2 },
  { value: 1_000_000, label: "млн", digits: 2 },
  { value: 1_000, label: "тыс.", digits: 0 },
];

function compactUnitValue(abs: number, unit: CompactUnit): number {
  return roundTo(abs / unit.value, unit.digits);
}

/** Компактные деньги: `1,24 млн ₽`, `584 тыс. ₽`, `−495 тыс. ₽`, `+524 тыс. ₽`. */
export function formatCompactMoney(value: number, options: SignFormatOptions = {}): string {
  if (!isFiniteNumber(value)) return DASH;
  const abs = Math.abs(value);
  if (abs < 1000) return formatMoney(value, options);

  for (let index = 0; index < COMPACT_UNITS.length; index++) {
    const unit = COMPACT_UNITS[index];
    if (abs < unit.value) continue;
    let scaled = compactUnitValue(abs, unit);
    let target = unit;
    if (scaled >= 1000 && index > 0) {
      target = COMPACT_UNITS[index - 1];
      scaled = compactUnitValue(abs, target);
    }
    const body = withComma(trimFraction(scaled.toFixed(target.digits)));
    const minus = value < 0 ? MINUS : signPrefix(value, options.sign);
    return `${minus}${body} ${target.label}${NBSP}₽`;
  }
  return formatMoney(value, options);
}

/** Цена за штуку с копейками: `246,61 ₽/шт`. */
export function formatUnitPrice(value: number): string {
  if (!isFiniteNumber(value)) return DASH;
  return `${formatNumber(value, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${NBSP}₽/шт`;
}

/** Дата в русском формате по UTC: `2026-12-26T09:00:00.000Z` → `26 декабря 2026 г.`. */
export function formatDateRu(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return DASH;
  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

/** Размер файла: `512 Б`, `15,4 КБ`, `2,3 МБ`. */
export function formatBytes(bytes: number): string {
  if (!isFiniteNumber(bytes) || bytes < 0) return DASH;
  if (bytes < 1024) return `${Math.round(bytes)}${NBSP}Б`;
  const kb = bytes / 1024;
  const kbRounded = Math.round(kb * 10) / 10;
  if (kbRounded < 1024) return `${withComma(trimFraction(kbRounded.toFixed(1)))}${NBSP}КБ`;
  const mb = kb / 1024;
  return `${withComma(trimFraction(mb.toFixed(1)))}${NBSP}МБ`;
}

/** Доли переводятся в проценты: `0.107664` → `10,8%`. */
export function formatPercent(
  fraction: number,
  digits = 1,
  options: SignFormatOptions = {},
): string {
  if (!isFiniteNumber(fraction)) return DASH;
  const safeDigits = Math.max(0, Math.min(4, Math.trunc(digits)));
  const percent = roundTo(fraction * 100, safeDigits);
  const body = formatNumber(Math.abs(percent), {
    minimumFractionDigits: safeDigits,
    maximumFractionDigits: safeDigits,
  });
  const prefix = percent < 0 ? MINUS : signPrefix(percent, options.sign);
  return `${prefix}${body}%`;
}

/** Русские формы множественного числа: `pluralRu(9, "товар", "товара", "товаров")`. */
export function pluralRu(count: number, one: string, few: string, many: string): string {
  const abs = Math.abs(Math.trunc(count));
  const mod10 = abs % 10;
  const mod100 = abs % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}
