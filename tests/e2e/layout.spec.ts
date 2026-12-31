import { expect, test, type Page } from "@playwright/test";
import { addToBag, one, signIn } from "./helpers";

const widths = [320, 360, 375, 390, 414, 430, 768, 1024, 1280, 1440];
/** Nothing may scroll sideways, and every control must be big enough to tap. */
async function check(page: Page, paths: string[]) {
  for (const path of paths) {
    const response = await page.goto(path);
    expect(response!.status(), path).toBe(path === "/no-such-page" ? 404 : 200);
    await expect(page.getByText("This page did not load"), path).toHaveCount(0);
    await expect(page.locator("h1").first(), path).toBeVisible();
    for (const width of widths) {
      await page.setViewportSize({ width, height: 800 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${path} at ${width}`).toBeLessThanOrEqual(0);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    const small = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("button,a.btn,a.icon-btn,a.chip,select,input:not([type=checkbox]):not([type=radio]):not([type=file]):not([hidden])")].filter(e => e.checkVisibility() && !e.closest(".sr-only") && !e.classList.contains("sr-only")).map(e => ({ t: (e.getAttribute("aria-label") || e.textContent || "").trim().slice(0, 40), h: Math.round(e.getBoundingClientRect().height) })).filter(x => x.h > 1 && x.h < 40));
    expect(small, `small tap targets on ${path}`).toEqual([]);
  }
}
test.describe.configure({ mode: "parallel" });
test("home and lists", ({ page }) => check(page, ["/", "/shop", "/category/jewellery", "/categories"]));
test("product, bag and checkout", async ({ page }) => { await addToBag(page, "blue-bloom-stud-earrings"); await check(page, ["/products/solitaire-ring", "/cart", "/checkout", "/compare", "/wishlist"]); });
test("information pages", ({ page }) => check(page, ["/login", "/admin/login", "/track", "/help", "/help/returns", "/about", "/no-such-page"]));
test("account", async ({ page }) => { await signIn(page, "shopper@demo.test"); await check(page, ["/account", "/account/orders", "/account/addresses", "/account/rewards", "/account/notifications", "/account/reviews", "/account/support", "/account/security"]); });
test("admin: daily work", async ({ page }) => { test.slow(); await signIn(page, "owner@demo.test", "/admin"); await check(page, ["/admin", ...["orders", "orders?show=ship", "returns", "refunds", "support", "products", "products/new", "products/import", "categories", "inventory", "reviews", "reviews?show=questions"].map(p => `/admin/${p}`)]); });
test("admin: store and reports", async ({ page }) => { test.slow(); const shopper = (await one("select id from auth.users where email='shopper@demo.test'")).id; await signIn(page, "owner@demo.test", "/admin"); await check(page, ["customers", "customers/emails", `customers/${shopper}`, "account", "pages", "pages/new", "pages/about", "staff", "home", "promotions", "delivery", "settings", "analytics", "finance", "audit"].map(p => `/admin/${p}`)); });
test("phones first: light lettering, price on the first screen, one-row header", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/products/solitaire-ring");
  await page.waitForLoadState("networkidle");
  const bytes = await page.evaluate(async () => { await document.fonts.ready; return (performance.getEntriesByType("resource") as PerformanceResourceTiming[]).filter(r => r.name.includes(".woff2")).reduce((n, r) => n + r.encodedBodySize, 0); });
  expect(bytes, "font download").toBeGreaterThan(20_000);
  expect(bytes, "font download").toBeLessThan(100_000);
  expect((await page.locator("header").first().boundingBox())!.height).toBeLessThan(64);
  const price = (await page.getByText("₹799", { exact: true }).first().boundingBox())!, bar = (await page.getByRole("button", { name: "Buy now" }).last().boundingBox())!;
  expect(price.y + price.height, "price sits above the buy bar").toBeLessThan(bar.y);
});
