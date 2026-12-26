import { z } from "zod";
import { HttpError, json, rateLimit, route } from "@/lib/api";
import { openOrder } from "@/lib/order-access";
import { orderTotal } from "@/lib/payments/confirm";

/** Reopens the payment page for an order whose stock is still held. */
export const POST = route(async request => {
  const b = z.object({ order: z.uuid(), token: z.uuid().optional() }).parse(await request.json());
  await rateLimit(request, "resume", 30, 600);
  const { order: o } = await openOrder(b.order, b.token);
  if (o.payment_status === "paid") return json({ paid: true });
  if (!["pending", "failed"].includes(o.payment_status) || !o.stock_held || !o.razorpay_order_id) throw new HttpError(409, "The time to pay for this order has passed. Add the items to your bag again.");
  return json({ id: o.id, token: o.access_token, pay: { key: process.env.RAZORPAY_KEY_ID, order_id: o.razorpay_order_id, amount: orderTotal(o), name: o.customer_name, email: o.email ?? "", contact: `+91${o.phone}` } });
});
