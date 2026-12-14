import { describe, expect, it } from "vitest";
import { MAX_LINE_QUANTITY, normalizeCouponCode, parseCartLines } from "@/lib/server/checkout";

const P = "00000000-0000-4000-8000-000000000001";
const V = "00000000-0000-4000-8000-000000000002";

describe("parseCartLines", () => {
  it("merges duplicate lines and caps quantity", () => {
    expect(parseCartLines([{ productId: P, quantity: 7 }, { productId: P, variantId: "", quantity: 6 }, { productId: P, variantId: V, quantity: 1 }])).toEqual([
      { productId: P, variantId: null, quantity: MAX_LINE_QUANTITY },
      { productId: P, variantId: V, quantity: 1 },
    ]);
  });
  it("ignores client-supplied prices entirely", () => {
    expect(parseCartLines([{ productId: P, quantity: 1, price: 1 }])).toEqual([{ productId: P, variantId: null, quantity: 1 }]);
  });
  it.each([
    ["empty", []],
    ["not an array", { productId: P }],
    ["bad id", [{ productId: "x", quantity: 1 }]],
    ["zero quantity", [{ productId: P, quantity: 0 }]],
    ["fractional quantity", [{ productId: P, quantity: 1.5 }]],
    ["too many", [{ productId: P, quantity: MAX_LINE_QUANTITY + 1 }]],
    ["too many lines", Array.from({ length: 21 }, () => ({ productId: P, quantity: 1 }))],
  ])("rejects %s", (_label, input) => expect(parseCartLines(input)).toBeNull());
});

describe("normalizeCouponCode", () => {
  it("upper-cases and strips whitespace", () => {
    expect(normalizeCouponCode(" welcome 10 ")).toBe("WELCOME10");
    expect(normalizeCouponCode(null)).toBe("");
  });
});
