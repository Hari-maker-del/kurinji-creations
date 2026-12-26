import { currentUser, HttpError, json, rateLimit, route } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";

/** Deletes the signed-in person's own account. Orders stay for tax records with the account link removed. */
export const DELETE = route(async request => {
  const user = await currentUser();
  if (!user) throw new HttpError(401, "Sign in to continue.");
  await rateLimit(request, "delete-account", 5, 3600, user.id);
  const admin = createAdminClient();
  const [{ data: open }, { data: seller }, { data: staff }] = await Promise.all([
    admin.from("store_order_items").select("id,store_orders!inner(user_id)").eq("store_orders.user_id", user.id).not("status", "in", "(delivered,cancelled,returned,refunded,replaced)").limit(1),
    admin.from("sellers").select("id").eq("owner_user_id", user.id).maybeSingle(),
    admin.from("staff_members").select("user_id").eq("user_id", user.id).maybeSingle()]);
  if (open?.length) throw new HttpError(409, "You have an order in progress. You can delete your account once it is delivered or cancelled.");
  if (seller || staff) throw new HttpError(409, "This account runs a shop or helps run this store. Contact support to close it.");
  const { data: files } = await admin.storage.from("customer-photos").list(user.id, { limit: 1000 });
  if (files?.length) await admin.storage.from("customer-photos").remove(files.map(f => `${user.id}/${f.name}`));
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) throw error;
  return json({ ok: true });
});
