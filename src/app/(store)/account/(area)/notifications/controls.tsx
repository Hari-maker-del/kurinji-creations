"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/components/store-provider";
import { errorText } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";
export function MarkRead() { const router = useRouter(); return <button type="button" className="tap link" onClick={async () => { await createClient().from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null); router.refresh(); }}>Mark all as read</button>; }
type Prefs = { email_orders: boolean; email_offers: boolean; price_drops: boolean; back_in_stock: boolean };
export function Preferences({ userId, value }: { userId: string; value: Prefs }) {
  const { toast } = useStore(); const [p, setP] = useState(value);
  const set = async (k: keyof Prefs, on: boolean) => { const before = p; const next = { ...p, [k]: on }; setP(next); const { error } = await createClient().from("notification_preferences").upsert({ user_id: userId, email_orders: next.email_orders, email_offers: next.email_offers, price_drops: next.price_drops, back_in_stock: next.back_in_stock }); if (error) { setP(before); toast(errorText(error), { bad: true }); } else toast("Saved"); };
  return <section className="mt-10"><h2>What we tell you</h2><div className="mt-2">{([["email_orders", "Email me packing and delivery updates", "Order confirmations are always sent"], ["price_drops", "Tell me when a saved product drops in price"], ["back_in_stock", "Tell me when a product I asked about is back"], ["email_offers", "Email me offers"]] as [keyof Prefs, string, string?][]).map(([k, l, h]) => <label key={k} className="check border-b"><input type="checkbox" checked={p[k]} onChange={e => void set(k, e.target.checked)} /><span>{l}{h && <span className="hint block">{h}</span>}</span></label>)}</div></section>;
}
