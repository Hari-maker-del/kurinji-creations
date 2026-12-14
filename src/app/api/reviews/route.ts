import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSessionUser } from "@/lib/server/auth";
import { isSameOrigin, jsonError, rateLimit, readJson } from "@/lib/server/http";
import { cleanText, isUuid } from "@/lib/validation";

export const runtime = "nodejs";

/** Verified-purchase reviews. Submitted reviews stay hidden until the owner approves them. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError("Invalid request origin.", 403);
  const user = await getSessionUser();
  if (!user) return jsonError("Please sign in to write a review.", 401);
  const body = await readJson(request, 8000);
  const rating = Number(body?.rating);
  const title = cleanText(body?.title, 120);
  const text = cleanText(body?.body, 2000);
  if (!isUuid(body?.productId) || !Number.isInteger(rating) || rating < 1 || rating > 5) return jsonError("Choose a rating from 1 to 5.", 400);
  if (text.length < 10) return jsonError("Please write at least a few words about the piece.", 400);
  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return jsonError("Reviews are temporarily unavailable.", 503);
  }
  if (!(await rateLimit(admin, request, "review", 5, 3600))) return jsonError("Too many attempts. Please try again later.", 429);

  // Only customers with a paid order containing this product may review it.
  const { data: orders } = await admin
    .from("store_orders")
    .select("id,customer_name,order_items!inner(product_id)")
    .eq("user_id", user.id)
    .in("payment_status", ["paid", "partially_refunded"])
    .eq("order_items.product_id", body?.productId as string)
    .limit(1);
  const order = orders?.[0];
  if (!order) return jsonError("Reviews can be written for pieces you have purchased with this account.", 403);
  const firstName = String(order.customer_name ?? "Customer").split(/\s+/)[0].slice(0, 30);
  const { error } = await admin.from("reviews").upsert(
    { product_id: body?.productId, user_id: user.id, order_id: order.id, author_name: firstName, rating, title: title || null, body: text, status: "pending" },
    { onConflict: "product_id,user_id" },
  );
  if (error) return jsonError("We couldn't save your review. Please try again.", 500);
  return NextResponse.json({ success: true, message: "Thank you! Your review will appear once it has been approved." });
}
