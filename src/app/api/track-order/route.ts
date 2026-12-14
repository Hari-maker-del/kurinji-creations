import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSameOrigin, jsonError, rateLimit, readJson } from "@/lib/server/http";

export const runtime = "nodejs";

/** Guest order tracking: order number + the phone or email used at checkout. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError("Invalid request origin.", 403);
  const body = await readJson(request, 2000);
  const orderNumber = Number(String(body?.orderNumber ?? "").replace(/[^0-9]/g, ""));
  const contact = typeof body?.contact === "string" ? body.contact.trim().slice(0, 254) : "";
  if (!Number.isSafeInteger(orderNumber) || orderNumber <= 0 || contact.length < 5) {
    return jsonError("Enter your order number and the phone number or email used at checkout.", 400);
  }
  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return jsonError("Order tracking is temporarily unavailable.", 503);
  }
  if (!(await rateLimit(admin, request, "track", 10, 600))) return jsonError("Too many attempts. Please try again in a few minutes.", 429);
  const { data, error } = await admin.rpc("track_store_order", { p_order_number: orderNumber, p_contact: contact });
  if (error) return jsonError("Order tracking is temporarily unavailable.", 503);
  const order = Array.isArray(data) ? data[0] : null;
  if (!order) return jsonError("We couldn't find an order with those details.", 404);
  return NextResponse.json({ order }, { headers: { "Cache-Control": "no-store" } });
}
