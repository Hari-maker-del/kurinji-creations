import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatINR, orderStatusLabel, paymentStatusLabel } from "@/lib/format";
import { SITE_URL } from "@/lib/env";
import { sendWhatsAppTemplate, whatsappConfigured } from "./whatsapp";

export const NOTIFICATION_EVENTS = [
  "order_received",
  "payment_confirmed",
  "order_confirmed",
  "order_processing",
  "order_shipped",
  "order_out_for_delivery",
  "order_delivered",
  "order_cancelled",
  "order_returned",
  "refund_processed",
] as const;
export type NotificationEvent = (typeof NOTIFICATION_EVENTS)[number];
export type NotificationChannel = "email" | "whatsapp";
type SendResult = { sent?: boolean; skipped?: boolean; failed?: boolean; duplicate?: boolean };

const copy: Record<NotificationEvent, { subject: (n: number) => string; heading: string; message: string }> = {
  order_received: {
    subject: (n) => `We received your Kurinji Creations order #${n}`,
    heading: "Order received",
    message: "Your order has been received. It will be confirmed once your payment is verified.",
  },
  payment_confirmed: {
    subject: (n) => `Payment confirmed for order #${n}`,
    heading: "Payment confirmed",
    message: "Your payment was received successfully and your order is confirmed. Thank you for shopping with Kurinji Creations.",
  },
  order_confirmed: {
    subject: (n) => `Your order #${n} is confirmed`,
    heading: "Order confirmed",
    message: "Your order has been confirmed. We'll let you know when preparation begins.",
  },
  order_processing: {
    subject: (n) => `Your order #${n} is being prepared`,
    heading: "We're preparing your order",
    message: "Your Kurinji Creations order is now being prepared with care.",
  },
  order_shipped: {
    subject: (n) => `Your order #${n} has been shipped`,
    heading: "Your order is on its way",
    message: "Your order has been handed to our delivery partner.",
  },
  order_out_for_delivery: {
    subject: (n) => `Your order #${n} is out for delivery`,
    heading: "Out for delivery",
    message: "Your order is out for delivery and should reach you soon.",
  },
  order_delivered: {
    subject: (n) => `Your order #${n} has been delivered`,
    heading: "Order delivered",
    message: "Your order has been marked as delivered. We hope you love your jewellery.",
  },
  order_cancelled: {
    subject: (n) => `Your order #${n} has been cancelled`,
    heading: "Order cancelled",
    message: "Your order has been cancelled. If a payment was made, any refund will be processed to the original payment method. Please contact us if you need help.",
  },
  order_returned: {
    subject: (n) => `Return recorded for order #${n}`,
    heading: "Return recorded",
    message: "We have recorded the return of your order. We'll update you about any refund.",
  },
  refund_processed: {
    subject: (n) => `Refund initiated for order #${n}`,
    heading: "Refund initiated",
    message: "A refund has been initiated to your original payment method. Banks usually take a few working days to reflect it.",
  },
};

export function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
}

type OrderForNotification = {
  id: string;
  order_number: number;
  customer_name: string;
  email: string | null;
  phone: string;
  items: { name?: string; variant_name?: string; quantity?: number; unit_price_paise?: number }[] | null;
  subtotal_paise: number;
  discount_paise: number | null;
  loyalty_discount_paise: number | null;
  shipping_paise: number | null;
  payable_paise: number | null;
  refunded_paise: number | null;
  status: string;
  payment_status: string;
  tracking_carrier: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  whatsapp_opt_in: boolean | null;
};

async function loadOrder(admin: SupabaseClient, orderId: string): Promise<OrderForNotification> {
  const { data, error } = await admin
    .from("store_orders")
    .select("id,order_number,customer_name,email,phone,items,subtotal_paise,discount_paise,loyalty_discount_paise,shipping_paise,payable_paise,refunded_paise,status,payment_status,tracking_carrier,tracking_number,tracking_url,whatsapp_opt_in")
    .eq("id", orderId)
    .maybeSingle();
  if (error || !data) throw new Error("Could not load order for customer notification.");
  return data as OrderForNotification;
}

