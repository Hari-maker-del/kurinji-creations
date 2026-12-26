import "server-only";
import { currentUser, HttpError, uuid } from "./api";
import { createAdminClient } from "./supabase/admin";
import { createClient } from "./supabase/server";

/** An order opens for its signed-in owner or for whoever holds its private link. With `staff`, row security also lets order, finance and delivery staff read it. */
export async function openOrder(id: string, token?: string | null, staff = false) {
  uuid(id);
  const admin = createAdminClient();
  if (token && /^[0-9a-f-]{36}$/i.test(token)) {
    const { data } = await admin.from("store_orders").select("*").eq("id", id).eq("access_token", token).maybeSingle();
    if (data) return { order: data, admin };
  }
  if (await currentUser()) {
    const db = await createClient();
    const { data: mine } = await db.rpc("owns_order", { p: id });
    if (mine) { const { data } = await admin.from("store_orders").select("*").eq("id", id).maybeSingle(); if (data) return { order: data, admin }; }
  }
  if (staff && (await currentUser())) { const { data } = await (await createClient()).from("store_orders").select("*").eq("id", id).maybeSingle(); if (data) return { order: data, admin }; }
  throw new HttpError(404, "We could not find this order.");
}
