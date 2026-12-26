import { z } from "zod";
import { rateLimit, route } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";

/** Sellers pay per click, so clicks are limited per network as well as once per visitor per day. */
export const POST = route(async request => {
  const b = z.object({ campaign: z.uuid(), visitor: z.string().min(16).max(60) }).parse(await request.json());
  await rateLimit(request, `ad-${b.campaign}`, 3, 86400);
  await createAdminClient().rpc("record_ad_click", { p_id: b.campaign, p_visitor: b.visitor });
  return new Response(null, { status: 204 });
});
