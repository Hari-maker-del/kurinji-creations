import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { addToBag, signIn } from "./helpers";
/** Automatic WCAG 2.2 AA checks. They find missing names, contrast and structure problems; they do not replace trying a screen reader. */
async function scan(page: Page, paths: string[]) {
  for (const path of paths) { await page.goto(path); await page.waitForLoadState("load"); const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze(); expect(violations.map(v => `${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(" ")).join(" | ")}`), path).toEqual([]); }
}
test.describe.configure({ mode: "parallel" });
test("store pages", ({ page }) => scan(page, ["/", "/categories", "/category/jewellery", "/category/travel-pouches", "/products/solitaire-ring", "/login", "/admin/login", "/help", "/track", "/about", "/sell", "/compare", "/wishlist", "/no-such-page"]));
test("bag and checkout", async ({ page }) => { await addToBag(page, "blue-bloom-stud-earrings"); await scan(page, ["/cart", "/checkout"]); });
test("account and seller", async ({ page }) => { await signIn(page, "seller@demo.test", "/seller/dashboard"); await scan(page, ["/account", "/account/orders", "/account/rewards", "/seller/dashboard", "/seller/orders?show=all", "/seller/products/new", "/seller/inventory", "/seller/finance", "/seller/products", "/seller/returns", "/seller/analytics", "/seller/settings", "/seller/promotions"]); });
test("admin", async ({ page }) => { await signIn(page, "owner@demo.test", "/admin"); await scan(page, ["/admin", "/admin/orders", "/admin/products", "/admin/home", "/admin/analytics", "/admin/staff", "/admin/audit", "/admin/categories", "/admin/customers", "/admin/sellers", "/admin/settings", "/admin/finance", "/admin/support", "/admin/pages", "/admin/pages/returns", "/admin/account", "/admin/customers/emails"]); });
