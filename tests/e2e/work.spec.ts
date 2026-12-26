import { expect, test, type Page } from "@playwright/test";
import { addToBag, allowPay, db, fakeRazorpay, fillAddress, one, orderId, password, signIn } from "./helpers";

const confirmSheet = async (page: Page, text: string, button: string) => { const d = page.getByRole("dialog"); await d.locator("textarea,input").last().fill(text); await d.getByRole("button", { name: button }).click(); await expect(d).toHaveCount(0); };
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAACgAAAAyCAIAAACh0Q7HAAAAM0lEQVR42u3NMQ0AAAgDsAlDGHKQigwOmvRvputExGKxWCwWi8VisVgsFovFYrFYLP4cL6jNYNc6/ZsBAAAAAElFTkSuQmCC", "base64");
/** A second person, so staff and shopper or seller act at the same time. */
const as = async (page: Page, email: string, next: string) => { const other = await (await page.context().browser()!.newContext({ ...test.info().project.use, storageState: undefined })).newPage(); await signIn(other, email, next); return other; };

test("seller fulfils a paid order, takes a return, and staff send the refund", async ({ page, context }) => {
  test.slow(); await fakeRazorpay(context); await allowPay(page);
  const p = await one("select p.id,p.slug,p.stock_quantity,p.name from products p join sellers s on s.id=p.seller_id where not s.is_house and p.approval_status='approved' and p.stock_quantity>5 and not exists(select 1 from product_variants v where v.product_id=p.id) order by p.name desc limit 1");
  await signIn(page, "shopper@demo.test"); await addToBag(page, p.slug); await page.goto("/checkout"); await fillAddress(page, "9000000002");
  await page.getByRole("button", { name: /^Pay ₹/ }).first().click(); await page.waitForURL(/\/orders?\/[0-9a-f-]{36}/); const id = orderId(page);
  const number = (await one("select order_number from store_orders where id=$1", [id])).order_number;

  const seller = await as(page, "seller@demo.test", "/seller/orders"); const card = (s: Page) => s.locator("main li.rounded-xl", { hasText: `Order #${number}` });
  await expect(card(seller)).toContainText("Paid"); await card(seller).getByRole("button", { name: "Mark as packed" }).click(); await expect(card(seller)).toHaveCount(0);
  await seller.goto("/seller/orders?show=packed"); await card(seller).getByRole("button", { name: "Add tracking and ship" }).click();
  await seller.getByLabel("Tracking number").fill("TN00012345"); await seller.getByRole("button", { name: "Mark as shipped" }).click(); await expect(seller.getByText("The customer has been told.")).toBeVisible();
  await page.goto(`/account/orders/${id}`); await expect(page.getByText("TN00012345")).toBeVisible();
  await seller.goto("/seller/orders?show=shipped"); await card(seller).getByRole("button", { name: "Delivered", exact: true }).click(); await confirmSheet(seller, "Received by the customer", "Delivered");
  expect((await one("select status from store_order_items where order_id=$1", [id])).status).toBe("delivered");

  await page.reload(); await page.getByRole("button", { name: "Return or exchange" }).click(); const d = page.getByRole("dialog"); await d.getByLabel(/Why|Reason/).first().selectOption({ index: 1 }); await d.getByRole("button", { name: /Send|Ask/ }).click(); await expect(d).toHaveCount(0);
  await seller.goto("/seller/returns"); const back = seller.locator("main li", { hasText: `Order #${number}` }); seller.on("dialog", x => x.accept());
  await back.getByRole("button", { name: "Approve" }).click(); await confirmSheet(seller, "Our courier will call tomorrow", "Approve");
  await back.getByRole("button", { name: "Mark as picked up" }).click(); await back.getByRole("button", { name: "Received in good condition" }).click(); await expect(back).toHaveCount(0);
  expect((await one("select stock_quantity from products where id=$1", [p.id])).stock_quantity).toBe(p.stock_quantity);

  // A seller cannot reach the refund route; the finance role can, once.
  const refund = (await one("select id from refunds where order_id=$1", [id])).id;
  expect((await seller.request.post(`/api/admin/refunds/${refund}`, { data: {} })).status()).toBe(403);
  const owner = await as(page, "owner@demo.test", "/admin/refunds"); owner.on("dialog", x => x.accept()); const row = owner.locator("main li", { hasText: `#${number}` });
  await row.getByRole("button", { name: "Send refund" }).click(); await expect(row).toHaveCount(0);
  expect(await one("select payment_status from store_orders where id=$1", [id])).toEqual({ payment_status: "refunded" });
  expect((await owner.request.post(`/api/admin/refunds/${refund}`, { data: {} })).status()).toBe(409);
  await seller.context().close(); await owner.context().close();
});

