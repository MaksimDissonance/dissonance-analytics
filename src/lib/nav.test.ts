import { describe, expect, it } from "vitest";
import { APP_NAV, isNavActive, isNavHidden, skuHref } from "./nav";

describe("APP_NAV", () => {
  it("lists the four app sections in order", () => {
    expect(APP_NAV.map((item) => item.label)).toEqual(["Обзор", "Товары", "Сценарии", "Отчёт"]);
    expect(APP_NAV.map((item) => item.href)).toEqual([
      "/app",
      "/app/products",
      "/app/scenarios",
      "/app/report",
    ]);
  });
});

describe("isNavActive", () => {
  it("matches the overview tab only on /app", () => {
    expect(isNavActive("/app", "/app")).toBe(true);
    expect(isNavActive("/app/products", "/app")).toBe(false);
    expect(isNavActive("/app/report", "/app")).toBe(false);
  });

  it("matches section tabs and their nested routes", () => {
    expect(isNavActive("/app/products", "/app/products")).toBe(true);
    expect(isNavActive("/app/products/VEC-001", "/app/products")).toBe(true);
    expect(isNavActive("/app/products/VEC%2F001", "/app/products")).toBe(true);
    expect(isNavActive("/app/scenarios", "/app/scenarios")).toBe(true);
    expect(isNavActive("/app/report", "/app/report")).toBe(true);
    expect(isNavActive("/app/import", "/app/products")).toBe(false);
  });

  it("does not match sibling routes with a shared prefix", () => {
    expect(isNavActive("/app/products-archive", "/app/products")).toBe(false);
    expect(isNavActive("/app/reporting", "/app/report")).toBe(false);
  });
});

describe("skuHref", () => {
  it("encodes the SKU code for the product card URL", () => {
    expect(skuHref("VEC-001")).toBe("/app/products/VEC-001");
    expect(skuHref("A/B 01")).toBe("/app/products/A%2FB%2001");
    expect(skuHref("Товар №1")).toBe(`/app/products/${encodeURIComponent("Товар №1")}`);
  });
});

describe("isNavHidden", () => {
  it("hides navigation on the import screen only", () => {
    expect(isNavHidden("/app/import")).toBe(true);
    expect(isNavHidden("/app/import/")).toBe(true);
    expect(isNavHidden("/app")).toBe(false);
    expect(isNavHidden("/app/import-history")).toBe(false);
  });
});
