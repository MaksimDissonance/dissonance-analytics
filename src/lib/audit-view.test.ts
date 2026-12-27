import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { AuditData, Sku } from "./audit-types";
import {
  buildLandingSnapshot,
  buildProfitMapDomain,
  deriveOverview,
  FALLBACK_SNAPSHOT,
} from "./audit-view";

function readDemo(): AuditData {
  const file = path.join(process.cwd(), "data", "audit-current.json");
  return JSON.parse(readFileSync(file, "utf8")) as AuditData;
}

describe("deriveOverview", () => {
  const audit = readDemo();
  const view = deriveOverview(audit);

  it("derives risk zone numbers from the demo SKUs", () => {
    expect(view.riskCount).toBe(9);
    expect(view.ballastCount).toBe(3);
    expect(view.problemCount).toBe(12);
    expect(view.riskLoss).toBe(1_240_216);
    expect(view.negativeFullProfitCount).toBe(12);
  });

  it("sorts problem SKUs by full profit ascending", () => {
    expect(view.topProblems).toHaveLength(12);
    expect(view.topProblems[0].sku).toBe("VEC-022");
    expect(view.topProblems[0].fullProfit).toBe(-495_471);
    expect(view.topProblems.every((sku) => sku.status === "risk" || sku.status === "ballast")).toBe(
      true,
    );
    const profits = view.topProblems.map((sku) => sku.fullProfit);
    expect(profits).toEqual([...profits].sort((a, b) => a - b));
  });

  it("picks the top three SKUs by absolute full profit", () => {
    expect(view.topProfitSkus.map((sku) => sku.sku)).toEqual(["VEC-001", "VEC-002", "VEC-003"]);
  });

  it("does not mutate the source skus array", () => {
    const codes = audit.skus.map((sku) => sku.sku);
    deriveOverview(audit);
    expect(audit.skus.map((sku) => sku.sku)).toEqual(codes);
  });

  it("copes with an audit without problem SKUs", () => {
    const clean: AuditData = {
      ...audit,
      skus: audit.skus.filter((sku) => sku.status === "star" || sku.status === "stable"),
    };
    const cleanView = deriveOverview(clean);
    expect(cleanView.riskCount).toBe(0);
    expect(cleanView.riskLoss).toBe(0);
    expect(cleanView.topProblems).toEqual([]);
    expect(cleanView.riskCount).toBe(0);
  });
});

describe("buildProfitMapDomain", () => {
  const audit = readDemo();

  it("computes the demo domain and points", () => {
    const domain = buildProfitMapDomain(audit, 5);
    expect(domain).not.toBeNull();
    if (!domain) return;

    expect(domain.xMax).toBe(15);
    expect(domain.xStep).toBe(5);
    expect(domain.yMin).toBe(-10);
    expect(domain.yMax).toBe(40);
    expect(domain.yStep).toBe(10);
    expect(domain.points).toHaveLength(36);
    expect(domain.negativeCount).toBe(12);
    expect(domain.axisNote).toBeNull();

    const total = domain.points.reduce((sum, point) => sum + point.y, 0);
    expect(total).toBeCloseTo(100, 6);

    const star = domain.points.find((point) => point.sku.sku === "VEC-001");
    expect(star?.x).toBeCloseTo(12.3053, 3);
    expect(star?.y).toBeCloseTo(29.906, 2);
    expect(star?.sizeFactor).toBeCloseTo(1, 6);

    const ballast = domain.points.find((point) => point.sku.sku === "VEC-022");
    expect(ballast?.y).toBeLessThan(0);
    expect(ballast?.y).toBeCloseTo(-3.584, 2);
  });

  it("keeps points inside the domain bounds", () => {
    const domain = buildProfitMapDomain(audit, 5);
    if (!domain) throw new Error("domain is null");
    for (const point of domain.points) {
      expect(point.x).toBeGreaterThanOrEqual(0);
      expect(point.x).toBeLessThanOrEqual(domain.xMax);
      expect(point.y).toBeGreaterThanOrEqual(domain.yMin);
      expect(point.y).toBeLessThanOrEqual(domain.yMax);
      expect(point.sizeFactor).toBeGreaterThan(0);
      expect(point.sizeFactor).toBeLessThanOrEqual(1);
    }
  });

  it("falls back to relative losses when total full profit is not positive", () => {
    const losing: AuditData = {
      ...audit,
      summary: { ...audit.summary, fullProfit: 0 },
    };
    const domain = buildProfitMapDomain(losing, 5);
    expect(domain).not.toBeNull();
    if (!domain) return;
    expect(domain.axisNote).not.toBeNull();
    expect(domain.yMin).toBeLessThan(0);
    expect(domain.xMax).toBeGreaterThan(0);
  });

  it("returns null when there are no SKUs", () => {
    expect(buildProfitMapDomain({ skus: [], summary: audit.summary }, 5)).toBeNull();
  });
});

describe("buildLandingSnapshot", () => {
  it("returns demo-like fallback numbers when there is no audit", () => {
    const snapshot = buildLandingSnapshot(null);
    expect(snapshot.fromAudit).toBe(false);
    expect(snapshot).toMatchObject({
      skuCount: 36,
      riskCount: 9,
      qualityScore: 90,
      fullProfit: 13_824_036,
      fullMargin: 0.107664,
      riskLoss: 1_240_216,
    });
    expect(snapshot.drivers.length).toBeGreaterThan(0);
    expect(FALLBACK_SNAPSHOT.period).toBe("III квартал 2026");
  });

  it("uses real audit numbers when an audit is present", () => {
    const audit = readDemo();
    const snapshot = buildLandingSnapshot(audit);
    expect(snapshot.fromAudit).toBe(true);
    expect(snapshot.company).toBe(audit.meta.company);
    expect(snapshot.period).toBe(audit.meta.period);
    expect(snapshot.skuCount).toBe(audit.summary.skuCount);
    expect(snapshot.riskCount).toBe(9);
    expect(snapshot.qualityScore).toBe(audit.quality.score);
    expect(snapshot.revenue).toBe(audit.summary.revenue);
    expect(snapshot.grossMargin).toBe(audit.summary.grossMargin);
    expect(snapshot.contributionMargin).toBe(audit.summary.contributionMargin);
    expect(snapshot.fullProfit).toBe(audit.summary.fullProfit);
    expect(snapshot.fullMargin).toBe(audit.summary.fullMargin);
    expect(snapshot.riskLoss).toBe(1_240_216);
    expect(snapshot.drivers).toEqual([
      { label: "Площадь × дни хранения", amount: 5_400_000 },
      { label: "Минуты сборки и упаковки", amount: 2_100_000 },
    ]);
  });

  it("handles an audit with a single unprofitable SKU", () => {
    const demo = readDemo();
    const lossSku: Sku = demo.skus.find((sku) => sku.sku === "VEC-022") as Sku;
    const tiny: AuditData = {
      ...demo,
      summary: {
        ...demo.summary,
        revenue: lossSku.revenue,
        fullProfit: lossSku.fullProfit,
        skuCount: 1,
        riskCount: 0,
        top10ProfitShare: null,
      },
      pools: [],
      skus: [lossSku],
    };
    const snapshot = buildLandingSnapshot(tiny);
    expect(snapshot.skuCount).toBe(1);
    expect(snapshot.drivers.length).toBeGreaterThan(0);
    const domain = buildProfitMapDomain(tiny, 4);
    expect(domain).not.toBeNull();
    if (domain) expect(domain.points).toHaveLength(1);
  });
});
