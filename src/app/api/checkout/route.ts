import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildQuote, normalizeCouponCode, parseCartLines } from "@/lib/server/checkout";
import { getRazorpayConfig, razorpayRequest } from "@/lib/server/razorpay";
import { isSameOrigin, jsonError, rateLimit, readJson } from "@/lib/server/http";
import { getSessionUser } from "@/lib/server/auth";
import { cleanText, formatAddress, isUuid, isValidEmail, validateShippingAddress } from "@/lib/validation";

export const runtime = "nodejs";

type CreatedOrder = { id: string; order_number: number; payable_paise: number; razorpay_order_id: string | null; payment_status: string };

/**
 * Creates a pending order priced entirely on the server and a matching
 * Razorpay order. The order is only marked paid after signature + capture
 * verification (/api/payments/verify) or a signed webhook.
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError("Invalid request origin.", 403);
  const razorpay = getRazorpayConfig();
  if (!razorpay || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return jsonError("Online payment is not available yet. Please contact us on WhatsApp to place your order.", 503);
  }
  const body = await readJson(request);
  if (!body) return jsonError("Invalid request.", 400);

  const admin = createAdminClient();
  if (!(await rateLimit(admin, request, "checkout", 8, 300))) {
    return jsonError("Too many checkout attempts. Please wait a few minutes and try again.", 429);
  }

  // ---- Validate customer details -------------------------------------------------
  const email = cleanText(body.email, 254).toLowerCase();
  const { address, errors } = validateShippingAddress((body.address as Record<string, unknown>) ?? {});
  const fieldErrors: Record<string, string> = { ...errors };
  if (!isValidEmail(email)) fieldErrors.email = "Enter a valid email address for your order confirmation.";
  const lines = parseCartLines(body.items);
  if (!lines) return jsonError("Your bag could not be read. Please refresh and try again.", 400);
  if (!address || Object.keys(fieldErrors).length > 0) {
    return jsonError("Please check the highlighted details.", 400, { fieldErrors });
  }
  const checkoutToken = isUuid(body.checkoutToken) ? body.checkoutToken : null;
  if (!checkoutToken) return jsonError("Invalid checkout session. Please refresh the page.", 400);
  const note = cleanText(body.note, 1000);
  const couponCode = normalizeCouponCode(body.couponCode);
  const referralCode = typeof body.referralCode === "string" ? body.referralCode.trim().toUpperCase().replace(/\s+/g, "").slice(0, 20) : "";
  const requestedPoints = Number(body.redeemPoints ?? 0);
  if (!Number.isInteger(requestedPoints) || requestedPoints < 0 || requestedPoints > 1_000_000) {
    return jsonError("Enter a valid number of loyalty points.", 400);
  }
  const user = await getSessionUser();

  // ---- Duplicate submission (double click / network retry) -----------------------
  const { data: existing } = await admin
    .from("store_orders")
    .select("id,order_number,payable_paise,razorpay_order_id,payment_status")
    .eq("checkout_token", checkoutToken)
    .maybeSingle<CreatedOrder>();
  if (existing) {
    if (existing.payment_status === "paid") return jsonError("This order has already been paid.", 409, { orderNumber: existing.order_number });
    if (existing.razorpay_order_id) {
      return NextResponse.json({
        orderId: existing.id,
        orderNumber: existing.order_number,
        razorpayOrderId: existing.razorpay_order_id,
        amount: existing.payable_paise,
        currency: "INR",
        keyId: razorpay.keyId,
      });
    }
    return jsonError("This checkout is already being processed. Please refresh the page.", 409);
  }

  // ---- Price everything on the server -------------------------------------------
  let quote;
  try {
    quote = await buildQuote(admin, lines, { couponCode, pinCode: address.postalCode });
  } catch {
    return jsonError("We couldn't check your bag right now. Please try again.", 503);
  }
  if (quote.issues.length > 0 || quote.lines.length === 0) {
    return jsonError(quote.issues[0]?.message ?? "Your bag is empty.", 409, { issues: quote.issues });
  }
  if (couponCode && quote.couponError) return jsonError(quote.couponError, 400, { fieldErrors: { couponCode: quote.couponError } });
  if (!quote.serviceable) {
    return jsonError("We don't deliver to this PIN code yet. Please contact us for help.", 400, { fieldErrors: { postalCode: "Not serviceable yet." } });
  }

  let referrerAccountId: string | null = null;
  if (referralCode) {
    const { data: referralRows, error: referralError } = await admin.rpc("validate_store_referral_code", {
      p_code: referralCode,
      p_phone: "91" + address.phone,
    });
    const referral = Array.isArray(referralRows) ? referralRows[0] : null;
    if (referralError || !referral) {
      return jsonError("This referral code is invalid, already used for this phone number, or belongs to you.", 400, {
        fieldErrors: { referralCode: "Referral code not valid for this order." },
      });
    }
    referrerAccountId = referral.referrer_account_id;
  }

  const orderItems = quote.lines.map((line) => ({
    product_id: line.productId,
    variant_id: line.variantId,
    name: line.name,
    variant_name: line.variantName,
    sku: line.sku,
    quantity: line.quantity,
    unit_price_paise: line.unitPricePaise,
  }));

  const { data: order, error: insertError } = await admin
    .from("store_orders")
    .insert({
      customer_name: address.fullName,
      phone: "+91" + address.phone,
      email,
      address: formatAddress(address),
      shipping_address: address,
      customer_note: note || null,
      items: orderItems,
      subtotal_paise: quote.subtotalPaise,
      coupon_code: quote.couponCode,
      discount_paise: quote.discountPaise,
      shipping_paise: quote.shippingPaise,
      referral_code: referralCode || null,
      referrer_account_id: referrerAccountId,
      user_id: user?.id ?? null,
      checkout_token: checkoutToken,
      whatsapp_opt_in: body.whatsappOptIn === true,
      status: "new",
      payment_status: "pending",
      source: "checkout",
    })
    .select("id,order_number")
    .single();
  if (insertError || !order) {
    if (insertError?.code === "23505") return jsonError("This checkout is already being processed. Please refresh the page.", 409);
    return jsonError("We couldn't save your order. Please try again.", 500);
  }

  const abandon = async () => {
    await admin.rpc("release_store_loyalty_redemption", { p_order_id: order.id, p_razorpay_order_id: null });
    await admin.from("store_orders").delete().eq("id", order.id);
  };

  const { error: itemsError } = await admin.from("order_items").insert(
    quote.lines.map((line) => ({
      order_id: order.id,
      product_id: line.productId,
      variant_id: line.variantId,
      product_name: line.name,
      variant_name: line.variantName,
      sku: line.sku,
      unit_price_paise: line.unitPricePaise,
      quantity: line.quantity,
      line_total_paise: line.lineTotalPaise,
    })),
  );
  if (itemsError) {
    await abandon();
    return jsonError("We couldn't save your order. Please try again.", 500);
  }

  if (requestedPoints > 0) {
    const { error: reserveError } = await admin.rpc("reserve_store_loyalty_points", {
      p_order_id: order.id,
      p_phone: "91" + address.phone,
      p_requested_points: requestedPoints,
    });
    if (reserveError) {
      await abandon();
      return jsonError("Your loyalty points could not be applied. Check your balance and try again.", 400, {
        fieldErrors: { redeemPoints: "Not enough points available." },
      });
    }
  }

  // Re-read the stored, database-computed payable amount.
  const { data: stored } = await admin.from("store_orders").select("payable_paise").eq("id", order.id).single();
  const amount = Number(stored?.payable_paise);
  if (!Number.isSafeInteger(amount) || amount < 100) {
    await abandon();
    return jsonError("Order total must be at least ₹1.", 400);
  }

  const created = await razorpayRequest<{ id?: string; amount?: number; currency?: string }>(razorpay, "/v1/orders", {
    method: "POST",
    body: { amount, currency: "INR", receipt: `kc_${order.order_number}`, notes: { store_order_id: order.id, order_number: String(order.order_number) } },
  }).catch(() => null);
  if (!created?.ok || !created.data.id || created.data.amount !== amount || created.data.currency !== "INR") {
    await abandon();
    return jsonError("We couldn't start the payment. Please try again.", 502);
  }

  const { error: linkError } = await admin.from("store_orders").update({ razorpay_order_id: created.data.id }).eq("id", order.id);
  if (linkError) {
    await admin.rpc("release_store_loyalty_redemption", { p_order_id: order.id, p_razorpay_order_id: null });
    return jsonError("Payment could not be linked to your order. Please contact the store.", 500);
  }
  await admin.from("payments").insert({
    order_id: order.id,
    razorpay_order_id: created.data.id,
    amount_paise: amount,
    currency: "INR",
    status: "created",
  });

  if (user && body.saveAddress === true) {
    const { count } = await admin.from("addresses").select("id", { count: "exact", head: true }).eq("user_id", user.id);
    if ((count ?? 0) < 10) {
      await admin.from("addresses").insert({
        user_id: user.id,
        full_name: address.fullName,
        phone: address.phone,
        line1: address.line1,
        line2: address.line2 || null,
        landmark: address.landmark || null,
        city: address.city,
        state: address.state,
        postal_code: address.postalCode,
        is_default: (count ?? 0) === 0,
      });
    }
  }

  return NextResponse.json({
    orderId: order.id,
    orderNumber: order.order_number,
    razorpayOrderId: created.data.id,
    amount,
    currency: "INR",
    keyId: razorpay.keyId,
  });
}
