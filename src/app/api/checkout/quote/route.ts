import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildQuote, normalizeCouponCode, parseCartLines } from "@/lib/server/checkout";
import { isSameOrigin, jsonError, rateLimit, readJson } from "@/lib/server/http";
import { isValidPinCode } from "@/lib/validation";

export const runtime = "nodejs";

/** Server-authoritative price, stock, coupon and shipping preview for the bag and checkout. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError("Invalid request origin.", 403);
  const body = await readJson(request);
  if (!body) return jsonError("Invalid request.", 400);
  const lines = parseCartLines(body.items);
  if (!lines) return jsonError("Your bag could not be read. Please refresh and try again.", 400);
  const pin = typeof body.postalCode === "string" && isValidPinCode(body.postalCode) ? body.postalCode : null;

  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return jsonError("Checkout is temporarily unavailable.", 503);
  }
  if (!(await rateLimit(admin, request, "quote", 60, 60))) return jsonError("Too many requests. Please wait a moment.", 429);
  try {
    const quote = await buildQuote(admin, lines, { couponCode: normalizeCouponCode(body.couponCode), pinCode: pin });
    return NextResponse.json(quote, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return jsonError("We couldn't check your bag right now. Please try again.", 503);
  }
}
