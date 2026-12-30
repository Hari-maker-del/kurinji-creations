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
    db.rpc("my_seller"),
  ]);
  type Seller = { id: string; business_name: string; slug: string; status: "pending" | "approved" | "rejected" | "suspended"; review_note: string | null; about: string | null; commission_bps: number; is_house: boolean; rating_avg: number | null };
  const perms = (permissions ?? []) as string[];
  return { db, user, seller: seller as Seller | null, permissions: perms, can: (p: string) => perms.includes("*") || perms.includes(p), name: (user.user_metadata?.full_name as string) || "" };
});

export async function requireViewer(next: string) {
  const viewer = await getViewer();
  if (!viewer) redirect(`${next.startsWith("/admin") ? "/admin" : ""}/login?next=${encodeURIComponent(next)}`);
  return viewer;
}

/** For seller pages: an approved shop, or back to the page that explains what is missing. */
export async function requireSeller(next = "/seller") {
  const viewer = await requireViewer(next);
  if (viewer.seller?.status !== "approved") redirect("/seller");
  return { ...viewer, seller: viewer.seller };
}
/** For admin pages: the page renders only for roles that hold one of the permissions. The database enforces the same rule. */
export async function requirePermission(...any: string[]) {
  const viewer = await requireViewer("/admin");
  if (!any.some(viewer.can)) redirect("/admin");
  return viewer;
}
