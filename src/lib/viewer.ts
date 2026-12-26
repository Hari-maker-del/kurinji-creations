import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";

/** The signed-in person, their staff permissions and their seller account, once per request. */
export const getViewer = cache(async () => {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return null;
  const [{ data: permissions }, { data: seller }] = await Promise.all([
    db.rpc("my_permissions"),
    db.from("sellers").select("id,business_name,slug,status,review_note,about,commission_bps,is_house").eq("owner_user_id", user.id).maybeSingle(),
  ]);
  const perms = (permissions ?? []) as string[];
  return { db, user, seller, permissions: perms, can: (p: string) => perms.includes("*") || perms.includes(p), name: (user.user_metadata?.full_name as string) || "" };
});

export async function requireViewer(next: string) {
  const viewer = await getViewer();
  if (!viewer) redirect(`/login?next=${encodeURIComponent(next)}`);
  return viewer;
}
