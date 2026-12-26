import { createAdminClient } from "@/lib/supabase/admin";
import { currentUser, json, rateLimit, route } from "@/lib/api";
import { quoteSchema } from "@/lib/schemas";

/** Current prices, stock, discount and delivery for a bag. Checkout uses the same database function. */
export const POST = route(async request => {
  const quote = quoteSchema.parse(await request.json());
  await rateLimit(request, "price", 240, 300);
  const user = await currentUser();
  const { data, error } = await createAdminClient().rpc("price_cart", { p: quote, p_user: user?.id ?? null, p_phone: user?.phone || null });
  if (error) throw error;
  return json(data);
});
