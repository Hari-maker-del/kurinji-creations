import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { sendOrderNotification } from "@/lib/notifications/order-email";
import type { PaymentRecord } from "./types";

type Order = { id: string; total_paise: number | null; subtotal_paise: number; discount_paise: number | null; loyalty_discount_paise: number | null };
export const orderTotal = (o: Order) => o.total_paise ?? o.subtotal_paise - (o.discount_paise ?? 0) - (o.loyalty_discount_paise ?? 0);

/** The only path that marks an order paid. The browser callback and the webhook both end here. */
export async function confirmPayment(admin: SupabaseClient, order: Order, payment: PaymentRecord, signature: string | null) {
  if (payment.status !== "captured" || payment.currency !== "INR") return { ok: false as const, reason: "not_captured" };
  if (payment.amount !== orderTotal(order)) return { ok: false as const, reason: "amount" };
  const { error } = await admin.rpc("confirm_paid_order_and_decrement_stock", { p_order_id: order.id, p_payment_id: payment.id, p_signature: signature });
  if (error) throw error;
  const { data: after } = await admin.from("store_orders").select("status").eq("id", order.id).single();
  if (after?.status === "confirmed") await sendOrderNotification(admin, order.id, "payment_confirmed").catch(e => console.error("order email:", e));
  return { ok: true as const };
}
