import { describe, expect, it } from "vitest";
import { STATUS_LABELS, STATUS_ORDER } from "./audit-types";
import {
  BASIS_LABELS,
  QUALITY_META,
  STATUS_DESCRIPTIONS,
  STATUS_LEGEND_ORDER,
} from "./status";

const JARGON = /аудит|SKU|драйвер|марж|донор|балласт|звезд/i;

describe("status copy", () => {
  it("uses plain-language labels for every status", () => {
    expect(STATUS_LABELS).toEqual({
      star: "Лидер по прибыли",
      donor: "Мало прибыли",
      stable: "Стабильный",
      risk: "Съедает прибыль",
      ballast: "Убыток до склада",
    });
    expect(STATUS_ORDER.every((status) => STATUS_LABELS[status].length > 0)).toBe(true);
  });

  it("explains every status without jargon", () => {
    for (const status of STATUS_ORDER) {
      const text = STATUS_DESCRIPTIONS[status];
      expect(text.length, status).toBeGreaterThan(10);
      expect(text, status).not.toMatch(JARGON);
      expect(text, status).not.toMatch(/полная прибыль|полная маржа|маржинальн/i);
    }
    expect(STATUS_LEGEND_ORDER).toHaveLength(STATUS_ORDER.length);
  });

  it("labels data completeness in plain language", () => {
    expect(QUALITY_META.high.label).toBe("Данные полные");
    expect(QUALITY_META.medium.label).toBe("Данные средне полные");
    expect(QUALITY_META.low.label).toBe("Данные требуют проверки");
    for (const key of ["high", "medium", "low"] as const) {
      expect(QUALITY_META[key].description, key).not.toMatch(JARGON);
      expect(QUALITY_META[key].description, key).not.toMatch(/допущен/i);
    }
  });

  it("keeps technical basis labels intact", () => {
    expect(BASIS_LABELS).toEqual({ факт: "факт", оценка: "оценка", политика: "политика" });
  });
});