/** Claims the (order, event, channel) slot so retries and duplicate callers never double-send. */
async function claimEvent(
  admin: SupabaseClient,
  order: OrderForNotification,
  eventType: NotificationEvent,
  channel: NotificationChannel,
  recipient: { email?: string | null; phone?: string | null },
  retryEventId?: string,
): Promise<{ id: string } | { duplicate: true }> {
  if (retryEventId) {
    const { data: existing } = await admin
      .from("store_notification_events")
      .select("id,order_id,event_type,channel,delivery_status")
      .eq("id", retryEventId)
      .maybeSingle();
    if (!existing || existing.order_id !== order.id || existing.event_type !== eventType || existing.channel !== channel || existing.delivery_status === "sent") {
      throw new Error("This notification cannot be retried.");
    }
    const { data: claimed } = await admin
      .from("store_notification_events")
      .update({ delivery_status: "pending", recipient_email: recipient.email ?? null, recipient_phone: recipient.phone ?? null, error_message: null })
      .eq("id", retryEventId)
      .eq("delivery_status", existing.delivery_status)
      .select("id")
      .maybeSingle();
    if (!claimed) throw new Error("This notification is already being retried or is no longer eligible.");
    return { id: claimed.id };
  }
  const { data, error } = await admin
    .from("store_notification_events")
    .insert({ order_id: order.id, event_type: eventType, channel, recipient_email: recipient.email ?? null, recipient_phone: recipient.phone ?? null, delivery_status: "pending" })
    .select("id")
    .single();
  if (error?.code === "23505") return { duplicate: true };
  if (error || !data) throw new Error("Could not record customer notification.");
  return { id: data.id };
}

async function finish(admin: SupabaseClient, eventId: string, status: "sent" | "skipped" | "failed", detail: { providerId?: string | null; error?: string | null }) {
  await admin
    .from("store_notification_events")
    .update({
      delivery_status: status,
      provider_message_id: detail.providerId ?? null,
      error_message: detail.error ? detail.error.slice(0, 500) : null,
      sent_at: status === "sent" ? new Date().toISOString() : null,
    })
    .eq("id", eventId);
}

function renderEmail(order: OrderForNotification, eventType: NotificationEvent): string {
  const content = copy[eventType];
  const items = Array.isArray(order.items) ? order.items : [];
  const rows = items
    .map((item) => {
      const name = escapeHtml(item.name) + (item.variant_name ? ` <span style="color:#7d7266">(${escapeHtml(item.variant_name)})</span>` : "");
      const line = formatINR(Number(item.unit_price_paise || 0) * Number(item.quantity || 0));
      return `<tr><td style="padding:10px 0;border-bottom:1px solid #eee6da">${name} × ${escapeHtml(item.quantity)}</td><td align="right" style="padding:10px 0;border-bottom:1px solid #eee6da">${escapeHtml(line)}</td></tr>`;
    })
    .join("");
  const summaryRow = (label: string, value: string, bold = false) =>
    `<tr><td style="padding-top:8px;${bold ? "font-weight:bold" : ""}">${label}</td><td align="right" style="padding-top:8px;${bold ? "font-weight:bold" : ""}">${escapeHtml(value)}</td></tr>`;
  const discount = Number(order.discount_paise || 0) + Number(order.loyalty_discount_paise || 0);
  const tracking =
    order.tracking_number && ["order_shipped", "order_out_for_delivery"].includes(eventType)
      ? `<p style="padding:12px;background:#f7f2ea">Courier: ${escapeHtml(order.tracking_carrier ?? "—")}<br/>Tracking number: <b>${escapeHtml(order.tracking_number)}</b>${
          order.tracking_url && /^https:\/\//.test(order.tracking_url) ? `<br/><a href="${escapeHtml(order.tracking_url)}" style="color:#8a6b4d">Track your parcel</a>` : ""
        }</p>`
      : "";
  return `<div style="margin:0;background:#faf7f2;padding:32px 12px;font-family:Georgia,'Times New Roman',serif;color:#2b2520">
<div style="max-width:560px;margin:auto;background:#fffefa;border:1px solid #e5ded4;padding:32px">
<p style="letter-spacing:4px;font-size:11px;color:#a98a62;font-family:Arial,sans-serif;margin:0 0 18px">KURINJI CREATIONS</p>
<h1 style="font-size:26px;font-weight:normal;margin:0 0 16px">${content.heading}</h1>
<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.7">
<p>Hello ${escapeHtml(order.customer_name)},</p><p>${content.message}</p>${tracking}
<p style="padding:12px;background:#f7f2ea"><b>Order #${escapeHtml(order.order_number)}</b><br/>Status: ${escapeHtml(orderStatusLabel(order.status))} · Payment: ${escapeHtml(paymentStatusLabel(order.payment_status))}</p>
<table style="width:100%;border-collapse:collapse;font-size:14px">${rows}
${summaryRow("Subtotal", formatINR(order.subtotal_paise))}
${discount > 0 ? summaryRow("Discounts", "−" + formatINR(discount)) : ""}
${summaryRow("Shipping", Number(order.shipping_paise || 0) > 0 ? formatINR(Number(order.shipping_paise)) : "Free")}
${summaryRow("Total", formatINR(Number(order.payable_paise ?? order.subtotal_paise)), true)}
${Number(order.refunded_paise || 0) > 0 ? summaryRow("Refunded", formatINR(Number(order.refunded_paise))) : ""}
</table>
<p style="margin-top:24px"><a href="${SITE_URL}/track-order" style="color:#8a6b4d">Track your order</a></p>
<p style="margin-top:28px;color:#7d7266;font-size:13px">With care,<br/>Kurinji Creations</p></div></div></div>`;
}

