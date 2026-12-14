import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getRazorpayConfig, verifyCheckoutSignature } from "@/lib/server/razorpay";
import { confirmOrderPayment } from "@/lib/server/payments";
import { isSameOrigin, jsonError, rateLimit, readJson } from "@/lib/server/http";
import { isUuid } from "@/lib/validation";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError("Invalid request origin.", 403);
  const config = getRazorpayConfig();
  if (!config || !process.env.SUPABASE_SERVICE_ROLE_KEY) return jsonError("Payment verification is not configured.", 503);
  const body = await readJson(request);
  if (!body) return jsonError("Invalid payment verification details.", 400);
  const orderId = body.orderId;
  const razorpayOrderId = typeof body.razorpayOrderId === "string" ? body.razorpayOrderId : "";
  const paymentId = typeof body.razorpayPaymentId === "string" ? body.razorpayPaymentId : "";
  const signature = typeof body.razorpaySignature === "string" ? body.razorpaySignature : "";
  if (!isUuid(orderId) || !/^order_\w{6,40}$/.test(razorpayOrderId) || !/^pay_\w{6,40}$/.test(paymentId)) {
    return jsonError("Invalid payment verification details.", 400);
  }
  // Signature first: proves the callback came from Razorpay Checkout for this order.
  if (!verifyCheckoutSignature(razorpayOrderId, paymentId, signature, config.keySecret)) {
    return jsonError("Payment signature did not match.", 400);
  }
  const admin = createAdminClient();
  if (!(await rateLimit(admin, request, "verify", 20, 60))) return jsonError("Too many requests.", 429);
  const outcome = await confirmOrderPayment(admin, config, { orderId, razorpayOrderId }, paymentId, signature);
  if (!outcome.ok) return jsonError(outcome.error, outcome.status);
  return NextResponse.json({ success: true, orderNumber: outcome.orderNumber, alreadyPaid: outcome.alreadyPaid });
}
