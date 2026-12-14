import "server-only";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { jsonError } from "./http";

export async function getSessionUser(): Promise<User | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();
    return error ? null : data.user;
  } catch {
    return null;
  }
}

type AdminContext = { ok: true; user: User; admin: SupabaseClient } | { ok: false; response: Response };

/**
 * Server-side admin authorization. The dashboard UI hides links for
 * non-admins, but this check is what actually protects admin operations.
 */
export async function requireAdmin(): Promise<AdminContext> {
  const user = await getSessionUser();
  if (!user) return { ok: false, response: jsonError("Sign in required.", 401) };
  let admin: SupabaseClient;
  try {
    admin = createAdminClient();
  } catch {
    return { ok: false, response: jsonError("Server is not configured.", 503) };
  }
  const { data, error } = await admin.from("store_admins").select("user_id").eq("user_id", user.id).maybeSingle();
  if (error || !data) return { ok: false, response: jsonError("Store administrator access required.", 403) };
  return { ok: true, user, admin };
}

export async function logAdminAction(
  admin: SupabaseClient,
  actorId: string,
  action: string,
  entityType: string,
  entityId: string | null,
  details: Record<string, unknown> = {},
) {
  const { error } = await admin.from("admin_audit_logs").insert({
    actor_id: actorId,
    action,
    entity_type: entityType,
    entity_id: entityId,
    details,
  });
  if (error) console.warn(`[audit] could not record ${action} on ${entityType}`);
}