async function sendEmail(admin: SupabaseClient, order: OrderForNotification, eventType: NotificationEvent, retryEventId?: string): Promise<SendResult> {
  const recipient = typeof order.email === "string" ? order.email.trim() : "";
  const claim = await claimEvent(admin, order, eventType, "email", { email: recipient || null }, retryEventId);
  if ("duplicate" in claim) return { duplicate: true };
  if (!recipient) {
    await finish(admin, claim.id, "skipped", { error: "Customer email address was not provided." });
    return { skipped: true };
  }
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) {
    await finish(admin, claim.id, "skipped", { error: "Email provider is not configured. Set RESEND_API_KEY and RESEND_FROM_EMAIL." });
    return { skipped: true };
  }
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [recipient], subject: copy[eventType].subject(order.order_number), html: renderEmail(order, eventType) }),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    const result = (await response.json().catch(() => ({}))) as { id?: string; message?: string; name?: string };
    if (!response.ok) throw new Error(String(result.message || result.name || "Email provider rejected the request."));
    await finish(admin, claim.id, "sent", { providerId: result.id ?? null });
    return { sent: true };
  } catch (error) {
    await finish(admin, claim.id, "failed", { error: error instanceof Error ? error.message : "Email delivery failed." });
    return { failed: true };
  }
}

async function sendWhatsApp(admin: SupabaseClient, order: OrderForNotification, eventType: NotificationEvent, retryEventId?: string): Promise<SendResult> {
  // Only customers who opted in at checkout receive WhatsApp updates.
  if (!order.whatsapp_opt_in || !whatsappConfigured()) return { skipped: true };
  const digits = order.phone.replace(/\D/g, "");
  const phone = digits.length === 10 ? "91" + digits : digits;
  const claim = await claimEvent(admin, order, eventType, "whatsapp", { phone }, retryEventId);
  if ("duplicate" in claim) return { duplicate: true };
  const extra =
    eventType === "order_shipped" && order.tracking_number
      ? `${order.tracking_carrier ?? "Courier"} ${order.tracking_number}`
      : formatINR(Number(order.payable_paise ?? order.subtotal_paise));
  const result = await sendWhatsAppTemplate(phone, eventType, [order.customer_name, String(order.order_number), extra]);
  await finish(admin, claim.id, result.ok ? "sent" : result.skipped ? "skipped" : "failed", { providerId: result.messageId, error: result.error });
  return result.ok ? { sent: true } : result.skipped ? { skipped: true } : { failed: true };
}

/** Sends an order event on every configured channel. Never throws for delivery problems. */
export async function sendOrderNotification(admin: SupabaseClient, orderId: string, eventType: NotificationEvent) {
  const order = await loadOrder(admin, orderId);
  const [email, whatsapp] = await Promise.all([
    sendEmail(admin, order, eventType).catch((): SendResult => ({ failed: true })),
    sendWhatsApp(admin, order, eventType).catch((): SendResult => ({ failed: true })),
  ]);
  return { ...email, whatsapp };
}

export async function retryOrderNotification(admin: SupabaseClient, eventId: string) {
  const { data: event, error } = await admin
    .from("store_notification_events")
    .select("id,order_id,event_type,channel,delivery_status")
    .eq("id", eventId)
    .maybeSingle();
  if (error || !event) throw new Error("Notification not found.");
  if (event.delivery_status !== "failed" && event.delivery_status !== "skipped") throw new Error("Only failed or skipped notifications can be retried.");
  if (!(NOTIFICATION_EVENTS as readonly string[]).includes(event.event_type)) throw new Error("Unsupported notification event.");
  const order = await loadOrder(admin, event.order_id);
  const type = event.event_type as NotificationEvent;
  return event.channel === "whatsapp" ? sendWhatsApp(admin, order, type, event.id) : sendEmail(admin, order, type, event.id);
}
