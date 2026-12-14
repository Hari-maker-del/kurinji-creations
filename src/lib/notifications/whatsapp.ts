import "server-only";

/**
 * WhatsApp order updates via the official WhatsApp Business Platform (Cloud API).
 *
 * Business-initiated messages must use templates pre-approved by Meta. Create
 * one template per event in WhatsApp Manager named `kc_<event>` (for example
 * `kc_payment_confirmed`, `kc_order_shipped`) with three body parameters:
 *   {{1}} customer name, {{2}} order number, {{3}} amount or tracking details.
 * Messages are only sent to customers who opted in at checkout.
 */

const GRAPH_VERSION = "v21.0";

export function whatsappConfigured(): boolean {
  return Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
}

export async function sendWhatsAppTemplate(
  toE164Digits: string,
  event: string,
  parameters: string[],
): Promise<{ ok: boolean; skipped?: boolean; messageId?: string | null; error?: string | null }> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneNumberId) return { ok: false, skipped: true, error: "WhatsApp Business API is not configured." };
  if (!/^\d{11,15}$/.test(toE164Digits)) return { ok: false, skipped: true, error: "Customer phone number is not valid for WhatsApp." };
  try {
    const response = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(phoneNumberId)}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: toE164Digits,
        type: "template",
        template: {
          name: `kc_${event}`,
          language: { code: process.env.WHATSAPP_TEMPLATE_LANGUAGE || "en" },
          components: [{ type: "body", parameters: parameters.map((text) => ({ type: "text", text: text.slice(0, 200) })) }],
        },
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    const result = (await response.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { message?: string } };
    if (!response.ok) return { ok: false, error: result.error?.message ?? `WhatsApp API error ${response.status}` };
    return { ok: true, messageId: result.messages?.[0]?.id ?? null };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "WhatsApp delivery failed." };
  }
}
