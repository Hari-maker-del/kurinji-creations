import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import pg from "pg";
import { randomUUID } from "node:crypto";
process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!, anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
if (!url.includes("127.0.0.1")) throw new Error("Database tests only run against the local stack.");
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
export const service = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, opts);
export const anon = createClient(url, anonKey, opts);
export const sql = new pg.Pool({ connectionString: "postgres://postgres@127.0.0.1:54322/kurinji" });
export const as = async (who: string, password = "demo-password-1"): Promise<SupabaseClient> => {
  const c = createClient(url, anonKey, opts), { error } = await c.auth.signInWithPassword({ email: who.includes("@") ? who : `${who}@demo.test`, password });
  if (error) throw error; return c;
};
export const newUser = async () => { const email = `t-${randomUUID().slice(0, 8)}@test.local`; const { data, error } = await service.auth.admin.createUser({ email, password: "test-password-1", email_confirm: true }); if (error) throw error; return { id: data.user!.id, email, client: await as(email, "test-password-1") }; };
export async function rpc<T = any>(c: SupabaseClient, fn: string, args: object = {}): Promise<T> { const { data, error } = await c.rpc(fn, args); if (error) throw new Error(error.message); return data as T; }
export const address = (o = {}) => ({ name: "Test Person", phone: "9" + String(Math.floor(Math.random() * 1e9)).padStart(9, "0"), line1: "5 Test Street", city: "Chennai", state: "Tamil Nadu", pincode: "600001", ...o });
export const product = async (o: object = {}) => {
  const { data, error } = await service.from("products").insert({ name: "Test piece " + randomUUID().slice(0, 6), slug: randomUUID(), price_paise: 50000, stock_quantity: 5, is_active: true, ...o }).select().single();
  if (error) throw error; return data;
};
export const order = (items: { product_id: string; quantity: number; variant_id?: string }[], o: any = {}, user: string | null = null, phone: string | null = null) => rpc(service, "place_order", { p: { idempotency_key: randomUUID(), payment_method: "razorpay", address: address(), items, ...o }, p_user: user, p_verified_phone: phone });
export const pay = (id: string) => rpc(service, "confirm_paid_order_and_decrement_stock", { p_order_id: id, p_payment_id: "pay_" + randomUUID() });
export const row = async (table: string, id: string) => (await sql.query(`select * from public.${table} where id=$1`, [id])).rows[0];
export const itemsOf = async (id: string) => (await sql.query("select * from public.store_order_items where order_id=$1 order by name", [id])).rows;
export const sellerId = async () => (await sql.query("select id from public.sellers where slug='demo-leather-works'")).rows[0].id;
export const deliver = async (c: SupabaseClient, items: any[]) => {
  for (const i of items) await rpc(c, "advance_order_item", { p_item: i.id, p_status: "packed" });
  const s = await rpc(c, "create_shipment", { p_items: items.map(i => i.id), p_courier: "Test Courier", p_tracking: "TC123456" });
  await rpc(c, "update_shipment", { p_id: s, p_status: "delivered", p_note: "Received at door" }); return s;
};
