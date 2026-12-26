import { hmacMatches } from "@/lib/payments/razorpay";
import { createHmac } from "node:crypto";
import { json, route } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";

/** Returns stock from orders nobody paid for. Schedule every few minutes with `Authorization: Bearer $CRON_SECRET`. */
export const GET = route(async request => {
  const secret = process.env.CRON_SECRET;
  if (!secret) return json({ error: "CRON_SECRET is not set." }, 503);
  const given = createHmac("sha256", secret).update(request.headers.get("authorization") ?? "").digest("hex");
  if (!hmacMatches(secret, `Bearer ${secret}`, given)) return json({ error: "Not allowed." }, 401);
  const { data, error } = await createAdminClient().rpc("expire_unpaid_orders");
  if (error) throw error;
  return json({ released: data });
});
