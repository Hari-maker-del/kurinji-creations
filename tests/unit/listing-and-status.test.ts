import { describe, expect, it } from "vitest";
import { buildQuery, parseListingParams } from "@/lib/listing-params";
import { ALLOWED_TRANSITIONS } from "@/lib/order-status";

describe("parseListingParams", () => {
  it("parses filters from search params", () => {
    expect(parseListingParams({ sort: "price_asc", price: "500-1000", material: "silver,brass", stock: "1", page: "3" })).toMatchObject({
      sort: "price_asc", minPaise: 50000, maxPaise: 100000, materials: ["silver", "brass"], inStockOnly: true, page: 3,
    });
  });
  it("ignores unknown or hostile values", () => {
    const parsed = parseListingParams({ sort: "drop table", price: "1-2", page: "-4", q: "x".repeat(200) });
    expect(parsed.sort).toBeUndefined();
    expect(parsed.minPaise).toBeNull();
    expect(parsed.page).toBe(1);
    expect(parsed.q).toHaveLength(80);
  });
});

describe("buildQuery", () => {
  it("applies overrides and removes keys set to null", () => {
    expect(buildQuery({ sort: "newest", page: "2" }, { page: null, material: "silver" })).toBe("?sort=newest&material=silver");
    expect(buildQuery({}, {})).toBe("");
  });
});

describe("order lifecycle", () => {
  it("is forward-only and terminal states are final", () => {
    expect(ALLOWED_TRANSITIONS.delivered).not.toContain("shipped");
    expect(ALLOWED_TRANSITIONS.cancelled).toEqual([]);
    expect(ALLOWED_TRANSITIONS.returned).toEqual([]);
    expect(ALLOWED_TRANSITIONS.shipped).not.toContain("cancelled");
  });
});
