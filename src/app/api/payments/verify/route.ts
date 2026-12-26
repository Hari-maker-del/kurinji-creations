import { z } from "zod";
import { HttpError, json, rateLimit, route } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";
import { confirmPayment } from "@/lib/payments/confirm";
import { razorpay } from "@/lib/payments/razorpay";

const schema = z.object({ order: z.uuid(), razorpay_order_id: z.string().min(5).max(60), razorpay_payment_id: z.string().min(5).max(60), razorpay_signature: z.string().length(64) });

/** The browser says the payment worked. That is checked twice: the gateway's signature, then the gateway itself. */
export const POST = route(async request => {
  const b = schema.parse(await request.json());
  await rateLimit(request, "verify", 30, 600);
  if (!razorpay.verifySignature({ orderRef: b.razorpay_order_id, paymentId: b.razorpay_payment_id, signature: b.razorpay_signature })) throw new HttpError(400, "This payment could not be verified.");
  const admin = createAdminClient();
  const { data: order } = await admin.from("store_orders").select("id,access_token,total_paise,subtotal_paise,discount_paise,loyalty_discount_paise,razorpay_order_id").eq("id", b.order).eq("razorpay_order_id", b.razorpay_order_id).maybeSingle();
  if (!order) throw new HttpError(404, "We could not find this order.");
  const payment = await razorpay.getPayment(b.razorpay_payment_id);
  if (payment.orderRef !== b.razorpay_order_id) throw new HttpError(400, "This payment belongs to another order.");
  const result = await confirmPayment(admin, order, payment, b.razorpay_signature);
  if (!result.ok) throw new HttpError(409, "The bank has not finished this payment yet. Your order page updates as soon as it does.");
  return json({ ok: true, token: order.access_token });
});
