import { expect, test, type Page } from "@playwright/test";
import { addToBag, allowPay, db, fakeRazorpay, fillAddress, newPerson, one, orderId, signIn } from "./helpers";

const confirmSheet = async (page: Page, text: string, button: string) => { const d = page.getByRole("dialog"); await d.locator("textarea,input").last().fill(text); await d.getByRole("button", { name: button }).click(); await expect(d).toHaveCount(0); };
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAACgAAAAyCAIAAACh0Q7HAAAAM0lEQVR42u3NMQ0AAAgDsAlDGHKQigwOmvRvputExGKxWCwWi8VisVgsFovFYrFYLP4cL6jNYNc6/ZsBAAAAAElFTkSuQmCC", "base64");
/** A second person, so staff and shopper act at the same time. */
const as = async (page: Page, email: string, next: string) => { const other = await (await page.context().browser()!.newContext({ ...test.info().project.use, storageState: undefined })).newPage(); await signIn(other, email, next); return other; };

test("staff pack and ship a paid order, take a return and send the refund", async ({ page, context }) => {
  test.slow(); await fakeRazorpay(context); await allowPay(page);
  const p = await one("select p.id,p.slug,p.stock_quantity,p.name from products p join sellers s on s.id=p.seller_id where s.is_house and p.price_paise>=99900 and p.approval_status='approved' and p.stock_quantity>5 and not exists(select 1 from product_variants v where v.product_id=p.id) order by p.name desc limit 1");
  await signIn(page, "shopper@demo.test"); await addToBag(page, p.slug); await page.goto("/checkout"); await fillAddress(page, "9000000002");
  await page.getByRole("button", { name: /^Pay ₹/ }).first().click(); await page.waitForURL(/\/orders?\/[0-9a-f-]{36}/); const id = orderId(page);
  const number = (await one("select order_number from store_orders where id=$1", [id])).order_number;

  const owner = await as(page, "owner@demo.test", `/admin/orders/${id}`); owner.on("dialog", x => x.accept()); const card = owner.locator("main li.rounded-xl").first();
  await expect(card).toContainText("Paid"); await card.getByRole("button", { name: "Mark as packed" }).click(); 
  await card.getByRole("button", { name: "Add tracking and ship" }).click();
  await owner.getByLabel("Tracking number").fill("TN00012345"); await owner.getByRole("button", { name: "Mark as shipped" }).click(); await expect(owner.getByText("The customer has been told.")).toBeVisible();
  await page.goto(`/account/orders/${id}`); await expect(page.getByText("TN00012345")).toBeVisible();
  await card.getByRole("button", { name: "Delivered", exact: true }).click(); await confirmSheet(owner, "Received by the customer", "Delivered");
  expect((await one("select status from store_order_items where order_id=$1", [id])).status).toBe("delivered");

  await page.reload(); await page.getByRole("button", { name: "Return or exchange" }).click(); const d = page.getByRole("dialog"); await d.getByLabel(/Why|Reason/).first().selectOption({ index: 1 }); await d.getByRole("button", { name: /Send|Ask/ }).click(); await expect(d).toHaveCount(0);
  await owner.goto("/admin/returns"); const back = owner.locator("main li", { hasText: `Order #${number}` });
  await back.getByRole("button", { name: "Approve" }).click(); await confirmSheet(owner, "Our courier will call tomorrow", "Approve");
  await back.getByRole("button", { name: "Mark as picked up" }).click(); await back.getByRole("button", { name: "Received in good condition" }).click(); await expect(back).toHaveCount(0);
  expect((await one("select stock_quantity from products where id=$1", [p.id])).stock_quantity).toBe(p.stock_quantity);

  // A shopper cannot reach the refund route; the finance role can, once.
  const refund = (await one("select id from refunds where order_id=$1", [id])).id;
  expect((await page.request.post(`/api/admin/refunds/${refund}`, { data: {} })).status()).toBe(403);
  await owner.goto("/admin/refunds"); const row = owner.locator("main li", { hasText: `#${number}` });
  await row.getByRole("button", { name: "Send refund" }).click(); await expect(row).toHaveCount(0);
  expect(await one("select payment_status from store_orders where id=$1", [id])).toEqual({ payment_status: "refunded" });
  expect((await owner.request.post(`/api/admin/refunds/${refund}`, { data: {} })).status()).toBe(409);
  // With orders to list, the admin home page still fits the smallest phone.
  for (const [staff, path] of [[owner, "/admin"]] as const) {
    await staff.setViewportSize({ width: 320, height: 700 }); await staff.goto(path); await expect(staff.getByRole("heading", { name: "Latest orders" })).toBeVisible();
    expect(await staff.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
  }
  await owner.context().close();
});

test("staff add a product with a photo and it reaches the shop, and stock changes", async ({ page }) => {
  test.slow(); const name = `Test hoops ${Date.now()}`; await signIn(page, "owner@demo.test", "/admin/products/new");
  await page.getByRole("button", { name: "Publish product" }).click(); // the browser stops an empty form
  await page.getByLabel("Choose photos").setInputFiles({ name: "a.png", mimeType: "image/png", buffer: png }); await expect(page.getByText("Cover", { exact: true })).toBeVisible();
  await page.getByLabel("Product name").fill(name); await page.getByLabel("Category", { exact: true }).selectOption({ index: 2 }); await page.getByLabel("Selling price (₹)").fill("349.50"); await page.getByLabel("MRP (₹)").fill("300");
  await page.getByRole("button", { name: "Add an option" }).click(); await page.getByLabel("Colour", { exact: true }).fill("Gold"); await page.getByLabel("Stock", { exact: true }).fill("7");
  await page.getByRole("button", { name: "Publish product" }).click(); await expect(page.getByText("The MRP cannot be lower")).toBeVisible();
  await page.getByLabel("MRP (₹)").fill("500"); await page.getByRole("button", { name: "Publish product" }).click(); await page.waitForURL("**/admin/products");
  const row = await one("select id,slug,approval_status,price_paise,stock_quantity from products where name=$1", [name]); expect(row).toMatchObject({ approval_status: "approved", price_paise: 34950, stock_quantity: 7 });
  expect((await page.goto(`/products/${row.slug}`))!.status()).toBe(200); await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  await page.goto(`/admin/inventory?q=${encodeURIComponent(name)}`); await page.getByRole("button", { name: /^Change stock of/ }).click(); await page.getByText("Remove", { exact: true }).click(); await page.getByLabel("How many?").fill("3"); await page.getByRole("button", { name: "Remove stock" }).click(); await expect(page.getByRole("dialog")).toHaveCount(0);
  expect((await one("select stock_quantity from products where id=$1", [row.id])).stock_quantity).toBe(4);
  // The editor moves stock by the difference and keeps the rest.
  await page.goto(`/admin/products/${row.id}`); await page.getByLabel("Stock", { exact: true }).fill("9"); await page.getByRole("button", { name: "Save changes" }).click(); await page.waitForURL("**/admin/products");
  expect((await one("select stock_quantity from products where id=$1", [row.id])).stock_quantity).toBe(9);
  await db.query("delete from products where id=$1", [row.id]);
});

test("CSV upload reports bad lines and saves the good ones as drafts", async ({ page }) => {
  await signIn(page, "owner@demo.test", "/admin/products/import"); const tag = Date.now(); const cat = (await one("select name from product_categories where slug='earrings' or slug='wallets' limit 1")).name;
  await page.getByLabel("Choose your CSV file").setInputFiles({ name: "p.csv", mimeType: "text/csv", buffer: Buffer.from(`name,category,price,stock,sku\n"CSV wallet ${tag}, brown",${cat},"1,299",5,S${tag}\nBad one,Nowhere,abc,2,\n`) });
  await expect(page.getByText("1 ready, 1 with problems")).toBeVisible(); await expect(page.getByText(/Line 3:.*Price is not a number/)).toBeVisible();
  await page.getByRole("button", { name: "Save 1 draft" }).click(); await expect(page.getByText("1 product saved as drafts.")).toBeVisible();
  expect(await one("select approval_status,price_paise from products where sku=$1", [`S${tag}`])).toEqual({ approval_status: "draft", price_paise: 129900 }); await db.query("delete from products where sku=$1", [`S${tag}`]);
});

test("staff roles open only their own pages, and admin edits reach the store", async ({ page }) => {
  test.slow(); const helper = await newPerson("helper"); await signIn(page, "owner@demo.test", "/admin/staff"); await page.getByLabel("Email of their store account").fill(helper); await page.getByLabel("Role").selectOption("support"); await page.getByRole("button", { name: "Give role" }).click(); await expect(page.getByText("Role saved")).toBeVisible();
  const support = await as(page, helper, "/admin/support"); await expect(support.getByRole("heading", { level: 1 })).toHaveText("Support requests");
  await support.goto("/admin/refunds"); await expect(support).toHaveURL(/\/admin$/); await support.goto("/admin/staff"); await expect(support).toHaveURL(/\/admin$/); await support.context().close();
  await page.goto("/admin/promotions"); const code = `T${Date.now()}`; await page.getByRole("button", { name: "Create a coupon" }).click(); await page.getByLabel("Code", { exact: true }).fill(code.toLowerCase()); await page.getByLabel("Type").selectOption("fixed"); await page.getByLabel("Amount (% or ₹)").fill("50"); await page.getByRole("button", { name: "Save coupon" }).click(); await expect(page.getByText("Coupon saved")).toBeVisible();
  expect(await one("select discount_type,discount_value,funded_by,scope from promo_codes where code=$1", [code])).toEqual({ discount_type: "fixed", discount_value: 5000, funded_by: "platform", scope: "all" }); await db.query("delete from promo_codes where code=$1", [code]);
  await page.goto("/admin/delivery"); await page.getByRole("button", { name: "Add an area" }).click(); await page.getByLabel("PIN code starts with").fill("193"); await page.getByRole("button", { name: "Save", exact: true }).click(); await expect(page.getByText("193xxx")).toBeVisible();
  expect((await one("select count(*)::int n from serviceable_pincodes where prefix='193'")).n).toBe(1); await db.query("delete from serviceable_pincodes where prefix='193'");
  await page.goto("/admin/settings"); await page.getByLabel("Standard delivery (₹)").fill("59"); await page.locator("section", { hasText: "Delivery charges" }).getByRole("button", { name: "Save" }).click(); await expect(page.getByText("Saved. The store shows it")).toBeVisible();
  expect((await one("select value->>'standard_paise' v from store_settings where key='shipping'")).v).toBe("5900"); await db.query("update store_settings set value=value||'{\"standard_paise\":4900}' where key='shipping'");
});
test("a visitor and a shopper cannot open staff pages", async ({ page }) => {
  for (const p of ["/admin", "/admin/orders"]) { await page.goto(p); await expect(page).toHaveURL(/\/login/); }
  await signIn(page, "shopper@demo.test"); await page.goto("/admin/orders"); await expect(page.getByText("This area is for store staff")).toBeVisible();
});
test("shoppers can only buy: nothing offers selling, and old seller links open the shop", async ({ page }) => {
  await signIn(page, "shopper@demo.test");
  for (const p of ["/", "/account", "/products/minimal-dial-watch", "/about", "/help/terms", "/help/delivery", "/help/returns"]) { await page.goto(p); expect(await page.locator("body").innerText(), p).not.toMatch(/\bsellers?\b|start selling|sell with us|sold by|marketplace/i); await expect(page.locator('a[href^="/sell"],a[href^="/store/"]'), p).toHaveCount(0); }
  for (const p of ["/sell", "/seller", "/seller/products/new", "/store/kurinji-creations"]) { await page.goto(p); await expect(page, p).toHaveURL(/\/shop$/); }
});
