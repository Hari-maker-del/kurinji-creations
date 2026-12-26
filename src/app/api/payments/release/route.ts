import { z } from "zod";
import { json, route } from "@/lib/api";
import { openOrder } from "@/lib/order-access";

/** The shopper chose not to pay: the held stock, points and coupon go back at once. */
export const POST = route(async request => {
  const b = z.object({ order: z.uuid(), token: z.uuid().optional() }).parse(await request.json());
  const { order, admin } = await openOrder(b.order, b.token);
  const { data, error } = await admin.rpc("release_unpaid_order", { p_order: order.id, p_note: "Cancelled by the customer before payment" });
  if (error) throw error;
  return json({ released: data });
});
