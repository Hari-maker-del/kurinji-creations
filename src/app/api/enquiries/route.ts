import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSameOrigin, jsonError, rateLimit, readJson } from "@/lib/server/http";
import { cleanText, isUuid, isValidEmail, normalizeIndianMobile } from "@/lib/validation";

export const runtime = "nodejs";

/**
 * Product / customisation enquiry. Replaces the previous direct browser insert
 * into store_orders. Prices are taken from the database; enquiries are stored
 * as unpaid orders with source = 'enquiry' and never reserve stock.
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError("Invalid request origin.", 403);
  const body = await readJson(request);
  if (!body) return jsonError("Invalid request.", 400);
  const name = cleanText(body.name, 100);
  const phone = normalizeIndianMobile(body.phone);
  const email = cleanText(body.email, 254);
  const message = cleanText(body.message, 1500);
  const quantity = Number(body.quantity ?? 1);
  if (name.length < 2) return jsonError("Please enter your name.", 400);
  if (!phone) return jsonError("Please enter a valid 10-digit mobile number.", 400);
  if (email && !isValidEmail(email)) return jsonError("Please enter a valid email address.", 400);
  if (!isUuid(body.productId) || !Number.isInteger(quantity) || quantity < 1 || quantity > 10) return jsonError("Invalid product.", 400);
  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return jsonError("Enquiries are temporarily unavailable. Please message us on WhatsApp.", 503);
  }
  if (!(await rateLimit(admin, request, "enquiry", 5, 3600))) return jsonError("Too many enquiries. Please try again later.", 429);
  const { data: product } = await admin.from("products").select("id,name,price_paise,is_active").eq("id", body.productId).maybeSingle();
  if (!product?.is_active) return jsonError("This piece is no longer available.", 404);
  const { data, error } = await admin
    .from("store_orders")
    .insert({
      customer_name: name,
      phone: "+91" + phone,
      email: email || null,
      customer_note: message || null,
      items: [{ product_id: product.id, name: product.name, quantity, unit_price_paise: product.price_paise }],
      subtotal_paise: product.price_paise * quantity,
      status: "new",
      payment_status: "pending",
      source: "enquiry",
    })
    .select("order_number")
    .single();
  if (error || !data) return jsonError("We couldn't send your enquiry. Please message us on WhatsApp.", 500);
  return NextResponse.json({ success: true, reference: data.order_number });
}