test("a listing goes from photo to approval to the shop, and stock changes", async ({ page }) => {
  test.slow(); const name = `Test hoops ${Date.now()}`; await signIn(page, "seller@demo.test", "/seller/products/new");
  await page.getByRole("button", { name: "Send for approval" }).click(); // the browser stops an empty form
  await page.getByLabel("Choose photos").setInputFiles({ name: "a.png", mimeType: "image/png", buffer: png }); await expect(page.getByText("Cover", { exact: true })).toBeVisible();
  await page.getByLabel("Product name").fill(name); await page.getByLabel("Category", { exact: true }).selectOption({ index: 2 }); await page.getByLabel("Selling price (₹)").fill("349.50"); await page.getByLabel("MRP (₹)").fill("300");
  await page.getByRole("button", { name: "Add an option" }).click(); await page.getByLabel("Colour", { exact: true }).fill("Gold"); await page.getByLabel("Stock", { exact: true }).fill("7");
  await page.getByRole("button", { name: "Send for approval" }).click(); await expect(page.getByText("The MRP cannot be lower")).toBeVisible();
  await page.getByLabel("MRP (₹)").fill("500"); await page.getByRole("button", { name: "Send for approval" }).click(); await page.waitForURL("**/seller/products");
  const row = await one("select id,slug,approval_status,price_paise,stock_quantity from products where name=$1", [name]); expect(row).toMatchObject({ approval_status: "pending", price_paise: 34950, stock_quantity: 7 });
  expect((await page.goto(`/products/${row.slug}`))!.status()).toBe(404);
  const owner = await as(page, "owner@demo.test", "/admin/products?show=pending"); await owner.locator("main li", { hasText: name }).getByRole("button", { name: "Approve" }).click(); await expect(owner.getByText("Product approved")).toBeVisible();
  expect((await page.goto(`/products/${row.slug}`))!.status()).toBe(200); await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  await page.goto(`/seller/inventory?q=${encodeURIComponent(name)}`); await page.getByRole("button", { name: /^Change stock of/ }).click(); await page.getByText("Remove", { exact: true }).click(); await page.getByLabel("How many?").fill("3"); await page.getByRole("button", { name: "Remove stock" }).click(); await expect(page.getByRole("dialog")).toHaveCount(0);
  expect((await one("select stock_quantity from products where id=$1", [row.id])).stock_quantity).toBe(4);
  // The editor moves stock by the difference and keeps the rest.
  await page.goto(`/seller/products/${row.id}`); await page.getByLabel("Stock", { exact: true }).fill("9"); await page.getByRole("button", { name: "Save changes" }).click(); await page.waitForURL("**/seller/products");
  expect((await one("select stock_quantity from products where id=$1", [row.id])).stock_quantity).toBe(9); await owner.context().close();
  await db.query("delete from products where id=$1", [row.id]);
});

test("CSV upload reports bad lines and saves the good ones as drafts", async ({ page }) => {
  await signIn(page, "seller@demo.test", "/seller/products/import"); const tag = Date.now(); const cat = (await one("select name from product_categories where slug='earrings' or slug='wallets' limit 1")).name;
  await page.getByLabel("Choose your CSV file").setInputFiles({ name: "p.csv", mimeType: "text/csv", buffer: Buffer.from(`name,category,price,stock,sku\n"CSV wallet ${tag}, brown",${cat},"1,299",5,S${tag}\nBad one,Nowhere,abc,2,\n`) });
  await expect(page.getByText("1 ready, 1 with problems")).toBeVisible(); await expect(page.getByText(/Line 3:.*Price is not a number/)).toBeVisible();
  await page.getByRole("button", { name: "Save 1 draft" }).click(); await expect(page.getByText("1 product saved as drafts.")).toBeVisible();
  expect(await one("select approval_status,price_paise from products where sku=$1", [`S${tag}`])).toEqual({ approval_status: "draft", price_paise: 129900 }); await db.query("delete from products where sku=$1", [`S${tag}`]);
});

