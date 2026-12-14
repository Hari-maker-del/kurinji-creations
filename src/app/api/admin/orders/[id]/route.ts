import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server/auth";
import { jsonError } from "@/lib/server/http";
import { isUuid } from "@/lib/validation";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  if (!isUuid(id)) return jsonError("Invalid order.", 400);
  const { admin } = auth;
  const [order, items, payments, refunds, notifications, inventory] = await Promise.all([
    admin.from("store_orders").select("*").eq("id", id).maybeSingle(),
    admin.from("order_items").select("*").eq("order_id", id).order("created_at"),
    admin.from("payments").select("id,razorpay_order_id,razorpay_payment_id,amount_paise,currency,status,method,error_code,error_description,created_at").eq("order_id", id).order("created_at"),
    admin.from("refunds").select("id,razorpay_refund_id,amount_paise,status,reason,error_message,created_at").eq("order_id", id).order("created_at"),
    admin.from("store_notification_events").select("id,event_type,channel,delivery_status,error_message,created_at,sent_at").eq("order_id", id).order("created_at"),
    admin.from("store_inventory_logs").select("id,product_name,adjustment,new_stock,event_type,reason,created_at").eq("order_id", id).order("created_at"),
  ]);
  if (order.error) return jsonError("Unable to load order.", 500);
  if (!order.data) return jsonError("Order not found.", 404);
  // Never send the stored Razorpay signature to the browser.
  const { razorpay_signature: _signature, checkout_token: _token, ...safeOrder } = order.data as Record<string, unknown>;
  void _signature;
  void _token;
  return NextResponse.json(
    {
      order: safeOrder,
      items: items.data ?? [],
      payments: payments.data ?? [],
      refunds: refunds.data ?? [],
      notifications: notifications.data ?? [],
      inventory: inventory.data ?? [],
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
