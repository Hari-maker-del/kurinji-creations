import { createHmac } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { RAZORPAY_WEBHOOK_SECRET } from "../stack/env.mjs";
import { ADDRESS, fakeRazorpay, resetRateLimits, sql } from "./helpers";

/*
 * Checkout against a MOCK Razorpay API (e2e/stack/gateway.mjs). This proves the
 * server-side order creation, signature verification, stock and idempotency
 * logic — it is not a substitute for a Razorpay test-mode run.
 */

test.beforeEach(() => {
  resetRateLimits();
  sql("update public.products set stock_quantity = 8 where slug = 'lavender-bloom-drops'");
});

async function fillCheckout(page: Page) {
  await page.goto("/products/lavender-bloom-drops");
  await page.getByRole("button", { name: "Add to bag" }).click();
  await page.goto("/cart");
  await expect(page.getByText("Lavender Bloom Drops").first()).toBeVisible();
  await page.goto("/checkout");

  await page.getByLabel("Email address").fill(ADDRESS.email);
  await page.getByRole("button", { name: "Continue to address" }).click();

  // Validation: an invalid PIN and phone are rejected before review.
  await page.getByLabel("Full name").fill(ADDRESS.fullName);
  await page.getByLabel("Mobile number").fill("12345");
  await page.getByLabel("House / flat, building, street").fill(ADDRESS.line1);
  await page.getByLabel("PIN code").fill("000001");
  await page.getByLabel("City / town").fill(ADDRESS.city);
  await page.getByLabel("State").selectOption(ADDRESS.state);
  await page.getByRole("button", { name: "Review order" }).click();
  await expect(page.locator("[aria-invalid=true]").first()).toBeVisible();

  await page.getByLabel("Mobile number").fill(ADDRESS.phone);
  await page.getByLabel("PIN code").fill(ADDRESS.pin);
  await page.getByRole("button", { name: "Review order" }).click();

  // Coupon WELCOME10 needs ₹500 minimum; the ₹899 earrings qualify.
  await page.getByLabel("Coupon code").fill("welcome10");
  await page.getByRole("button", { name: "Apply" }).click();
  await page.getByRole("checkbox", { name: /I agree to the/ }).check();
}

test("successful payment confirms the order and decrements stock", async ({ page }) => {
  await fakeRazorpay(page, "pay");
  await fillCheckout(page);
  // ₹899 − 10% (₹89.90) + ₹99 shipping = ₹908.10
  const payButton = page.getByRole("button", { name: /Pay ₹908\.10 securely/ });
  await expect(payButton).toBeEnabled();
  await payButton.click();

  await expect(page).toHaveURL(/\/order-success\?order=\d+&id=/);
  await expect(page.getByRole("heading", { name: "Thank you for your order" })).toBeVisible();

  const [orderId, payment, total] = sql(
    "select id, payment_status, payable_paise from public.store_orders order by created_at desc limit 1",
  ).split("|");
  expect(payment).toBe("paid");
  expect(Number(total)).toBe(90810);
  expect(sql("select stock_quantity from public.products where slug = 'lavender-bloom-drops'")).toBe("7");

  // Bag is emptied after confirmation.
  await page.goto("/cart");
  await expect(page.getByText(/bag is empty/i)).toBeVisible();

  // A replayed webhook for the same payment does not double-process.
  const [razorpayOrderId, paymentId] = sql(
    `select o.razorpay_order_id, p.razorpay_payment_id from public.store_orders o join public.payments p on p.order_id = o.id where o.id = '${orderId}' limit 1`,
  ).split("|");
  const body = JSON.stringify({
    event: "payment.captured",
    payload: { payment: { entity: { id: paymentId, order_id: razorpayOrderId, amount: 90810, status: "captured" } } },
  });
  const signature = createHmac("sha256", RAZORPAY_WEBHOOK_SECRET).update(body).digest("hex");
  for (const eventId of ["evt_e2e_1", "evt_e2e_1", "evt_e2e_2"]) {
    const res = await page.request.post("/api/payments/webhook", {
      data: body,
      headers: { "content-type": "application/json", "x-razorpay-signature": signature, "x-razorpay-event-id": `${eventId}_${orderId.slice(0, 8)}` },
    });
    expect(res.status()).toBe(200);
  }
  expect(sql("select stock_quantity from public.products where slug = 'lavender-bloom-drops'")).toBe("7");
  expect(sql(`select count(*) from public.payments where order_id = '${orderId}' and status = 'captured'`)).toBe("1");

  // A forged webhook is rejected.
  const forged = await page.request.post("/api/payments/webhook", {
    data: body,
    headers: { "content-type": "application/json", "x-razorpay-signature": "0".repeat(64) },
  });
  expect(forged.status()).toBe(400);

  // Customer order tracking finds the order by number + email.
  const orderNumber = sql(`select order_number from public.store_orders where id = '${orderId}'`);
  await page.goto("/track-order");
  await page.getByLabel(/order number/i).fill(orderNumber);
  await page.getByLabel(/email|mobile/i).first().fill(ADDRESS.email);
  await page.getByRole("button", { name: /track/i }).click();
  await expect(page.getByText(new RegExp(`#?${orderNumber}`)).first()).toBeVisible();
});

test("cancelling the payment window keeps stock and releases the coupon", async ({ page }) => {
  await fakeRazorpay(page, "dismiss");
  await fillCheckout(page);
  const released = page.waitForResponse((r) => r.url().endsWith("/api/payments/release"));
  await page.getByRole("button", { name: /Pay .* securely/ }).click();
  await expect(page.getByText(/Payment was cancelled/)).toBeVisible();
  expect(await (await released).json()).toEqual({ success: true });
  // Stock is only decremented when a payment is verified, so nothing was taken.
  expect(sql("select stock_quantity from public.products where slug = 'lavender-bloom-drops'")).toBe("8");
  expect(sql("select payment_status from public.store_orders order by created_at desc limit 1")).toBe("pending");
  // The bag is kept so the customer can retry.
  await page.goto("/cart");
  await expect(page.getByText("Lavender Bloom Drops").first()).toBeVisible();
});

test("a tampered payment signature is not accepted", async ({ page }) => {
  const res = await page.request.post("/api/payments/verify", {
    data: {
      orderId: "00000000-0000-4000-8000-000000000000",
      razorpayOrderId: "order_fake",
      razorpayPaymentId: "pay_fake",
      razorpaySignature: "f".repeat(64),
    },
  });
  expect(res.status()).toBeGreaterThanOrEqual(400);
});
