import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isAuditData } from "./audit-validate";

function readDemo(): unknown {
  const file = path.join(process.cwd(), "data", "audit-current.json");
  return JSON.parse(readFileSync(file, "utf8"));
}

function demoRecord(): Record<string, unknown> {
  return readDemo() as Record<string, unknown>;
}

describe("isAuditData", () => {
  it("accepts the real demo audit file", () => {
    const demo = readDemo();
    expect(isAuditData(demo)).toBe(true);
  });

  it("rejects non-objects", () => {
    expect(isAuditData(null)).toBe(false);
    expect(isAuditData(undefined)).toBe(false);
    expect(isAuditData("audit")).toBe(false);
    expect(isAuditData(42)).toBe(false);
    expect(isAuditData([])).toBe(false);
  });

  it("rejects a document without required top-level sections", () => {
    expect(isAuditData({})).toBe(false);
    for (const key of ["meta", "summary", "pools", "skus", "actions", "quality"]) {
      const broken = demoRecord();
      delete broken[key];
      expect(isAuditData(broken), `missing ${key}`).toBe(false);
    }
  });

  it("rejects wrong section shapes", () => {
    const badMeta = demoRecord();
    badMeta.meta = { company: 42 };
    expect(isAuditData(badMeta)).toBe(false);

    const badSkus = demoRecord();
    badSkus.skus = { length: 1 };
    expect(isAuditData(badSkus)).toBe(false);

    const skuWithoutCode = demoRecord();
    skuWithoutCode.skus = [{ name: "Без кода" }];
    expect(isAuditData(skuWithoutCode)).toBe(false);

    const badSummary = demoRecord();
    badSummary.summary = { revenue: "много" };
    expect(isAuditData(badSummary)).toBe(false);

    const badQuality = demoRecord();
    badQuality.quality = { score: 90 };
    expect(isAuditData(badQuality)).toBe(false);

    const badPools = demoRecord();
    badPools.pools = "нет";
    expect(isAuditData(badPools)).toBe(false);

    const badActions = demoRecord();
    badActions.actions = null;
    expect(isAuditData(badActions)).toBe(false);
  });

  it("rejects a quality score that is not a finite number", () => {
    const broken = demoRecord();
    (broken.quality as Record<string, unknown>).score = "90";
    expect(isAuditData(broken)).toBe(false);
  });
});
