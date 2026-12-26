import { z } from "zod";
import { HttpError, json, rateLimit, route } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";

/** Order lookup for guests. Both details must match, and guesses are limited. */
export const POST = route(async request => {
  const b = z.object({ number: z.coerce.number({ error: "Enter the order number from your email." }).int().positive().max(1e12), phone: z.string().transform(v => v.replace(/\D/g, "").slice(-10)).pipe(z.string().regex(/^\d{10}$/, "Enter the 10-digit mobile number used on the order.")) }).parse(await request.json());
  await rateLimit(request, "track", 8, 900);
  await rateLimit(request, "track-order", 12, 3600, String(b.number));
  const { data } = await createAdminClient().from("store_orders").select("id,access_token,phone").eq("order_number", b.number).maybeSingle();
  if (!data || data.phone.replace(/\D/g, "").slice(-10) !== b.phone) throw new HttpError(404, "No order matches this number and mobile. Check both and try again.");
  return json({ href: `/order/${data.id}?token=${data.access_token}` });
});
