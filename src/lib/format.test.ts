import { describe, expect, it } from "vitest";
import {
  formatBytes,
  formatCompactMoney,
  formatDateRu,
  formatMoney,
  formatNumber,
  formatPercent,
  formatUnitPrice,
  pluralRu,
} from "./format";

const NBSP = "\u00A0";
const MINUS = "\u2212";

describe("formatNumber", () => {
  it("groups thousands with non-breaking spaces", () => {
    expect(formatNumber(1234567)).toBe(`1${NBSP}234${NBSP}567`);
    expect(formatNumber(999)).toBe("999");
    expect(formatNumber(1000)).toBe(`1${NBSP}000`);
  });

  it("uses the typographic minus for negative values", () => {
    expect(formatNumber(-1234567)).toBe(`${MINUS}1${NBSP}234${NBSP}567`);
  });

  it("formats zero", () => {
    expect(formatNumber(0)).toBe("0");
    expect(formatNumber(-0)).toBe("0");
  });

  it("handles fractional values with comma and rounding", () => {
    expect(formatNumber(1234.5)).toBe(`1${NBSP}235`);
    expect(formatNumber(1234.4)).toBe(`1${NBSP}234`);
    expect(formatNumber(1234.5, { maximumFractionDigits: 1 })).toBe(`1${NBSP}234,5`);
    expect(formatNumber(12.344, { maximumFractionDigits: 2 })).toBe("12,34");
    expect(formatNumber(0.5, { minimumFractionDigits: 2, maximumFractionDigits: 2 })).toBe(
      "0,50",
    );
    expect(formatNumber(0.5, { minimumFractionDigits: 1, maximumFractionDigits: 2 })).toBe("0,5");
  });

  it("returns a dash for non-finite values", () => {
    expect(formatNumber(Number.NaN)).toBe("—");
    expect(formatNumber(Number.POSITIVE_INFINITY)).toBe("—");
  });
});

describe("formatMoney", () => {
  it("formats whole rubles with non-breaking spaces", () => {
    expect(formatMoney(1234567)).toBe(`1${NBSP}234${NBSP}567${NBSP}₽`);
    expect(formatMoney(1234.56)).toBe(`1${NBSP}235${NBSP}₽`);
    expect(formatMoney(0)).toBe(`0${NBSP}₽`);
  });

  it("formats negative amounts with the typographic minus", () => {
    expect(formatMoney(-321769)).toBe(`${MINUS}321${NBSP}769${NBSP}₽`);
    expect(formatMoney(-495471)).toBe(`${MINUS}495${NBSP}471${NBSP}₽`);
  });

  it("shows a plus sign only when asked and only for positive values", () => {
    expect(formatMoney(1240216, { sign: true })).toBe(`+1${NBSP}240${NBSP}216${NBSP}₽`);
    expect(formatMoney(-1240216, { sign: true })).toBe(`${MINUS}1${NBSP}240${NBSP}216${NBSP}₽`);
    expect(formatMoney(0, { sign: true })).toBe(`0${NBSP}₽`);
    expect(formatMoney(1240216)).toBe(`1${NBSP}240${NBSP}216${NBSP}₽`);
  });

  it("does not produce a negative zero", () => {
    expect(formatMoney(-0.4)).toBe(`0${NBSP}₽`);
    expect(formatMoney(-0.4, { sign: true })).toBe(`0${NBSP}₽`);
  });

  it("returns a dash for non-finite values", () => {
    expect(formatMoney(Number.NaN)).toBe("—");
    expect(formatMoney(Number.NEGATIVE_INFINITY)).toBe("—");
  });
});

describe("formatCompactMoney", () => {
  it("formats millions with up to two decimals and drops trailing zeros", () => {
    expect(formatCompactMoney(1240216)).toBe(`1,24 млн${NBSP}₽`);
    expect(formatCompactMoney(1400000)).toBe(`1,4 млн${NBSP}₽`);
    expect(formatCompactMoney(2000000)).toBe(`2 млн${NBSP}₽`);
    expect(formatCompactMoney(128400000)).toBe(`128,4 млн${NBSP}₽`);
    expect(formatCompactMoney(13824036)).toBe(`13,82 млн${NBSP}₽`);
  });

  it("formats thousands as whole thousands", () => {
    expect(formatCompactMoney(584149)).toBe(`584 тыс.${NBSP}₽`);
    expect(formatCompactMoney(524149)).toBe(`524 тыс.${NBSP}₽`);
    expect(formatCompactMoney(696674)).toBe(`697 тыс.${NBSP}₽`);
    expect(formatCompactMoney(12345)).toBe(`12 тыс.${NBSP}₽`);
    expect(formatCompactMoney(999499)).toBe(`999 тыс.${NBSP}₽`);
  });

  it("promotes values that round up to the next unit", () => {
    expect(formatCompactMoney(999999)).toBe(`1 млн${NBSP}₽`);
    expect(formatCompactMoney(999999999)).toBe(`1 млрд${NBSP}₽`);
  });

  it("formats billions", () => {
    expect(formatCompactMoney(2500000000)).toBe(`2,5 млрд${NBSP}₽`);
  });

  it("formats small amounts as plain rubles", () => {
    expect(formatCompactMoney(950)).toBe(`950${NBSP}₽`);
    expect(formatCompactMoney(0)).toBe(`0${NBSP}₽`);
    expect(formatCompactMoney(999.6)).toBe(`1${NBSP}000${NBSP}₽`);
  });

  it("handles negative values and the plus sign option", () => {
    expect(formatCompactMoney(-495471)).toBe(`${MINUS}495 тыс.${NBSP}₽`);
    expect(formatCompactMoney(-3580000)).toBe(`${MINUS}3,58 млн${NBSP}₽`);
    expect(formatCompactMoney(524149, { sign: true })).toBe(`+524 тыс.${NBSP}₽`);
    expect(formatCompactMoney(-495471, { sign: true })).toBe(`${MINUS}495 тыс.${NBSP}₽`);
    expect(formatCompactMoney(0, { sign: true })).toBe(`0${NBSP}₽`);
    expect(formatCompactMoney(-0.2, { sign: true })).toBe(`0${NBSP}₽`);
    expect(formatCompactMoney(Number.NaN)).toBe("—");
  });
});

