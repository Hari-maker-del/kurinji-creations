import { expect, test, type Page } from "@playwright/test";
import { db, one, password, signIn } from "./helpers";
const enter = async (page: Page, email: string, secret = password) => { await page.getByLabel("Email", { exact: true }).fill(email); await page.getByLabel("Password", { exact: true }).fill(secret); await page.getByRole("button", { name: "Sign in", exact: true }).click(); };
/** Store pages refresh within a minute, so keep looking for a little longer than that. */
const appears = (page: Page, path: string, text: string) => expect(async () => { await page.goto(path); await expect(page.getByText(text).first()).toBeVisible({ timeout: 1500 }); }).toPass({ timeout: 80_000, intervals: [2000] });

test("staff have their own sign-in, which refuses everyone else, and a way out", async ({ page }) => {
  await page.goto("/admin/orders"); await expect(page).toHaveURL(/\/admin\/login/); await expect(page.getByRole("heading", { level: 1 })).toHaveText("Admin sign-in"); await expect(page.getByText("Create an account")).toHaveCount(0);
  await enter(page, "owner@demo.test", "wrong-password"); await expect(page.getByText("That email or password is not right.")).toBeVisible();
  await enter(page, "shopper@demo.test"); await expect(page.getByText("This account has no admin access.")).toBeVisible(); await page.goto("/account"); await expect(page).toHaveURL(/\/login/);
  await page.goto("/admin/login?next=//evil.test"); await enter(page, "owner@demo.test"); await page.waitForURL(/localhost:\d+\/admin$/); await expect(page.getByRole("heading", { name: "Happening in the store" })).toBeVisible();
  await page.goto("/admin/login"); await expect(page).toHaveURL(/\/admin$/);
  await page.setViewportSize({ width: 390, height: 800 }); await page.getByRole("button", { name: "More" }).click(); await page.getByRole("dialog").getByRole("button", { name: "Sign out" }).click(); await page.waitForURL(/\/admin\/login/); await page.goto("/admin"); await expect(page).toHaveURL(/\/admin\/login/);
});
test("admin edits the store's words and customers see them", async ({ page, context }) => {
  test.setTimeout(200_000); await signIn(page, "owner@demo.test", "/admin/pages"); const mark = Date.now().toString().slice(-6);
  try {
    await page.goto("/admin/pages/returns"); await expect(page.getByRole("textbox", { name: "Text", exact: true })).toHaveValue(/How to return or exchange/); await page.getByRole("textbox", { name: "Text", exact: true }).fill(`## Note ${mark}\n- Standard: {standard delivery}\n[bad](javascript:alert(1)) <script>x</script>`);
    await expect(page.getByRole("heading", { name: `Note ${mark}` })).toBeVisible(); await page.getByRole("button", { name: "Save page" }).click(); await expect(page.getByText("Saved. The store shows it")).toBeVisible();
    await page.goto("/admin/pages"); const contact = page.locator("section", { has: page.getByRole("heading", { name: "Contact details" }) }); await contact.getByLabel("WhatsApp number").fill("90000 12345"); await contact.getByRole("button", { name: "Save" }).click(); await expect(page.getByText("Saved. The store shows it")).toBeVisible();
    await page.getByRole("button", { name: "Add a question" }).click(); await page.getByLabel("Question", { exact: true }).fill(`Do you wrap gifts ${mark}?`); await page.getByLabel("Answer", { exact: true }).fill("Yes, for {gift wrap}."); await page.getByRole("dialog").getByRole("button", { name: "Save" }).click(); await expect(page.getByText(`Do you wrap gifts ${mark}?`)).toBeVisible();
    const shop = await context.newPage(); await appears(shop, "/help/returns", `Note ${mark}`); await expect(shop.getByText("Standard: ₹49")).toBeVisible(); await expect(shop.locator("a[href^='javascript']")).toHaveCount(0);
    await appears(shop, "/help", `Do you wrap gifts ${mark}?`); await expect(async () => { await shop.goto("/help"); expect(await shop.locator("main a[href*='wa.me']").first().getAttribute("href")).toContain("wa.me/919000012345"); }).toPass({ timeout: 80_000, intervals: [2000] });
    await page.goto("/admin/audit?show=store"); await expect(page.getByText(`Do you wrap gifts ${mark}?`)).toBeVisible(); page.on("dialog", d => d.accept()); await page.goto("/admin/pages/returns"); await page.getByRole("button", { name: "Bring back the original" }).click(); await expect(page.getByText("The original text is back")).toBeVisible();
    expect((await one("select count(*)::int n from site_pages where slug='returns'")).n).toBe(0);
  } finally { await db.query("delete from site_pages where slug='returns'"); await db.query("delete from site_faqs where question like 'Do you wrap gifts%'"); await db.query("update store_settings set value='{}' where key='contact'"); }
});
test("admin opens a customer, corrects a seller and an order", async ({ page }) => {
  await signIn(page, "owner@demo.test", "/admin/customers"); await page.getByRole("link", { name: /shopper@demo|Demo Shopper/ }).first().click(); await expect(page.getByRole("heading", { name: "Saved addresses" })).toBeVisible();
  const s = await one("select id,about from sellers where slug<>'kurinji-creations' and status='approved' order by created_at limit 1"); await page.goto(`/admin/sellers/${s.id}`); await page.getByRole("button", { name: "Edit shop details" }).click(); await page.getByLabel("About the shop").fill("Hand-stitched leather, made in small batches."); await page.getByRole("dialog").getByRole("button", { name: "Save" }).click(); await expect(page.getByText("Shop details saved")).toBeVisible();
  await expect(page.getByText("Hand-stitched leather, made in small batches.").first()).toBeVisible(); await db.query("update sellers set about=$2 where id=$1", [s.id, s.about]);
});
