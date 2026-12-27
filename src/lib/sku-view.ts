import type { Sku } from "./audit-types";
import { formatMoney, formatNumber, formatPercent } from "./format";

/* ------------------------------------------------------------------ */
/*  Водопад прибыли                                                    */
/* ------------------------------------------------------------------ */

export type WaterfallKind = "total" | "subtract" | "subtotal" | "result";

export interface WaterfallRow {
  key: string;
  label: string;
  amount: number;
  kind: WaterfallKind;
  /** Доля выручки (0..1) для ширины полосы. */
  widthShare: number;
}

export interface WaterfallData {
  rows: WaterfallRow[];
  revenue: number;
  /** Есть ли от чего считать ширину полос (выручка больше нуля). */
  hasScale: boolean;
  /** Сходится ли водопад с полной прибылью SKU (в пределах рубля). */
  reconciles: boolean;
}

/**
 * Прочие переменные расходы не выводятся отдельным полем в JSON-контракте,
 * но входят в `variableCosts` (other_variable_cost). Вычисляем остаток,
 * чтобы водопад сходился до рубля.
 */
export function otherVariableCost(sku: Sku): number {
  return Math.round(
    sku.variableCosts -
      (sku.packagingCost + sku.assemblyCost + sku.deliveryCost + sku.commission + sku.returnsCost),
  );
}

/** Собирает шаги водопада «выручка → полная прибыль» с шириной полос в долях выручки. */
export function buildWaterfall(sku: Sku): WaterfallData {
  const revenue = sku.revenue;
  const hasScale = revenue > 0;
  const width = (amount: number) =>
    hasScale ? Math.min(1, Math.max(0, Math.abs(amount) / revenue)) : 0;
  const rows: WaterfallRow[] = [];
  const push = (key: string, label: string, amount: number, kind: WaterfallKind) => {
    rows.push({ key, label, amount, kind, widthShare: width(amount) });
  };

  push("revenue", "Выручка", sku.revenue, "total");
  push("cogs", "Закупка", sku.cogs, "subtract");
  push("grossProfit", "Прибыль после закупки", sku.grossProfit, "subtotal");
  push("packagingCost", "Упаковка", sku.packagingCost, "subtract");
  push("assemblyCost", "Сборка", sku.assemblyCost, "subtract");
  push("deliveryCost", "Доставка", sku.deliveryCost, "subtract");
  push("commission", "Комиссии", sku.commission, "subtract");
  push("returnsCost", "Возвраты", sku.returnsCost, "subtract");
  const other = otherVariableCost(sku);
  if (other !== 0) {
    push("otherVariable", "Прочие переменные", other, "subtract");
  }
  push(
    "contributionProfit",
    "Прибыль после переменных расходов",
    sku.contributionProfit,
    "subtotal",
  );
  push("storageCost", "Хранение", sku.storageCost, "subtract");
  push("fixedLaborCost", "Постоянные зарплаты склада", sku.fixedLaborCost, "subtract");
  push("fullProfit", "Прибыль после склада", sku.fullProfit, "result");

  const rebuilt =
    revenue -
    sku.cogs -
    sku.packagingCost -
    sku.assemblyCost -
    sku.deliveryCost -
    sku.commission -
    sku.returnsCost -
    other -
    sku.storageCost -
    sku.fixedLaborCost;

  return {
    rows,
    revenue,
    hasScale,
    reconciles: Math.abs(Math.round(rebuilt) - Math.round(sku.fullProfit)) <= 1,
  };
}

/* ------------------------------------------------------------------ */
/*  Драйверы затрат: «Почему так»                                      */
/* ------------------------------------------------------------------ */

export type DriverKey = "cogs" | "delivery" | "storage" | "assembly" | "returns";

export interface ProfitDriver {
  key: DriverKey;
  label: string;
  amount: number;
  shareOfRevenue: number;
  explanation: string;
  isTop: boolean;
}

const DRIVER_ORDER: readonly DriverKey[] = ["cogs", "delivery", "storage", "assembly", "returns"];

const DRIVER_LABELS: Record<DriverKey, string> = {
  cogs: "Закупка",
  delivery: "Доставка",
  storage: "Хранение на складе",
  assembly: "Сборка и упаковка",
  returns: "Возвраты",
};

