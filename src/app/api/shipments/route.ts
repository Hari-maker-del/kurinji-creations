import { z } from "zod";
import { json, route } from "@/lib/api";
import { sendOrderNotification } from "@/lib/notifications/order-email";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// The database functions run as the signed-in person and check that the items are theirs. Email needs the service key, so it happens here.
async function email(order: string, status: string) {
  const event = { shipped: "order_shipped", delivered: "order_delivered" } as const;
  if (status in event) await sendOrderNotification(createAdminClient(), order, event[status as keyof typeof event]).catch(e => console.error("shipment email:", e));
}
export const POST = route(async request => {
  const b = z.object({ items: z.array(z.uuid()).min(1, "Choose what is in the parcel.").max(50), courier: z.string().trim().min(2, "Enter the courier.").max(60), tracking: z.string().trim().min(4, "Enter the tracking number.").max(60), url: z.url({ protocol: /^https$/, error: "The tracking link must start with https://" }).nullable(), warehouse: z.uuid().nullable() }).parse(await request.json());
  const db = await createClient();
  const { data: id, error } = await db.rpc("create_shipment", { p_items: b.items, p_courier: b.courier, p_tracking: b.tracking, p_url: b.url, p_warehouse: b.warehouse });
  if (error) throw error;
  const { data: s } = await db.from("shipments").select("order_id").eq("id", id).single();
  if (s) await email(s.order_id, "shipped");
  return json({ id });
});
export const PATCH = route(async request => {
  const b = z.object({ shipment: z.uuid(), status: z.enum(["out_for_delivery", "delivered", "delivery_failed"]), note: z.string().trim().max(300).nullish() }).parse(await request.json());
  const db = await createClient();
  const { error } = await db.rpc("update_shipment", { p_id: b.shipment, p_status: b.status, p_note: b.note ?? null });
  if (error) throw error;
  const { data: s } = await db.from("shipments").select("order_id").eq("id", b.shipment).single();
  if (s) await email(s.order_id, b.status);
  return json({ ok: true });
});
