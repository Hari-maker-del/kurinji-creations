import type { SupabaseClient } from "@supabase/supabase-js";
import { brand } from "@/lib/brand";
import { money, statusLabel } from "@/lib/format";

type NotificationEvent = "order_received" | "payment_confirmed" | "order_confirmed" | "order_processing" | "order_shipped" | "order_delivered" | "order_cancelled";

const copy: Record<NotificationEvent, { subject: (n: number) => string; heading: string; message: string }> = {
  order_received: { subject: n => `We received your Kurinji Creations order #${n}`, heading: "Order received", message: "Your order has been received. Complete the payment to confirm it. We’ll keep you updated as it moves forward." },
  payment_confirmed: { subject: n => `Payment confirmed for order #${n}`, heading: "Payment confirmed", message: "Your payment was received successfully and your order is confirmed. Thank you for shopping with Kurinji Creations." },
  order_confirmed: { subject: n => `Your order #${n} is confirmed`, heading: "Order confirmed", message: "Your order has been confirmed. We’ll let you know when preparation begins." },
  order_processing: { subject: n => `Your order #${n} is being prepared`, heading: "We’re preparing your order", message: "Your Kurinji Creations order is now being prepared with care." },
  order_shipped: { subject: n => `Your order #${n} has been shipped`, heading: "Your order is on its way", message: "Your order has been marked as shipped. Please contact us if you need delivery assistance." },
  order_delivered: { subject: n => `Your order #${n} has been delivered`, heading: "Order delivered", message: "Your order has been marked as delivered. We hope you love your jewellery. Thank you for choosing Kurinji Creations." },
  order_cancelled: { subject: n => `Update about your order #${n}`, heading: "Order cancelled", message: "Your order status has been changed to cancelled. Please contact us if you need help." }
};

function escapeHtml(value: unknown) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
}

