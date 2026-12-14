import { NextResponse } from "next/server";
import { requireAdmin, logAdminAction } from "@/lib/server/auth";
import { isSameOrigin, jsonError, readJson } from "@/lib/server/http";
import { sendOrderNotification, type NotificationEvent } from "@/lib/notifications/order-email";
import { cleanText, isUuid } from "@/lib/validation";
import { ALLOWED_TRANSITIONS, type OrderStatus } from "@/lib/order-status";

export const runtime = "nodejs";

const EVENT_FOR_STATUS: Partial<Record<OrderStatus, NotificationEvent>> = {
  confirmed: "order_confirmed",
  processing: "order_processing",
  shipped: "order_shipped",
  out_for_delivery: "order_out_for_delivery",
  delivered: "order_delivered",
  returned: "order_returned",
};

/**
 * Fulfilment updates. Transitions are validated server-side; cancellation has
 * its own endpoint because it restocks inventory.
 */
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSameOrigin(request)) return jsonError("Invalid request origin.", 403);
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const { admin, user } = auth;
  const { id } = await context.params;
  const body = await readJson(request);
  if (!isUuid(id) || !body) return jsonError("Invalid order or status.", 400);

  const { data: order, error } = await admin.from("store_orders").select("id,order_number,status,payment_status,source").eq("id", id).maybeSingle();
  if (error || !order) return jsonError("Order not found.", 404);

  const update: Record<string, unknown> = {};
  const nextStatus = typeof body.status === "string" ? (body.status as OrderStatus) : null;
  if (nextStatus && nextStatus !== order.status) {
    if (nextStatus === "cancelled") return jsonError("Use the cancel action so stock and points are restored.", 400);
    const allowed = ALLOWED_TRANSITIONS[order.status as OrderStatus] ?? [];
    if (!allowed.includes(nextStatus)) {
      return jsonError(`An order cannot move from "${order.status}" to "${nextStatus}".`, 400);
    }
    if (order.source === "checkout" && order.payment_status !== "paid" && ["confirmed", "processing", "shipped"].includes(nextStatus)) {
      return jsonError("Online orders can only be fulfilled after payment is confirmed.", 400);
    }
    update.status = nextStatus;
    if (nextStatus === "shipped") update.shipped_at = new Date().toISOString();
    if (nextStatus === "delivered") update.delivered_at = new Date().toISOString();
  }
  for (const field of ["tracking_carrier", "tracking_number"] as const) {
    if (typeof body[field] === "string") update[field] = cleanText(body[field], 120) || null;
  }
  if (typeof body.tracking_url === "string") {
    const url = body.tracking_url.trim();
    if (url && !/^https:\/\/[^\s]{4,500}$/.test(url)) return jsonError("Tracking link must start with https://", 400);
    update.tracking_url = url || null;
  }
  if (typeof body.admin_note === "string") update.admin_note = cleanText(body.admin_note, 2000) || null;
  if (Object.keys(update).length === 0) return jsonError("Nothing to update.", 400);

  const { data: saved, error: saveError } = await admin
    .from("store_orders")
    .update(update)
    .eq("id", id)
    .eq("status", order.status) // optimistic concurrency: fail if someone else changed it
    .select("id,order_number,status")
    .maybeSingle();
  if (saveError) return jsonError("Unable to update order.", 500);
  if (!saved) return jsonError("This order was changed by someone else. Refresh and try again.", 409);
  await logAdminAction(admin, user.id, "order_update", "store_orders", id, { from: order.status, ...update });

  let notification = null;
  const event = update.status ? EVENT_FOR_STATUS[update.status as OrderStatus] : undefined;
  if (event && order.source === "checkout") {
    try {
      notification = await sendOrderNotification(admin, id, event);
    } catch {
      notification = { skipped: true };
    }
  }
  return NextResponse.json({ success: true, order: saved, notification });
}