test("a new seller applies, is approved and opens the portal", async ({ page }) => {
  test.slow(); const email = `new-seller-${Date.now()}@demo.test`;
  const made = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/admin/users`, { method: "POST", headers: { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY!, Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ email, password, email_confirm: true }) }); expect(made.ok).toBe(true);
  await signIn(page, email, "/seller"); await page.getByRole("button", { name: "Send for approval" }).click(); await expect(page.getByText("Enter your business or shop name.")).toBeVisible();
  const shop = `Loom ${Date.now()}`; for (const [l, v] of [["Business or shop name", shop], ["Contact person", "Asha"], ["Mobile number", "9876543210"], ["Email", email], ["PAN", "abcde1234f"], ["Name on the account", "Asha"], ["Account number", "123456789012"], ["IFSC", "SBIN0001234"], ["Full address", "5 Weaver Street, Erode"], ["PIN code", "638001"]] as const) await page.getByLabel(l, { exact: true }).fill(v);
  await page.getByLabel("PAN card").setInputFiles({ name: "pan.png", mimeType: "image/png", buffer: png }); await page.getByLabel(/My products are genuine/).check(); await page.getByRole("button", { name: "Send for approval" }).click(); await expect(page.getByRole("heading", { name: "We are checking your details" })).toBeVisible();
  await page.goto("/seller/products"); await expect(page).toHaveURL(/\/seller$/);
  const id = (await one("select id from sellers where business_name=$1", [shop])).id; expect((await one("select count(*)::int n from seller_documents where seller_id=$1", [id])).n).toBe(1);
  const owner = await as(page, "owner@demo.test", `/admin/sellers/${id}`); owner.on("dialog", x => x.accept()); await owner.getByRole("button", { name: "Approve" }).click(); await expect(owner.getByText("Seller approved")).toBeVisible();
  await page.goto("/seller"); await expect(page).toHaveURL(/dashboard/); await expect(page.getByText("List your first product")).toBeVisible();
  await owner.getByRole("button", { name: "Change commission" }).click(); await confirmSheet(owner, "7.5", "Change commission"); expect((await one("select commission_bps from sellers where id=$1", [id])).commission_bps).toBe(750); await owner.context().close();
});

test("staff roles open only their own pages, and admin edits reach the store", async ({ page }) => {
  test.slow(); await signIn(page, "owner@demo.test", "/admin/staff"); await page.getByLabel("Email of their store account").fill("shopper@demo.test"); await page.getByLabel("Role").selectOption("support"); await page.getByRole("button", { name: "Give role" }).click(); await expect(page.getByText("Role saved")).toBeVisible();
  try {
    const support = await as(page, "shopper@demo.test", "/admin/support"); await expect(support.getByRole("heading", { level: 1 })).toHaveText("Support requests");
    await support.goto("/admin/refunds"); await expect(support).toHaveURL(/\/admin$/); await support.goto("/admin/staff"); await expect(support).toHaveURL(/\/admin$/); await support.context().close();
  } finally { await db.query("delete from staff_members where user_id=(select id from auth.users where email='shopper@demo.test')"); }
  await page.goto("/admin/promotions"); const code = `T${Date.now()}`; await page.getByRole("button", { name: "Create a coupon" }).click(); await page.getByLabel("Code", { exact: true }).fill(code.toLowerCase()); await page.getByLabel("Type").selectOption("fixed"); await page.getByLabel("Amount (% or ₹)").fill("50"); await page.getByRole("button", { name: "Save coupon" }).click(); await expect(page.getByText("Coupon saved")).toBeVisible();
  expect(await one("select discount_type,discount_value,funded_by,scope from promo_codes where code=$1", [code])).toEqual({ discount_type: "fixed", discount_value: 5000, funded_by: "platform", scope: "all" }); await db.query("delete from promo_codes where code=$1", [code]);
  await page.goto("/admin/delivery"); await page.getByRole("button", { name: "Add an area" }).click(); await page.getByLabel("PIN code starts with").fill("193"); await page.getByRole("button", { name: "Save", exact: true }).click(); await expect(page.getByText("193xxx")).toBeVisible();
  expect((await one("select count(*)::int n from serviceable_pincodes where prefix='193'")).n).toBe(1); await db.query("delete from serviceable_pincodes where prefix='193'");
  await page.goto("/admin/settings"); await page.getByLabel("Standard delivery (₹)").fill("59"); await page.locator("section", { hasText: "Delivery charges" }).getByRole("button", { name: "Save" }).click(); await expect(page.getByText("Saved. The store shows it")).toBeVisible();
  expect((await one("select value->>'standard_paise' v from store_settings where key='shipping'")).v).toBe("5900"); await db.query("update store_settings set value=value||'{\"standard_paise\":4900}' where key='shipping'");
});
test("a visitor and a shopper cannot open staff or seller work pages", async ({ page }) => {
  for (const p of ["/admin", "/admin/orders", "/seller/orders"]) { await page.goto(p); await expect(page).toHaveURL(/\/login/); }
  await signIn(page, "shopper@demo.test"); await page.goto("/admin/orders"); await expect(page.getByText("This area is for store staff")).toBeVisible(); await page.goto("/seller/orders"); await expect(page).toHaveURL(/\/seller$/);
});