export async function sendOrderNotification(admin: SupabaseClient, orderId: string, eventType: NotificationEvent, retryEventId?: string) {
  const { data: order, error: orderError } = await admin.from("store_orders")
    .select("id,order_number,customer_name,email,phone,items,subtotal_paise,discount_paise,loyalty_discount_paise,total_paise,status,payment_status,payment_method,access_token,user_id")
    .eq("id", orderId).maybeSingle();
  if (orderError || !order) throw new Error("Could not load order for customer notification.");

  const recipient = typeof order.email === "string" ? order.email.trim() : "";
  let eventId = retryEventId;
  if (retryEventId) {
    const { data: existing, error: existingError } = await admin.from("store_notification_events")
      .select("id,order_id,event_type,delivery_status").eq("id", retryEventId).maybeSingle();
    if (existingError || !existing || existing.order_id !== order.id || existing.event_type !== eventType || existing.delivery_status === "sent") {
      throw new Error("This notification cannot be retried.");
    }
    // Claim the retry with a conditional status update so concurrent requests
    // cannot both send the same event.
    const { data: claimed, error: resetError } = await admin.from("store_notification_events").update({
      delivery_status: "pending", recipient_email: recipient || null, error_message: null
    }).eq("id", retryEventId).eq("delivery_status", existing.delivery_status).select("id").maybeSingle();
    if (resetError || !claimed) throw new Error("This notification is already being retried or is no longer eligible.");
    eventId = claimed.id;
  } else {
    const { data: event, error: insertError } = await admin.from("store_notification_events")
      .insert({ order_id: order.id, event_type: eventType, recipient_email: recipient || null, delivery_status: "pending" })
      .select("id").single();
    // A unique order/event key makes webhook retries and browser verification idempotent.
    if (insertError?.code === "23505") return { sent: false, duplicate: true };
    if (insertError || !event) throw new Error("Could not record customer notification.");
    eventId = event.id;
  }
  if (!eventId) throw new Error("Could not identify notification event.");

  if (!recipient) {
    await admin.from("store_notification_events").update({ delivery_status: "skipped", error_message: "Customer email address was not provided." }).eq("id", eventId);
    return { sent: false, skipped: true };
  }

  if (order.user_id && ["order_processing", "order_shipped", "order_delivered"].includes(eventType)) {
    const { data: prefs } = await admin.from("notification_preferences").select("email_orders").eq("user_id", order.user_id).maybeSingle();
    if (prefs?.email_orders === false) {
      await admin.from("store_notification_events").update({ delivery_status: "skipped", error_message: "The customer turned off delivery emails." }).eq("id", eventId);
      return { sent: false, skipped: true };
    }
  }

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) {
    await admin.from("store_notification_events").update({ delivery_status: "skipped", error_message: "Email provider is not configured. Set RESEND_API_KEY and RESEND_FROM_EMAIL." }).eq("id", eventId);
    return { sent: false, skipped: true };
  }

  const content = copy[eventType];
  const items = Array.isArray(order.items) ? order.items : [];
  const itemRows = items.map((item: { name: string; variant?: string; quantity: number; unit_price_paise: number }) => `<tr><td style="padding:10px 0;border-bottom:1px solid #dde2ec">${escapeHtml(item.name)}${item.quantity > 1 ? ` × ${escapeHtml(item.quantity)}` : ""}</td><td align="right" style="padding:10px 0;border-bottom:1px solid #dde2ec">${money(item.unit_price_paise * item.quantity)}</td></tr>`).join("");
  const total = order.total_paise ?? order.subtotal_paise - (order.discount_paise ?? 0) - (order.loyalty_discount_paise ?? 0);
  const link = `${brand.siteUrl}/order/${order.id}?token=${order.access_token}`;
  const html = `<div style="background:#f3f5fa;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#10183a"><div style="max-width:560px;margin:auto;background:#ffffff;border-radius:12px;padding:28px"><p style="margin:0 0 20px;font-family:Georgia,serif;font-size:22px"><img src="${brand.siteUrl}/icons/icon-192.png" width="40" height="40" alt="" style="vertical-align:middle;margin-right:10px;border-radius:8px">${brand.name}</p><h1 style="font-size:24px;line-height:1.2;margin:0 0 12px">${content.heading}</h1><p>Hello ${escapeHtml(order.customer_name)},</p><p>${content.message}</p><p style="background:#ebe9f9;border-radius:8px;padding:12px 14px"><b>Order #${escapeHtml(order.order_number)}</b><br>${escapeHtml(statusLabel(order.status))}, ${escapeHtml(statusLabel(order.payment_status)).toLowerCase()}</p><table style="width:100%;border-collapse:collapse;font-size:16px">${itemRows}<tr><td style="padding-top:14px"><b>Total</b></td><td align="right" style="padding-top:14px"><b>${money(total)}</b></td></tr></table><p style="margin:24px 0"><a href="${link}" style="display:inline-block;background:#1f3fa8;color:#ffffff;text-decoration:none;font-weight:bold;padding:14px 22px;border-radius:10px">View your order</a></p><p style="color:#525c78;font-size:14px">Anyone with this link can see the order, so please do not forward it. Need help? Reply on WhatsApp: +${brand.whatsapp}.</p></div></div>`;

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [recipient], subject: content.subject(order.order_number), html }),
      cache: "no-store"
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(String(result.message || result.name || "Email provider rejected the request."));
    await admin.from("store_notification_events").update({ delivery_status: "sent", provider_message_id: result.id ?? null, sent_at: new Date().toISOString(), error_message: null }).eq("id", eventId);
    return { sent: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Email delivery failed.";
    await admin.from("store_notification_events").update({ delivery_status: "failed", error_message: message.slice(0, 500) }).eq("id", eventId);
    return { sent: false, failed: true };
  }
}

export async function retryOrderNotification(admin: SupabaseClient, eventId: string) {
  const { data: event, error } = await admin.from("store_notification_events")
    .select("id,order_id,event_type,delivery_status").eq("id", eventId).maybeSingle();
  if (error || !event) throw new Error("Notification not found.");
  if (event.delivery_status !== "failed" && event.delivery_status !== "skipped") throw new Error("Only failed or skipped notifications can be retried.");
  const allowed: NotificationEvent[] = ["order_received", "payment_confirmed", "order_confirmed", "order_processing", "order_shipped", "order_delivered", "order_cancelled"];
  if (!allowed.includes(event.event_type as NotificationEvent)) throw new Error("Unsupported notification event.");
  return sendOrderNotification(admin, event.order_id, event.event_type as NotificationEvent, event.id);
}
