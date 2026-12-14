import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { evaluateCoupon, quoteShipping, type PromoCode, type ShippingSettings } from "@/lib/pricing";
import { isUuid } from "@/lib/validation";

export const MAX_LINE_QUANTITY = 10;
export const MAX_LINES = 20;

export type CartLineInput = { productId: string; variantId: string | null; quantity: number };

export type QuoteLine = {
  productId: string;
  variantId: string | null;
  slug: string;
  name: string;
  variantName: string | null;
  sku: string | null;
  imageUrl: string | null;
  unitPricePaise: number;
  quantity: number;
  lineTotalPaise: number;
  available: number;
};

export type QuoteIssue = { productId: string; variantId: string | null; message: string };

export type Quote = {
  lines: QuoteLine[];
  issues: QuoteIssue[];
  subtotalPaise: number;
  couponCode: string | null;
  couponError: string | null;
  discountPaise: number;
  shippingPaise: number;
  serviceable: boolean;
  amountToFreeShippingPaise: number | null;
  shippingEstimate: string | null;
  totalPaise: number;
};

/** Parses and merges untrusted cart lines. Returns null when the payload is malformed. */
export function parseCartLines(raw: unknown): CartLineInput[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_LINES) return null;
  const merged = new Map<string, CartLineInput>();
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") return null;
    const { productId, variantId, quantity } = entry as Record<string, unknown>;
    const variant = variantId === null || variantId === undefined || variantId === "" ? null : variantId;
    if (!isUuid(productId) || (variant !== null && !isUuid(variant))) return null;
    if (!Number.isInteger(quantity) || (quantity as number) < 1 || (quantity as number) > MAX_LINE_QUANTITY) return null;
    const key = `${productId}:${variant ?? ""}`;
    const existing = merged.get(key);
    merged.set(key, {
      productId,
      variantId: variant as string | null,
      quantity: Math.min(MAX_LINE_QUANTITY, (existing?.quantity ?? 0) + (quantity as number)),
    });
  }
  return [...merged.values()];
}

export function normalizeCouponCode(raw: unknown): string {
  return typeof raw === "string" ? raw.trim().toUpperCase().replace(/\s+/g, "").slice(0, 40) : "";
}

type ProductRow = {
  id: string;
  slug: string;
  name: string;
  sku: string | null;
  price_paise: number;
  stock_quantity: number;
  is_active: boolean;
  product_images: { image_url: string; is_primary: boolean; sort_order: number }[] | null;
  product_variants: { id: string; name: string; sku: string | null; price_paise: number | null; stock_quantity: number; is_active: boolean }[] | null;
};

/**
 * Recalculates the whole order from the database. Client-supplied prices are
 * never used. `admin` must be a service-role client.
 */
export async function buildQuote(
  admin: SupabaseClient,
  lines: CartLineInput[],
  options: { couponCode?: string; pinCode?: string | null } = {},
): Promise<Quote> {
  const productIds = [...new Set(lines.map((line) => line.productId))];
  const [{ data: products, error }, { data: shippingRow }] = await Promise.all([
    admin
      .from("products")
      .select("id,slug,name,sku,price_paise,stock_quantity,is_active,product_images(image_url,is_primary,sort_order),product_variants(id,name,sku,price_paise,stock_quantity,is_active)")
      .in("id", productIds),
    admin.from("site_settings").select("value").eq("key", "shipping").maybeSingle(),
  ]);
  if (error) throw new Error("CATALOGUE_UNAVAILABLE");

  const rows = new Map(((products ?? []) as ProductRow[]).map((row) => [row.id, row]));
  const quoteLines: QuoteLine[] = [];
  const issues: QuoteIssue[] = [];

  for (const line of lines) {
    const product = rows.get(line.productId);
    if (!product || !product.is_active) {
      issues.push({ productId: line.productId, variantId: line.variantId, message: "This piece is no longer available." });
      continue;
    }
    const variants = (product.product_variants ?? []).filter((variant) => variant.is_active);
    let unitPrice = product.price_paise;
    let available = product.stock_quantity;
    let variantName: string | null = null;
    let sku = product.sku;
    if (variants.length > 0 && !line.variantId) {
      issues.push({ productId: product.id, variantId: null, message: `Choose an option for ${product.name}.` });
      continue;
    }
    if (line.variantId) {
      const variant = variants.find((v) => v.id === line.variantId);
      if (!variant) {
        issues.push({ productId: product.id, variantId: line.variantId, message: `The selected option for ${product.name} is unavailable.` });
        continue;
      }
      unitPrice = variant.price_paise ?? product.price_paise;
      available = variant.stock_quantity;
      variantName = variant.name;
      sku = variant.sku ?? product.sku;
    }
    if (available <= 0) {
      issues.push({ productId: product.id, variantId: line.variantId, message: `${product.name} is sold out.` });
      continue;
    }
    if (line.quantity > available) {
      issues.push({ productId: product.id, variantId: line.variantId, message: `Only ${available} of ${product.name} available.` });
    }
    const image = (product.product_images ?? [])
      .slice()
      .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order)[0];
    const quantity = Math.min(line.quantity, available);
    quoteLines.push({
      productId: product.id,
      variantId: line.variantId,
      slug: product.slug,
      name: product.name,
      variantName,
      sku,
      imageUrl: image?.image_url ?? null,
      unitPricePaise: unitPrice,
      quantity,
      lineTotalPaise: unitPrice * quantity,
      available,
    });
  }

  const subtotalPaise = quoteLines.reduce((sum, line) => sum + line.lineTotalPaise, 0);
  let discountPaise = 0;
  let couponCode: string | null = null;
  let couponError: string | null = null;
  if (options.couponCode) {
    const { data: promo } = await admin.from("promo_codes").select("*").eq("code", options.couponCode).maybeSingle();
    const result = evaluateCoupon(promo as PromoCode | null, subtotalPaise);
    if (result.ok) {
      discountPaise = result.discountPaise;
      couponCode = options.couponCode;
    } else {
      couponError = result.error;
    }
  }
  const shipping = quoteShipping((shippingRow?.value ?? null) as ShippingSettings | null, subtotalPaise - discountPaise, options.pinCode ?? null);
  return {
    lines: quoteLines,
    issues,
    subtotalPaise,
    couponCode,
    couponError,
    discountPaise,
    shippingPaise: shipping.shippingPaise,
    serviceable: shipping.serviceable,
    amountToFreeShippingPaise: shipping.amountToFreeShippingPaise,
    shippingEstimate: shipping.estimate,
    totalPaise: subtotalPaise - discountPaise + shipping.shippingPaise,
  };
}
