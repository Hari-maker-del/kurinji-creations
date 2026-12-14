import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { razorpayRequest, type RazorpayConfig } from "./razorpay";
import { sendOrderNotification } from "@/lib/notifications/order-email";

type RazorpayPayment = {
  id?: string;
  order_id?: string;
  amount?: number;
  currency?: string;
  status?: string;
  method?: string;
  error_code?: string | null;
  error_description?: string | null;
};

export type ConfirmOutcome =
  | { ok: true; orderNumber: number; alreadyPaid: boolean }
  | { ok: false; status: number; error: string };

/**
 * Confirms a payment for a store order. Trust comes from Razorpay's API (the
 * payment is fetched server-side), never from the browser: the payment must
 * belong to the order's Razorpay order, be captured, and match the stored
 * payable amount and currency exactly. Safe to call repeatedly.
 */
export async function confirmOrderPayment(
  admin: SupabaseClient,
  config: RazorpayConfig,
  match: { orderId?: string; razorpayOrderId: string },
  paymentId: string,
  signature: string | null,
): Promise<ConfirmOutcome> {
  let query = admin.from("store_orders").select("id,order_number,payable_paise,razorpay_order_id,payment_status").eq("razorpay_order_id", match.razorpayOrderId);
  if (match.orderId) query = query.eq("id", match.orderId);
  const { data: order, error } = await query.maybeSingle();
  if (error) return { ok: false, status: 500, error: "Order could not be loaded." };
  if (!order) return { ok: false, status: 404, error: "Order could not be verified." };

  const fetched = await razorpayRequest<RazorpayPayment>(config, `/v1/payments/${encodeURIComponent(paymentId)}`).catch(() => null);
  if (!fetched?.ok) return { ok: false, status: 502, error: "Payment status could not be confirmed with Razorpay." };
  const payment = fetched.data;

  await recordPayment(admin, order.id, match.razorpayOrderId, paymentId, payment);

  if (payment.order_id !== match.razorpayOrderId) return { ok: false, status: 400, error: "Payment does not belong to this order." };
  if (payment.currency !== "INR" || payment.amount !== Number(order.payable_paise)) {
    console.error(`[payments] amount mismatch for order ${order.order_number}`);
    return { ok: false, status: 400, error: "Payment amount does not match the order. Please contact the store." };
  }
  if (payment.status !== "captured") {
    return { ok: false, status: 409, error: "Payment is not captured yet. Please wait a moment and refresh your order status." };
  }

  const alreadyPaid = order.payment_status === "paid";
  const { data: processed, error: confirmError } = await admin.rpc("confirm_paid_order_and_decrement_stock", {
    p_order_id: order.id,
    p_payment_id: paymentId,
    p_signature: signature,
  });
  if (confirmError || processed !== true) {
    console.error(`[payments] confirmation failed for order ${order.order_number}: ${confirmError?.message ?? "unknown"}`);
    return { ok: false, status: 500, error: "Payment received; your order is being reconciled. We'll contact you shortly." };
  }
  if (!alreadyPaid) {
    try {
      await sendOrderNotification(admin, order.id, "payment_confirmed");
    } catch {
      /* Delivery problems are recorded per event and must not fail payment confirmation. */
    }
  }
  return { ok: true, orderNumber: Number(order.order_number), alreadyPaid };
}

export async function recordPayment(
  admin: SupabaseClient,
  orderId: string,
  razorpayOrderId: string,
  paymentId: string,
  payment: RazorpayPayment,
) {
  const status = ["created", "authorized", "captured", "failed", "refunded"].includes(String(payment.status)) ? payment.status : "created";
  const { error } = await admin.from("payments").upsert(
    {
      order_id: orderId,
      razorpay_order_id: razorpayOrderId,
      razorpay_payment_id: paymentId,
      amount_paise: Number(payment.amount) || 0,
      currency: payment.currency || "INR",
      status,
      method: payment.method ?? null,
      error_code: payment.error_code ?? null,
      error_description: payment.error_description ? String(payment.error_description).slice(0, 300) : null,
    },
    { onConflict: "razorpay_payment_id" },
  );
  if (error) console.warn(`[payments] could not record payment ${paymentId}`);
}
