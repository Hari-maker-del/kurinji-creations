import { z } from "zod";
import { json, rateLimit, route } from "@/lib/api";
import { emailSchema } from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase/admin";

export const POST = route(async request => {
  const { email } = z.object({ email: emailSchema }).parse(await request.json());
  await rateLimit(request, "newsletter", 5, 3600);
  const { error } = await createAdminClient().from("newsletter_subscribers").upsert({ email: email.toLowerCase(), unsubscribed_at: null });
  if (error) throw error;
  return json({ ok: true });
});
