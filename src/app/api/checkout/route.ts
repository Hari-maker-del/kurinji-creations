import { createAdminClient } from "@/lib/supabase/admin";
import { currentUser, HttpError, json, rateLimit, route } from "@/lib/api";
import { sendOrderNotification } from "@/lib/notifications/order-email";
import { razorpay } from "@/lib/payments/razorpay";
import { checkoutSchema } from "@/lib/schemas";

export const POST = route(async request => {
  const input = checkoutSchema.parse(await request.json());
  await rateLimit(request, "checkout", 20, 900);
  const online = input.payment_method === "razorpay";
  if (online && !razorpay.configured()) throw new HttpError(503, "Online payment is not available right now. Please try again later or contact us.");
  const user = await currentUser();
  const admin = createAdminClient();
  // Give back stock from abandoned payments first, so it can be bought now even if the scheduled job is late.
  await admin.rpc("expire_unpaid_orders");
  const { data: order, error } = await admin.rpc("place_order", { p: input, p_user: user?.id ?? null, p_verified_phone: user?.phone || null });
  if (error) throw error;
  const base = { id: order.id, token: order.access_token, number: order.order_number, total: order.total_paise };

  if (!online) {
    await sendOrderNotification(admin, order.id, "order_confirmed").catch(e => console.error("order email:", e));
    return json({ ...base, placed: true });
  }
  if (order.payment_status === "paid") return json({ ...base, placed: true });
  let ref = order.razorpay_order_id as string | null;
  if (!ref) {
    try { ref = (await razorpay.createOrder({ amount: order.total_paise, receipt: String(order.order_number), orderId: order.id })).ref; }
    catch (e) {
      console.error("razorpay order:", e);
      await admin.rpc("release_unpaid_order", { p_order: order.id, p_note: "The payment page could not be opened" });
      throw new HttpError(502, "The payment page could not be opened. You have not been charged. Please try again.");
    }
    const { error: saveError } = await admin.from("store_orders").update({ razorpay_order_id: ref }).eq("id", order.id);
    if (saveError) { await admin.rpc("release_unpaid_order", { p_order: order.id }); throw saveError; }
  }
  return json({ ...base, placed: false, pay: { key: process.env.RAZORPAY_KEY_ID, order_id: ref, amount: order.total_paise, name: input.address.name, email: input.address.email, contact: `+91${input.address.phone}` } });
});
