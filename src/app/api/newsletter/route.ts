import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSameOrigin, jsonError, rateLimit, readJson } from "@/lib/server/http";
import { isValidEmail } from "@/lib/validation";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError("Invalid request origin.", 403);
  const body = await readJson(request, 2000);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!isValidEmail(email)) return jsonError("Please enter a valid email address.", 400);
  if (body?.consent !== true) return jsonError("Please confirm you'd like to receive our emails.", 400);
  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return jsonError("Subscriptions are temporarily unavailable.", 503);
  }
  if (!(await rateLimit(admin, request, "newsletter", 5, 3600))) return jsonError("Too many attempts. Please try again later.", 429);
  const { data: existing } = await admin.from("newsletter_subscribers").select("id,status").ilike("email", email).maybeSingle();
  if (existing) {
    if (existing.status !== "subscribed") {
      await admin.from("newsletter_subscribers").update({ status: "subscribed", consent_at: new Date().toISOString() }).eq("id", existing.id);
    }
  } else {
    const { error } = await admin.from("newsletter_subscribers").insert({ email, source: "website" });
    if (error && error.code !== "23505") return jsonError("We couldn't subscribe you right now. Please try again.", 500);
  }
  // Same response whether or not the address was already subscribed (no enumeration).
  return NextResponse.json({ success: true });
}
