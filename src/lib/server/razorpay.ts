import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

export type RazorpayConfig = { keyId: string; keySecret: string; apiBase: string };

/** Returns null when Razorpay credentials are not configured for this environment. */
export function getRazorpayConfig(): RazorpayConfig | null {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) return null;
  // RAZORPAY_API_BASE exists only so automated tests can point at a local mock.
  // It is ignored for live keys, so a misconfiguration can never redirect real payments.
  const override = keyId.startsWith("rzp_live_") ? "" : process.env.RAZORPAY_API_BASE;
  const apiBase = (override || "https://api.razorpay.com").replace(/\/+$/, "");
  return { keyId, keySecret, apiBase };
}

export function isLiveKey(keyId: string): boolean {
  return keyId.startsWith("rzp_live_");
}

function safeEqualHex(expected: Buffer, receivedHex: string): boolean {
  if (!/^[a-f0-9]{64}$/i.test(receivedHex)) return false;
  const received = Buffer.from(receivedHex, "hex");
  return received.length === expected.length && timingSafeEqual(expected, received);
}

/** Checkout handler signature: HMAC_SHA256(order_id + "|" + payment_id, key_secret). */
export function verifyCheckoutSignature(razorpayOrderId: string, paymentId: string, signature: string, keySecret: string): boolean {
  const expected = createHmac("sha256", keySecret).update(`${razorpayOrderId}|${paymentId}`).digest();
  return safeEqualHex(expected, signature);
}

/** Webhook signature: HMAC_SHA256(raw request body, webhook secret). */
export function verifyWebhookSignature(rawBody: string, signature: string, webhookSecret: string): boolean {
  const expected = createHmac("sha256", webhookSecret).update(rawBody).digest();
  return safeEqualHex(expected, signature);
}

export async function razorpayRequest<T = Record<string, unknown>>(
  config: RazorpayConfig,
  path: string,
  init: { method?: "GET" | "POST"; body?: unknown } = {},
): Promise<{ ok: boolean; status: number; data: T }> {
  const headers: Record<string, string> = {
    Authorization: "Basic " + Buffer.from(`${config.keyId}:${config.keySecret}`).toString("base64"),
  };
  if (init.body !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(config.apiBase + path, {
    method: init.method ?? "GET",
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  const data = (await response.json().catch(() => ({}))) as T;
  return { ok: response.ok, status: response.status, data };
}
