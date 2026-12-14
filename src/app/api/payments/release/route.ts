import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSameOrigin, jsonError, readJson } from "@/lib/server/http";
import { isUuid } from "@/lib/validation";

export const runtime = "nodejs";

/**
 * Called when a customer closes the Razorpay window without paying: returns
 * reserved loyalty points and coupon usage. Paid orders are never affected
 * (both database functions refuse to release for paid orders).
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError("Invalid request origin.", 403);
  const body = await readJson(request);
  const orderId = body?.orderId;
  const razorpayOrderId = typeof body?.razorpayOrderId === "string" ? body.razorpayOrderId : "";
  if (!isUuid(orderId) || !/^order_\w{6,40}$/.test(razorpayOrderId)) return jsonError("Invalid order details.", 400);
  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return jsonError("Server is not configured.", 503);
  }
  const { data, error } = await admin.rpc("release_store_loyalty_redemption", { p_order_id: orderId, p_razorpay_order_id: razorpayOrderId });
  if (error) return jsonError("Unable to release checkout reservations.", 500);
  if (data !== true) return NextResponse.json({ success: false });
  const { error: promoError } = await admin.rpc("release_promo_usage_for_order", { p_order_id: orderId });
  if (promoError) return jsonError("Unable to release checkout reservations.", 500);
  return NextResponse.json({ success: true });
}
