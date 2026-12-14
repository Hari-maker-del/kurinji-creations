import { describe, expect, it } from "vitest";
import { evaluateCoupon, maxRedeemablePoints, quoteShipping, type PromoCode } from "@/lib/pricing";
import { formatINR } from "@/lib/format";

const promo = (overrides: Partial<PromoCode> = {}): PromoCode => ({
  code: "WELCOME10", discount_type: "percent", discount_value: 10, min_order_paise: 50000, max_discount_paise: null,
  usage_limit: null, usage_count: 0, starts_at: null, ends_at: null, is_active: true, ...overrides,
});
const now = new Date("2026-12-14T00:00:00Z");

describe("evaluateCoupon", () => {
  it("applies a percentage discount (floored to whole paise)", () => {
    expect(evaluateCoupon(promo(), 89900, now)).toEqual({ ok: true, discountPaise: 8990 });
    expect(evaluateCoupon(promo({ discount_value: 15 }), 99999, now)).toEqual({ ok: true, discountPaise: 14999 });
  });
  it("caps by max discount and never exceeds the subtotal", () => {
    expect(evaluateCoupon(promo({ max_discount_paise: 5000 }), 100000, now)).toEqual({ ok: true, discountPaise: 5000 });
    expect(evaluateCoupon(promo({ discount_type: "fixed", discount_value: 999999, min_order_paise: 0 }), 20000, now)).toEqual({ ok: true, discountPaise: 20000 });
  });
  it("enforces minimum, dates, usage limit and active flag", () => {
    expect(evaluateCoupon(promo(), 40000, now)).toMatchObject({ ok: false, error: expect.stringContaining("₹100") });
    expect(evaluateCoupon(promo({ starts_at: "2027-01-01T00:00:00Z" }), 90000, now).ok).toBe(false);
    expect(evaluateCoupon(promo({ ends_at: "2026-01-01T00:00:00Z" }), 90000, now).ok).toBe(false);
    expect(evaluateCoupon(promo({ usage_limit: 5, usage_count: 5 }), 90000, now).ok).toBe(false);
    expect(evaluateCoupon(promo({ is_active: false }), 90000, now).ok).toBe(false);
    expect(evaluateCoupon(null, 90000, now).ok).toBe(false);
  });
});

describe("quoteShipping", () => {
  const settings = { flat_rate_paise: 9900, free_shipping_threshold_paise: 300000, serviceable_pin_prefixes: [] };
  it("charges the flat rate below the threshold", () => {
    expect(quoteShipping(settings, 80910)).toMatchObject({ shippingPaise: 9900, freeShippingApplied: false, amountToFreeShippingPaise: 219090 });
  });
  it("is free at or above the threshold", () => {
    expect(quoteShipping(settings, 300000)).toMatchObject({ shippingPaise: 0, freeShippingApplied: true, amountToFreeShippingPaise: null });
  });
  it("rejects PIN codes outside configured prefixes", () => {
    const limited = { ...settings, serviceable_pin_prefixes: ["600", "641"] };
    expect(quoteShipping(limited, 1000, "600001").serviceable).toBe(true);
    expect(quoteShipping(limited, 1000, "110001").serviceable).toBe(false);
  });
  it("charges nothing when the owner has not configured shipping", () => {
    expect(quoteShipping(null, 1000)).toMatchObject({ shippingPaise: 0, serviceable: true });
  });
});

describe("maxRedeemablePoints", () => {
  it("limits redemption to 20% of the order (10 points = ₹1)", () => {
    expect(maxRedeemablePoints(100000, 10000)).toBe(2000); // ₹200 of ₹1,000
    expect(maxRedeemablePoints(100000, 300)).toBe(300);
    expect(maxRedeemablePoints(0, 300)).toBe(0);
  });
});

describe("formatINR", () => {
  it("formats paise as rupees with Indian grouping", () => {
    expect(formatINR(129900)).toBe("₹1,299");
    expect(formatINR(90810)).toBe("₹908.10");
    expect(formatINR(1234567805)).toBe("₹1,23,45,678.05");
    expect(formatINR(Number.NaN)).toBe("₹0");
  });
});
