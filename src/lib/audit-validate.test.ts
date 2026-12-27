import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isAuditData, validateAuditShape } from "./audit-validate";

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

    const skuWithoutDriver = demoRecord();
    const skuList = skuWithoutDriver.skus as Array<Record<string, unknown>>;
    delete skuList[0].topDriver;
    expect(isAuditData(skuWithoutDriver)).toBe(false);

    const skuWithBrokenNumber = demoRecord();
    const brokenSkuList = skuWithBrokenNumber.skus as Array<Record<string, unknown>>;
    brokenSkuList[0].deliveryCost = "много";
    expect(isAuditData(skuWithBrokenNumber)).toBe(false);

    const invalidQualityStatus = demoRecord();
    (invalidQualityStatus.quality as Record<string, unknown>).status = "unknown";
    expect(isAuditData(invalidQualityStatus)).toBe(false);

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

describe("validateAuditShape", () => {
  it("accepts the real demo audit file", () => {
    expect(validateAuditShape(readDemo())).toBe(true);
  });

  it("rejects an empty SKU list even if the rest of the document is valid", () => {
    const empty = demoRecord();
    empty.skus = [];
    expect(isAuditData(empty)).toBe(true);
    expect(validateAuditShape(empty)).toBe(false);
  });

  it("requires non-empty company and period", () => {
    const noCompany = demoRecord();
    (noCompany.meta as Record<string, unknown>).company = "   ";
    expect(validateAuditShape(noCompany)).toBe(false);

    const noPeriod = demoRecord();
    (noPeriod.meta as Record<string, unknown>).period = "";
    expect(validateAuditShape(noPeriod)).toBe(false);
  });

  it("requires a known source", () => {
    const wrongSource = demoRecord();
    (wrongSource.meta as Record<string, unknown>).source = "unknown";
    expect(validateAuditShape(wrongSource)).toBe(false);

    const upload = demoRecord();
    (upload.meta as Record<string, unknown>).source = "upload";
    expect(validateAuditShape(upload)).toBe(true);
  });

  it("rejects anything that is not a valid audit document", () => {
    expect(validateAuditShape(null)).toBe(false);
    expect(validateAuditShape({ meta: { company: "ООО «Ромашка»", period: "2026" } })).toBe(false);
    expect(validateAuditShape("[]")).toBe(false);
  });
});
