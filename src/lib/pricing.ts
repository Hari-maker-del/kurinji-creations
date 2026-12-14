/**
 * Pure pricing rules. The server is the authority: these functions are used by
 * the checkout quote/creation routes with prices loaded from the database.
 * The browser only uses them for previews.
 */

export type PromoCode = {
  code: string;
  discount_type: "percent" | "fixed";
  discount_value: number;
  min_order_paise: number | null;
  max_discount_paise: number | null;
  usage_limit: number | null;
  usage_count: number;
  starts_at: string | null;
  ends_at: string | null;
  is_active: boolean;
};

export type CouponResult = { ok: true; discountPaise: number } | { ok: false; error: string };

export function evaluateCoupon(promo: PromoCode | null, subtotalPaise: number, now = new Date()): CouponResult {
  if (!promo || !promo.is_active) return { ok: false, error: "This promotion code is not available." };
  const time = now.getTime();
  if (promo.starts_at && new Date(promo.starts_at).getTime() > time) return { ok: false, error: "This promotion has not started yet." };
  if (promo.ends_at && new Date(promo.ends_at).getTime() < time) return { ok: false, error: "This promotion has expired." };
  if (promo.usage_limit !== null && promo.usage_count >= promo.usage_limit) {
    return { ok: false, error: "This promotion has reached its usage limit." };
  }
  const minimum = Number(promo.min_order_paise || 0);
  if (subtotalPaise < minimum) {
    return { ok: false, error: `Add items worth ${rupees(minimum - subtotalPaise)} more to use this code.` };
  }
  let discount = promo.discount_type === "percent"
    ? Math.floor((subtotalPaise * Number(promo.discount_value)) / 100)
    : Number(promo.discount_value);
  if (promo.max_discount_paise !== null && promo.max_discount_paise !== undefined) {
    discount = Math.min(discount, Number(promo.max_discount_paise));
  }
  discount = Math.max(0, Math.min(subtotalPaise, Math.floor(discount)));
  return { ok: true, discountPaise: discount };
}

export type ShippingSettings = {
  flat_rate_paise?: number | null;
  free_shipping_threshold_paise?: number | null;
  estimate_text?: string | null;
  serviceable_pin_prefixes?: string[] | null;
};

export type ShippingQuote = {
  shippingPaise: number;
  serviceable: boolean;
  freeShippingApplied: boolean;
  amountToFreeShippingPaise: number | null;
  estimate: string | null;
};

/**
 * Shipping is charged on merchandise value after discounts. If the owner has
 * configured serviceable PIN prefixes, other PIN codes are rejected.
 */
export function quoteShipping(settings: ShippingSettings | null | undefined, merchandisePaise: number, pinCode?: string | null): ShippingQuote {
  const flat = Math.max(0, Math.floor(Number(settings?.flat_rate_paise ?? 0)));
  const thresholdRaw = settings?.free_shipping_threshold_paise;
  const threshold = thresholdRaw === null || thresholdRaw === undefined ? null : Math.max(0, Math.floor(Number(thresholdRaw)));
  const prefixes = (settings?.serviceable_pin_prefixes ?? []).filter((p) => /^\d{1,6}$/.test(p));
  const serviceable = !pinCode || prefixes.length === 0 || prefixes.some((prefix) => pinCode.startsWith(prefix));
  const freeShippingApplied = flat > 0 && threshold !== null && merchandisePaise >= threshold;
  return {
    shippingPaise: freeShippingApplied ? 0 : flat,
    serviceable,
    freeShippingApplied,
    amountToFreeShippingPaise: flat > 0 && threshold !== null && merchandisePaise < threshold ? threshold - merchandisePaise : null,
    estimate: settings?.estimate_text ?? null,
  };
}

/** 10 points = ₹1; redemption limited to 20% of the order after promotions. */
export function maxRedeemablePoints(subtotalAfterCouponPaise: number, balance: number): number {
  return Math.max(0, Math.min(balance, Math.floor(subtotalAfterCouponPaise / 50)));
}

export function rupees(paise: number): string {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(paise / 100);
}
