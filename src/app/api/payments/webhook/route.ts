import { json } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";
import { confirmPayment } from "@/lib/payments/confirm";
import { hmacMatches } from "@/lib/payments/razorpay";

/** Razorpay calls this even if the shopper closes the browser. A 5xx makes Razorpay retry; every step is safe to repeat. */
export async function POST(request: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return json({ error: "Webhook is not configured." }, 503);
  const raw = await request.text();
  if (!hmacMatches(secret, raw, request.headers.get("x-razorpay-signature") ?? "")) return json({ error: "Invalid signature." }, 400);
  let event;
  try { event = JSON.parse(raw); } catch { return json({ error: "Invalid body." }, 400); }
  try {
    const admin = createAdminClient();
    const payment = event.payload?.payment?.entity, refund = event.payload?.refund?.entity;

    if (event.event === "refund.processed" || event.event === "refund.failed") {
      const id = refund?.notes?.refund_id;
      if (typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id)) {
        const { error } = await admin.rpc("settle_refund", { p_id: id, p_ok: event.event === "refund.processed", p_ref: refund.id, p_error: event.event === "refund.failed" ? "The bank rejected the refund" : null });
        if (error) throw error;
      }
      return json({ received: true });
    }
    if (!payment?.order_id) return json({ received: true });
    const { data: order, error } = await admin.from("store_orders").select("id,total_paise,subtotal_paise,discount_paise,loyalty_discount_paise,payment_status").eq("razorpay_order_id", payment.order_id).maybeSingle();
    if (error) throw error;
    if (!order) return json({ received: true });

    if (event.event === "payment.failed") {
      // The stock stays held until the payment window closes, so the shopper can try another method.
      await admin.from("payment_transactions").upsert({ order_id: order.id, provider: "razorpay", kind: "failed", provider_ref: payment.id, amount_paise: payment.amount, detail: String(payment.error_description ?? "").slice(0, 300) }, { onConflict: "provider,kind,provider_ref", ignoreDuplicates: true });
      await admin.from("store_orders").update({ payment_status: "failed" }).eq("id", order.id).eq("payment_status", "pending");
    } else if (event.event === "payment.captured" || event.event === "order.paid") {
      const result = await confirmPayment(admin, order, { id: payment.id, orderRef: payment.order_id, amount: payment.amount, currency: payment.currency, status: payment.status }, null);
      if (!result.ok && result.reason === "amount") { console.error("payment amount does not match order", order.id, payment.id); return json({ error: "Amount mismatch." }, 400); }
    }
    return json({ received: true });
  } catch (e) { console.error("webhook:", e); return json({ error: "Not processed." }, 500); }
}
