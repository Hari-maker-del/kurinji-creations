import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";

/** The signed-in person, and their staff permissions, once per request. */
export const getViewer = cache(async () => {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return null;
  const { data: permissions } = await db.rpc("my_permissions");
  const perms = (permissions ?? []) as string[];
  return { db, user, permissions: perms, can: (p: string) => perms.includes("*") || perms.includes(p), name: (user.user_metadata?.full_name as string) || "" };
});

export async function requireViewer(next: string) {
  const viewer = await getViewer();
  if (!viewer) redirect(`${next.startsWith("/admin") ? "/admin" : ""}/login?next=${encodeURIComponent(next)}`);
  return viewer;
}

/** For admin pages: the page renders only for roles that hold one of the permissions. The database enforces the same rule. */
export async function requirePermission(...any: string[]) {
  const viewer = await requireViewer("/admin");
  if (!any.some(viewer.can)) redirect("/admin");
  return viewer;
}
