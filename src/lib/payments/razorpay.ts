import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { PaymentProvider, PaymentRecord } from "./types";

/** Tests point this at a stand-in gateway on the same machine. Any other host is ignored. */
function base() {
  const override = process.env.RAZORPAY_API_BASE;
  if (override && process.env.VERCEL_ENV !== "production" && ["127.0.0.1", "localhost"].includes(new URL(override).hostname)) return override;
  return "https://api.razorpay.com/v1";
}

async function call(path: string, body?: object, headers: Record<string, string> = {}) {
  const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64");
  const res = await fetch(base() + path, { method: body ? "POST" : "GET", headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json", ...headers }, body: body && JSON.stringify(body), cache: "no-store", signal: AbortSignal.timeout(15_000) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.description || `Razorpay answered ${res.status}`);
  return data;
}

export function hmacMatches(secret: string, message: string, signature: string) {
  if (!secret || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  return timingSafeEqual(createHmac("sha256", secret).update(message).digest(), Buffer.from(signature, "hex"));
}

const record = (p: { id: string; order_id: string; amount: number; currency: string; status: PaymentRecord["status"] }): PaymentRecord => ({ id: p.id, orderRef: p.order_id, amount: p.amount, currency: p.currency, status: p.status });

export const razorpay: PaymentProvider = {
  name: "razorpay",
  configured: () => Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
  async createOrder({ amount, receipt, orderId }) {
    return { ref: (await call("/orders", { amount, currency: "INR", receipt, notes: { order_id: orderId } })).id };
  },
  verifySignature: ({ orderRef, paymentId, signature }) => hmacMatches(process.env.RAZORPAY_KEY_SECRET ?? "", `${orderRef}|${paymentId}`, signature),
  async getPayment(id) {
    const p = await call(`/payments/${encodeURIComponent(id)}`);
    if (p.status === "authorized") return record(await call(`/payments/${encodeURIComponent(id)}/capture`, { amount: p.amount, currency: p.currency }));
    return record(p);
  },
  async refund({ paymentId, amount, refundId }) {
    // The key makes a repeated request return the first refund instead of paying twice.
    const r = await call(`/payments/${encodeURIComponent(paymentId)}/refund`, { amount, speed: "normal", notes: { refund_id: refundId }, receipt: refundId }, { "X-Refund-Idempotency": refundId });
    return { ref: r.id, status: r.status };
  },
};
