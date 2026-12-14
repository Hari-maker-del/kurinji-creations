import { NextResponse } from "next/server";
import { requireAdmin, logAdminAction } from "@/lib/server/auth";
import { isSameOrigin, jsonError, readJson } from "@/lib/server/http";
import { sendOrderNotification } from "@/lib/notifications/order-email";
import { cleanText, isUuid } from "@/lib/validation";

export const runtime = "nodejs";

/** Cancels an order that has not shipped, restoring stock and loyalty points atomically. */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSameOrigin(request)) return jsonError("Invalid request origin.", 403);
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const { admin, user } = auth;
  const { id } = await context.params;
  const body = await readJson(request);
  const reason = cleanText(body?.reason, 500);
  if (!isUuid(id)) return jsonError("Invalid order.", 400);
  if (reason.length < 3) return jsonError("Enter a cancellation reason.", 400);
  const { data: before } = await admin.from("store_orders").select("status,payment_status,source").eq("id", id).maybeSingle();
  if (!before) return jsonError("Order not found.", 404);
  const { error } = await admin.rpc("cancel_store_order", { p_order_id: id, p_reason: reason, p_actor: user.id });
  if (error) return jsonError(error.message.includes("shipped") ? "Orders that have shipped cannot be cancelled. Mark them as returned instead." : "Unable to cancel this order.", 400);
  await logAdminAction(admin, user.id, "order_cancel", "store_orders", id, { reason, previous_status: before.status });
  let notification = null;
  if (before.status !== "cancelled" && before.source === "checkout") {
    try {
      notification = await sendOrderNotification(admin, id, "order_cancelled");
    } catch {
      notification = { skipped: true };
    }
  }
  return NextResponse.json({ success: true, refundRequired: before.payment_status === "paid", notification });
}