function isDriverKey(value: string): value is DriverKey {
  return (DRIVER_ORDER as readonly string[]).includes(value);
}

function driverAmount(sku: Sku, key: DriverKey): number {
  switch (key) {
    case "cogs":
      return sku.cogs;
    case "delivery":
      return sku.deliveryCost;
    case "storage":
      return sku.storageCost;
    case "assembly":
      return sku.assemblyCost;
    case "returns":
      return sku.returnsCost;
  }
}

function driverExplanation(sku: Sku, key: DriverKey, isTop: boolean, share: number): string {
  if (sku.revenue <= 0) return "Выручка равна нулю — долю расходов посчитать нельзя.";
  const shareText = formatPercent(share, 0);
  switch (key) {
    case "cogs":
      return isTop
        ? `Закупка забирает ${shareText} выручки — самая крупная статья расходов.`
        : `Закупка забирает ${shareText} выручки.`;
    case "delivery":
      return isTop && share >= 0.2
        ? `Доставка забирает ${shareText} выручки — из-за неё прибыль тает быстрее всего.`
        : `Доставка забирает ${shareText} выручки.`;
    case "storage": {
      const areaDays = formatNumber(sku.areaDays, { maximumFractionDigits: 1 });
      const estimate = sku.qualityEstimated ? " Данные по хранению — оценка." : "";
      return isTop && share >= 0.15
        ? `Хранение забирает ${shareText} выручки — товар долго лежит на складе (${areaDays} площадь·дней).${estimate}`
        : `Хранение — ${shareText} выручки; запас лежит ${areaDays} площадь·дней.${estimate}`;
    }
    case "assembly":
      return `Сборка и упаковка — ${shareText} выручки; ${formatNumber(sku.minutes, { maximumFractionDigits: 1 })} минут сборки и упаковки на товар.`;
    case "returns":
      return `Возвраты — ${shareText} выручки; доля возвратов ${formatPercent(sku.returnRate)}.`;
  }
}

/**
 * topDriver из расчёта + до трёх самых крупных статей из доставки, хранения,
 * сборки и возвратов. Все доли считаются от выручки SKU.
 */
export function buildDrivers(sku: Sku): ProfitDriver[] {
  const topKey: DriverKey | null = isDriverKey(sku.topDriver.key) ? sku.topDriver.key : null;
  const candidates = DRIVER_ORDER.filter((key) => key !== topKey)
    .map((key) => ({ key, amount: driverAmount(sku, key) }))
    .filter((item) => item.amount > 0)
    .sort(
      (a, b) => b.amount - a.amount || DRIVER_ORDER.indexOf(a.key) - DRIVER_ORDER.indexOf(b.key),
    )
    .slice(0, 3);

  const drivers: ProfitDriver[] = [];
  if (topKey) {
    const share = sku.revenue > 0 ? sku.topDriver.amount / sku.revenue : 0;
    drivers.push({
      key: topKey,
      label: sku.topDriver.label || DRIVER_LABELS[topKey],
      amount: sku.topDriver.amount,
      shareOfRevenue: share,
      isTop: true,
      explanation: driverExplanation(sku, topKey, true, share),
    });
  }
  for (const item of candidates) {
    const share = sku.revenue > 0 ? item.amount / sku.revenue : 0;
    drivers.push({
      key: item.key,
      label: DRIVER_LABELS[item.key],
      amount: item.amount,
      shareOfRevenue: share,
      isTop: false,
      explanation: driverExplanation(sku, item.key, false, share),
    });
  }
  return drivers;
}

/* ------------------------------------------------------------------ */
/*  Основание расчёта                                                  */
/* ------------------------------------------------------------------ */

export interface BasisRow {
  key: string;
  label: string;
  amount: number;
  /** Доля выручки; null, если выручка равна нулю. */
  shareOfRevenue: number | null;
  formula: string;
  source: string;
  /** Строка опирается на оценённый драйвер (qualityEstimated). */
  estimated: boolean;
}

