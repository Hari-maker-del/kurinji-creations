import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { SellerOrder } from "@/components/work/orders";
const paid = ["paid", "partially_refunded", "refunded"];
/** One order split by seller, in the same shape sellers get, so staff and sellers use the same packing screen. */
export async function staffOrder(db: SupabaseClient, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data: o } = await db.from("store_orders").select("*").eq("id", id).maybeSingle(); if (!o) return null;
  const [{ data: items }, { data: shipments }] = await Promise.all([db.from("store_order_items").select("*,sellers(business_name)").eq("order_id", id).order("name"), db.from("shipments").select("*,shipment_items(item_id)").eq("order_id", id)]);
  const parts = new Map<string, SellerOrder>();
  for (const i of items ?? []) {
    const key = i.seller_id as string; const shipment = shipments?.find(s => s.shipment_items.some((x: { item_id: string }) => x.item_id === i.id)) ?? null;
    if (!parts.has(key)) parts.set(key, { order_id: o.id, order_number: o.order_number, created_at: o.created_at, payment_method: o.payment_method, paid: paid.includes(o.payment_status), name: o.customer_name, phone: o.phone, address: o.address, note: o.customer_note, gift_message: o.gift_message, delivery_option: o.delivery_option, collect_paise: 0, items: [], seller_id: key, seller_name: i.sellers?.business_name ?? "Seller" });
    parts.get(key)!.items.push({ ...i, shipment });
  }
  await Promise.all([...parts].map(async ([seller, part]) => { part.collect_paise = Number((await db.rpc("cash_to_collect", { p_order: id, p_seller: seller })).data ?? 0); }));
  return { order: o, items: items ?? [], parts: [...parts.values()] };
}
