import { z } from "zod";
import { HttpError, json, requireStaff, route, uuid } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";
/** Blocks or unblocks sign-in for a customer. Staff and owners cannot be blocked from here. */
export const POST = route<{ params: Promise<{ id: string }> }>(async (request, { params }) => {
  const id = uuid((await params).id); const { user } = await requireStaff("customers");
  const { blocked, reason } = z.object({ blocked: z.boolean(), reason: z.string().trim().max(300).nullish() }).parse(await request.json());
  if (blocked && (reason ?? "").length < 5) throw new HttpError(400, "Write the reason for the block.");
  const admin = createAdminClient();
  const [{ data: owner }, { data: staff }] = await Promise.all([admin.from("store_admins").select("user_id").eq("user_id", id).maybeSingle(), admin.from("staff_members").select("user_id").eq("user_id", id).maybeSingle()]);
  if (owner || staff || id === user.id) throw new HttpError(403, "Remove this person's staff role before blocking them.");
  const { error } = await admin.auth.admin.updateUserById(id, { ban_duration: blocked ? "876000h" : "none" });
  if (error) throw new HttpError(502, "The account could not be changed. Please try again.");
  await admin.from("audit_logs").insert({ actor_id: user.id, action: blocked ? "blocked" : "unblocked", entity: "customers", entity_id: id, detail: { reason: reason ?? null } });
  return json({ ok: true });
});