/** Строки блока «Основание расчёта»: компоненты, формулы и источники. */
export function buildBasisRows(sku: Sku): BasisRow[] {
  const share = (amount: number) => (sku.revenue > 0 ? amount / sku.revenue : null);
  const estimated = sku.qualityEstimated;
  const rows: BasisRow[] = [];
  const push = (
    key: string,
    label: string,
    amount: number,
    formula: string,
    source: string,
    isEstimated = false,
  ) => {
    rows.push({
      key,
      label,
      amount,
      shareOfRevenue: share(amount),
      formula,
      source,
      estimated: isEstimated,
    });
  };

  push(
    "revenue",
    "Выручка",
    sku.revenue,
    "grossRevenue − discount − returnsAmount",
    `Лист «Продажи»: брутто ${formatMoney(sku.grossRevenue)}, скидка ${formatMoney(sku.discount)}, возвраты ${formatMoney(sku.returnsAmount)}.`,
  );
  push("cogs", "Закупка", sku.cogs, "cogs_total", "Лист «Продажи», закупка партии.");
  push(
    "grossProfit",
    "Прибыль после закупки",
    sku.grossProfit,
    "revenue − cogs",
    "Выручка минус закупка.",
  );
  push(
    "packagingCost",
    "Упаковка",
    sku.packagingCost,
    "packaging_cost",
    "Лист «Продажи», упаковка.",
  );
  push(
    "assemblyCost",
    "Сборка",
    sku.assemblyCost,
    "pick_pack_min × стоимость минуты",
    `${formatNumber(sku.minutes, { maximumFractionDigits: 1 })} минут сборки и упаковки × стоимость минуты из параметров.`,
  );
  push(
    "deliveryCost",
    "Доставка",
    sku.deliveryCost,
    "delivery_cost",
    "Лист «Продажи», доставка.",
  );
  push(
    "commission",
    "Комиссии",
    sku.commission,
    "commission_amount",
    "Лист «Продажи», комиссии каналов.",
  );
  push(
    "returnsCost",
    "Возвраты",
    sku.returnsCost,
    "return_processing_cost",
    `Лист «Продажи», обработка возвратов; доля возвратов ${formatPercent(sku.returnRate)}.`,
  );
  const other = otherVariableCost(sku);
  if (other !== 0) {
    push(
      "otherVariable",
      "Прочие переменные",
      other,
      "other_variable_cost",
      "Лист «Продажи», прочие переменные расходы.",
    );
  }
  push(
    "variableCosts",
    "Переменные расходы",
    sku.variableCosts,
    "упаковка + сборка + доставка + комиссии + возвраты + прочие",
    "Сумма переменных расходов на товар.",
  );
  push(
    "contributionProfit",
    "Прибыль после переменных расходов",
    sku.contributionProfit,
    "grossProfit − variableCosts",
    "Прибыль после закупки минус переменные расходы.",
  );
  push(
    "storageCost",
    "Хранение",
    sku.storageCost,
    "пул «Склад» × area_days / Σ area_days",
    `Расходы склада делим по показателю «Площадь × дни хранения»: ${formatNumber(sku.areaDays, { maximumFractionDigits: 1 })} площадь·дней.${estimated ? " Площадь оценена по объёму." : ""}`,
    estimated,
  );
  push(
    "fixedLaborCost",
    "Постоянные зарплаты склада",
    sku.fixedLaborCost,
    "пул ФОТ × pick_pack_min / Σ pick_pack_min",
    `Зарплаты склада делим по показателю «Минуты сборки и упаковки»: ${formatNumber(sku.minutes, { maximumFractionDigits: 1 })} минут.${estimated ? " Показатель рассчитан по оценке." : ""}`,
    estimated,
  );
  push(
    "allocatedIndirect",
    "Расходы склада и зарплат",
    sku.allocatedIndirect,
    "storageCost + fixedLaborCost",
    "Сумма расходов склада и зарплат, отнесённых на товар.",
    estimated,
  );
  push(
    "fullProfit",
    "Прибыль после склада",
    sku.fullProfit,
    "contributionProfit − allocatedIndirect",
    "Прибыль после переменных расходов минус расходы склада и зарплат.",
  );

  return rows;
}
