import "server-only";
import type { User } from "@supabase/supabase-js";
import { createAdminClient } from "./supabase/admin";

/** Points belong to a mobile number, so they open only for the account that verified that number. */
export async function getLoyalty(user: User | null) {
  const phone = user?.phone?.replace(/\D/g, "").slice(-10);
  if (!phone || phone.length !== 10 || !user?.phone_confirmed_at) return null;
  const admin = createAdminClient();
  const { data: account } = await admin.from("store_loyalty_accounts").select("id,points_balance,lifetime_points,tier,referral_code").in("phone", [phone, `91${phone}`, `+91${phone}`, `0${phone}`]).order("created_at").limit(1).maybeSingle();
  return account;
}
