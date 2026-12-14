import { NextResponse } from "next/server";
import { requireAdmin, logAdminAction } from "@/lib/server/auth";
import { isSameOrigin, jsonError, readJson } from "@/lib/server/http";
import { getRazorpayConfig, razorpayRequest } from "@/lib/server/razorpay";
import { sendOrderNotification } from "@/lib/notifications/order-email";
import { cleanText, isUuid } from "@/lib/validation";

export const runtime = "nodejs";

/**
 * Admin-authorised refund through Razorpay. The amount is first reserved in
 * the database (begin_store_refund) so concurrent clicks cannot refund more
 * than was paid, then submitted to Razorpay.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSameOrigin(request)) return jsonError("Invalid request origin.", 403);
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const config = getRazorpayConfig();
  if (!config) return jsonError("Razorpay is not configured.", 503);
  const { admin, user } = auth;
  const { id } = await context.params;
  const body = await readJson(request);
  const amountPaise = Number(body?.amountPaise);
  const reason = cleanText(body?.reason, 500);
  if (!isUuid(id) || !Number.isSafeInteger(amountPaise) || amountPaise < 100) return jsonError("Enter a refund amount of at least ₹1.", 400);
  if (reason.length < 3) return jsonError("Enter a refund reason.", 400);

  const { data: refundId, error: reserveError } = await admin.rpc("begin_store_refund", {
    p_order_id: id,
    p_amount_paise: amountPaise,
    p_reason: reason,
    p_actor: user.id,
  });
  if (reserveError || !refundId) return jsonError(reserveError?.message.replace(/^.*?: /, "") || "Unable to start refund.", 400);

  const { data: refundRow } = await admin.from("refunds").select("razorpay_payment_id").eq("id", refundId).single();
  const result = await razorpayRequest<{ id?: string; status?: string; error?: { description?: string } }>(
    config,
    `/v1/payments/${encodeURIComponent(String(refundRow?.razorpay_payment_id))}/refund`,
    { method: "POST", body: { amount: amountPaise, speed: "normal", notes: { store_order_id: id, reason }, receipt: `kc_refund_${String(refundId).slice(0, 8)}` } },
  ).catch(() => null);

  if (!result?.ok || !result.data.id) {
    const message = result?.data.error?.description ?? "Razorpay did not accept the refund.";
    await admin.rpc("complete_store_refund", { p_refund_id: refundId, p_razorpay_refund_id: null, p_status: "failed", p_error: message });
    await logAdminAction(admin, user.id, "refund_failed", "store_orders", id, { amountPaise, reason, message });
    return jsonError(message, 502);
  }
  const status = result.data.status === "processed" ? "processed" : "pending";
  await admin.rpc("complete_store_refund", { p_refund_id: refundId, p_razorpay_refund_id: result.data.id, p_status: status, p_error: null });
  await logAdminAction(admin, user.id, "refund_created", "store_orders", id, { amountPaise, reason, razorpay_refund_id: result.data.id });
  try {
    await sendOrderNotification(admin, id, "refund_processed");
  } catch {
    /* recorded per event */
  }
  return NextResponse.json({ success: true, refundId, razorpayRefundId: result.data.id, status });
}
