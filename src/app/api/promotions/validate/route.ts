import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { evaluateCoupon, type PromoCode } from "@/lib/pricing";
import { normalizeCouponCode } from "@/lib/server/checkout";
import { isSameOrigin, jsonError, rateLimit, readJson } from "@/lib/server/http";

export const runtime = "nodejs";

/** Kept for compatibility; checkout now validates coupons through /api/checkout/quote. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError("Invalid request origin.", 403);
  const body = await readJson(request, 2000);
  const code = normalizeCouponCode(body?.code);
  const subtotalPaise = Number(body?.subtotalPaise);
  if (!code || !Number.isSafeInteger(subtotalPaise) || subtotalPaise < 0) return jsonError("Enter a valid promotion code.", 400);
  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return jsonError("Promotions are temporarily unavailable.", 503);
  }
  if (!(await rateLimit(admin, request, "promo", 20, 600))) return jsonError("Too many attempts. Please try again later.", 429);
  const { data: promo } = await admin.from("promo_codes").select("*").eq("code", code).maybeSingle();
  const result = evaluateCoupon(promo as PromoCode | null, subtotalPaise);
  if (!result.ok) return jsonError(result.error, 400);
  return NextResponse.json({ code, discountPaise: result.discountPaise, totalPaise: subtotalPaise - result.discountPaise });
}
