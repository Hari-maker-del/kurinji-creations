import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server/auth";
import { jsonError } from "@/lib/server/http";

export const runtime = "nodejs";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const { admin } = auth;
  const { data: events, error } = await admin
    .from("store_notification_events")
    .select("id,order_id,event_type,channel,recipient_email,delivery_status,provider_message_id,error_message,created_at,sent_at")
    .order("created_at", { ascending: false })
    .limit(150);
  if (error) return jsonError("Unable to load notification history.", 500);
  const orderIds = [...new Set((events ?? []).map((event) => event.order_id))];
  const { data: orders, error: ordersError } = orderIds.length
    ? await admin.from("store_orders").select("id,order_number,customer_name").in("id", orderIds)
    : { data: [], error: null };
  if (ordersError) return jsonError("Unable to load notification order details.", 500);
  const orderMap = new Map((orders ?? []).map((order) => [order.id, order]));
  return NextResponse.json({ events: (events ?? []).map((event) => ({ ...event, order: orderMap.get(event.order_id) ?? null })) });
}
