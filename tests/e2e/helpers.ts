import { expect, type BrowserContext, type Page } from "@playwright/test";
import pg from "pg";

export const password = "demo-password-1";
export const db = new pg.Pool({ host: "/tmp", port: 54322, user: "postgres", database: "kurinji", max: 2 });
export const one = async <T = Record<string, any>>(sql: string, args: unknown[] = []) => (await db.query(sql, args)).rows[0] as T;

/** Stands in for Razorpay's hosted page. It asks the local gateway for a real signed payment, like the live page does. */
export async function fakeRazorpay(context: BrowserContext, result: "captured" | "closed" | "forged" = "captured") {
  await context.unroute("https://checkout.razorpay.com/**").catch(() => {});
  await context.route("https://checkout.razorpay.com/v1/checkout.js", r => r.fulfill({ contentType: "text/javascript", body: `window.Razorpay = function (o) { this.on = () => {}; this.open = async () => {
    if ("${result}" === "closed") return o.modal.ondismiss();
    if ("${result}" === "forged") return o.handler({ razorpay_payment_id: "pay_forged00001", razorpay_order_id: o.order_id, razorpay_signature: "a".repeat(64) });
    o.handler(await window.__pay(o.order_id, o.amount)); } }` }));
}
export const allowPay = (page: Page) => page.exposeFunction("__pay", async (order_id: string, amount: number) => (await fetch(`${process.env.RAZORPAY_API_BASE}/simulate-payment`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ order_id, amount }) })).json());

export async function signIn(page: Page, email: string, next = "/account") {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByRole("button", { name: "Use a password" }).click();
  await page.getByLabel("Mobile number or email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL(u => !u.pathname.startsWith("/login"));
}
export async function addToBag(page: Page, slug: string) {
  await page.goto(`/products/${slug}`);
  await page.getByRole("button", { name: "Add to bag" }).first().click();
  await expect(page.getByText("Added to your bag").first()).toBeVisible();
}
export async function fillAddress(page: Page, phone = "9345000001") {
  await page.getByLabel("Email", { exact: true }).fill("guest@demo.test");
  const fresh = page.getByLabel("Use a new address"); if (await fresh.count()) await fresh.check();
  await page.getByLabel("Full name").fill("Meena Test"); await page.getByLabel("Mobile number").fill(phone);
  await page.getByRole("textbox", { name: "PIN code" }).fill("641001"); await page.getByLabel("City or town").fill("Coimbatore");
  await page.getByLabel("House number and street").fill("12 Race Course Road"); await page.getByLabel("State").selectOption("Tamil Nadu");
}
export const orderId = (page: Page) => /\/(?:order|orders)\/([0-9a-f-]{36})/.exec(page.url())![1];
/** Moves an order through every allowed step; the database refuses to skip any. */
export async function deliver(order: string) {
  for (const s of ["packed", "shipped", "delivered"]) await db.query("update store_order_items set status=$2,delivered_at=case when $2='delivered' then now() end where order_id=$1", [order, s]);
}
/** A fresh account, so tests that change a person's role or shop do not disturb the shared demo people. */
export async function newPerson(kind: string) {
  const email = `${kind}-${Date.now()}@demo.test`; const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/admin/users`, { method: "POST", headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify({ email, password, email_confirm: true }) });
  expect(res.ok).toBe(true); return email;
}
