import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { requireAdmin } from "@/lib/server/auth";
import { isSameOrigin, jsonError } from "@/lib/server/http";
import { CATALOG_TAG } from "@/lib/catalog";
import { SETTINGS_TAG } from "@/lib/site";

/** Lets the dashboard publish catalogue/content changes to the storefront immediately. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError("Invalid request origin.", 403);
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  revalidateTag(CATALOG_TAG);
  revalidateTag(SETTINGS_TAG);
  return NextResponse.json({ success: true });
}
