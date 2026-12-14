import { execFileSync } from "node:child_process";
import { createHmac } from "node:crypto";
import type { Page } from "@playwright/test";
import { RAZORPAY_TEST_SECRET, GATEWAY_PORT } from "../stack/env.mjs";

export function sql(statement: string): string {
  return execFileSync("psql", ["-X", "-q", "-t", "-A", "-d", "kurinji_e2e", "-c", statement], {
    env: { ...process.env, PGHOST: process.env.PGHOST ?? "/tmp", PGPORT: process.env.PGPORT ?? "54329", PGUSER: process.env.PGUSER ?? "postgres" },
  })
    .toString()
    .trim();
}

/** All requests come from one IP in the test stack; clear limits between tests. */
export function resetRateLimits() {
  sql("delete from public.rate_limits");
}

/**
 * Replaces Razorpay's checkout.js with a stand-in. "pay" completes payment at
 * the mock API and calls the handler with a correctly signed response;
 * "dismiss" closes the window like a customer who cancels.
 */
export async function fakeRazorpay(page: Page, mode: "pay" | "dismiss") {
  await page.exposeFunction("__kcSign", (orderId: string, paymentId: string) =>
    createHmac("sha256", RAZORPAY_TEST_SECRET).update(`${orderId}|${paymentId}`).digest("hex"),
  );
  const script = `
    window.Razorpay = function (options) {
      this.on = function () {};
      this.open = async function () {
        if (${JSON.stringify(mode)} === "dismiss") { setTimeout(() => options.modal.ondismiss(), 50); return; }
        const res = await fetch("http://localhost:${GATEWAY_PORT}/razorpay/__test/pay", {
          method: "POST", headers: { "Content-Type": "application/json", Authorization: "Basic " + btoa("x:${RAZORPAY_TEST_SECRET}") },
          body: JSON.stringify({ orderId: options.order_id }),
        });
        const { paymentId } = await res.json();
        const signature = await window.__kcSign(options.order_id, paymentId);
        options.handler({ razorpay_payment_id: paymentId, razorpay_order_id: options.order_id, razorpay_signature: signature });
      };
    };`;
  await page.route("https://checkout.razorpay.com/v1/checkout.js", (route) => route.fulfill({ contentType: "application/javascript", body: script }));
}

export const ADDRESS = {
  email: "asha.e2e@example.com",
  fullName: "Asha Raman",
  phone: "9876543210",
  line1: "12 Lotus Street",
  city: "Chennai",
  state: "Tamil Nadu",
  pin: "600001",
};
