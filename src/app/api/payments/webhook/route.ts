import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getRazorpayConfig, verifyWebhookSignature } from "@/lib/server/razorpay";
import { confirmOrderPayment, recordPayment } from "@/lib/server/payments";
import { sendOrderNotification } from "@/lib/notifications/order-email";

export const runtime = "nodejs";

type Entity = Record<string, unknown>;

/**
 * Razorpay webhook. Subscribe to: payment.captured, order.paid, payment.failed,
 * refund.processed, refund.failed. Every request is signature-verified and
 * de-duplicated by the x-razorpay-event-id header.
 */
export async function POST(request: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  const config = getRazorpayConfig();
  if (!secret || !config || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Webhook is not configured." }, { status: 503 });
  }
  const rawBody = await request.text();
  if (rawBody.length > 200_000) return NextResponse.json({ error: "Payload too large." }, { status: 413 });
  const signature = request.headers.get("x-razorpay-signature") ?? "";
  if (!verifyWebhookSignature(rawBody, signature, secret)) {
    return NextResponse.json({ error: "Webhook signature verification failed." }, { status: 400 });
  }

  let event: { event?: string; payload?: Record<string, { entity?: Entity }> };
  try {
    event = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid webhook payload." }, { status: 400 });
  }
  const eventType = String(event.event ?? "");
  const admin = createAdminClient();

  // De-duplicate deliveries. Razorpay retries until it receives a 2xx.
  const eventId = request.headers.get("x-razorpay-event-id");
  if (eventId) {
    const { data: seen } = await admin.from("razorpay_webhook_events").select("processed_at").eq("event_id", eventId).maybeSingle();
    if (seen?.processed_at) return NextResponse.json({ received: true, duplicate: true });
    if (!seen) await admin.from("razorpay_webhook_events").insert({ event_id: eventId, event_type: eventType.slice(0, 60) });
  }
  const markProcessed = async () => {
    if (eventId) await admin.from("razorpay_webhook_events").update({ processed_at: new Date().toISOString() }).eq("event_id", eventId);
  };

  const payment = event.payload?.payment?.entity;
  const refund = event.payload?.refund?.entity;

  if (eventType === "payment.captured" || eventType === "order.paid") {
    const razorpayOrderId = String(payment?.order_id ?? event.payload?.order?.entity?.id ?? "");
    const paymentId = String(payment?.id ?? "");
    if (!razorpayOrderId || !paymentId) {
      await markProcessed();
      return NextResponse.json({ received: true });
    }
    const outcome = await confirmOrderPayment(admin, config, { razorpayOrderId }, paymentId, null);
    if (!outcome.ok && outcome.status === 404) {
      // Not one of our store orders (e.g. a payment link) – acknowledge.
      await markProcessed();
      return NextResponse.json({ received: true });
    }
    if (!outcome.ok) return NextResponse.json({ error: outcome.error }, { status: outcome.status >= 500 ? 500 : 422 });
    await markProcessed();
    return NextResponse.json({ received: true });
  }

  if (eventType === "payment.failed" && payment?.order_id && payment?.id) {
    const { data: order } = await admin.from("store_orders").select("id,payment_status").eq("razorpay_order_id", String(payment.order_id)).maybeSingle();
    if (order) {
      await recordPayment(admin, order.id, String(payment.order_id), String(payment.id), payment);
      // Customers can retry inside the same Razorpay checkout, so reservations are
      // kept; a later capture still confirms the order.
      if (order.payment_status === "pending") {
        await admin.from("store_orders").update({ payment_status: "failed" }).eq("id", order.id).eq("payment_status", "pending");
      }
    }
    await markProcessed();
    return NextResponse.json({ received: true });
  }

  if ((eventType === "refund.processed" || eventType === "refund.failed") && refund?.id) {
    const { data: row } = await admin.from("refunds").select("id,order_id,status").eq("razorpay_refund_id", String(refund.id)).maybeSingle();
    if (row) {
      const status = eventType === "refund.processed" ? "processed" : "failed";
      await admin.rpc("complete_store_refund", { p_refund_id: row.id, p_razorpay_refund_id: String(refund.id), p_status: status, p_error: null });
      if (status === "processed" && row.status !== "processed") {
        try {
          await sendOrderNotification(admin, row.order_id, "refund_processed");
        } catch {
          /* recorded per event */
        }
      }
    }
    await markProcessed();
    return NextResponse.json({ received: true });
  }

  await markProcessed();
  return NextResponse.json({ received: true });
}