describe("formatPercent", () => {
  it("formats fractions as Russian percentages", () => {
    expect(formatPercent(0.107664)).toBe("10,8%");
    expect(formatPercent(0.343768)).toBe("34,4%");
    expect(formatPercent(0.166075)).toBe("16,6%");
    expect(formatPercent(0.5)).toBe("50,0%");
  });

  it("respects the digits argument", () => {
    expect(formatPercent(0.8902, 0)).toBe("89%");
    expect(formatPercent(0.107664, 2)).toBe("10,77%");
    expect(formatPercent(1, 0)).toBe("100%");
    expect(formatPercent(0)).toBe("0,0%");
  });

  it("handles negative values without producing a negative zero", () => {
    expect(formatPercent(-0.016932)).toBe(`${MINUS}1,7%`);
    expect(formatPercent(-0.0001)).toBe("0,0%");
    expect(formatPercent(Number.NaN)).toBe("—");
  });

  it("shows a plus sign only when asked and only for positive values", () => {
    expect(formatPercent(0.108, 1, { sign: true })).toBe("+10,8%");
    expect(formatPercent(-0.016932, 1, { sign: true })).toBe(`${MINUS}1,7%`);
    expect(formatPercent(0, 1, { sign: true })).toBe("0,0%");
  });
});

describe("formatUnitPrice", () => {
  it("formats a price per unit with two decimals", () => {
    expect(formatUnitPrice(2141.28)).toBe(`2${NBSP}141,28${NBSP}₽/шт`);
    expect(formatUnitPrice(240.01)).toBe(`240,01${NBSP}₽/шт`);
    expect(formatUnitPrice(247)).toBe(`247,00${NBSP}₽/шт`);
  });

  it("returns a dash for non-finite values", () => {
    expect(formatUnitPrice(Number.NaN)).toBe("—");
  });
});

describe("formatDateRu", () => {
  it("formats an ISO timestamp in Russian and stays in UTC", () => {
    expect(formatDateRu("2026-12-26T09:00:00.000Z")).toBe("26 декабря 2026 г.");
    expect(formatDateRu("2026-09-01T23:30:00.000Z")).toBe("1 сентября 2026 г.");
  });

  it("returns a dash for an invalid date", () => {
    expect(formatDateRu("not-a-date")).toBe("—");
  });
});

describe("formatBytes", () => {
  it("formats bytes, kilobytes and megabytes with a comma and no trailing zeros", () => {
    expect(formatBytes(0)).toBe(`0${NBSP}Б`);
    expect(formatBytes(512)).toBe(`512${NBSP}Б`);
    expect(formatBytes(1024)).toBe(`1${NBSP}КБ`);
    expect(formatBytes(1536)).toBe(`1,5${NBSP}КБ`);
    expect(formatBytes(10 * 1024 * 1024)).toBe(`10${NBSP}МБ`);
    expect(formatBytes(2.34 * 1024 * 1024)).toBe(`2,3${NBSP}МБ`);
  });

  it("promotes values that round up to the next unit", () => {
    expect(formatBytes(1024 * 1024 - 1)).toBe(`1${NBSP}МБ`);
  });

  it("returns a dash for negative or non-finite values", () => {
    expect(formatBytes(-1)).toBe("—");
    expect(formatBytes(Number.NaN)).toBe("—");
  });
});

describe("pluralRu", () => {
  const forms: [string, string, string] = ["товар", "товара", "товаров"];

  it("picks the Russian plural form", () => {
    expect(pluralRu(1, ...forms)).toBe("товар");
    expect(pluralRu(2, ...forms)).toBe("товара");
    expect(pluralRu(4, ...forms)).toBe("товара");
    expect(pluralRu(5, ...forms)).toBe("товаров");
    expect(pluralRu(11, ...forms)).toBe("товаров");
    expect(pluralRu(12, ...forms)).toBe("товаров");
    expect(pluralRu(14, ...forms)).toBe("товаров");
    expect(pluralRu(21, ...forms)).toBe("товар");
    expect(pluralRu(22, ...forms)).toBe("товара");
    expect(pluralRu(112, ...forms)).toBe("товаров");
    expect(pluralRu(0, ...forms)).toBe("товаров");
    expect(pluralRu(101, ...forms)).toBe("товар");
  });
});
