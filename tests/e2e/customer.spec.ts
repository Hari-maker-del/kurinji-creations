import { expect, test } from "@playwright/test";
import { addToBag, allowPay, deliver, fakeRazorpay, fillAddress, one, orderId, signIn } from "./helpers";

test("guest buys online: bag, coupon, address, payment, confirmation, invoice, tracking", async ({ page, context }) => {
  await fakeRazorpay(context); await allowPay(page);
  await addToBag(page, "temple-drop-jhumkas");
  await page.goto("/cart");
  await page.getByLabel("Coupon code").fill("demo10"); await page.getByRole("button", { name: "Apply", exact: true }).first().click();
  await expect(page.getByText("DEMO10 is applied")).toBeVisible();
  await page.getByRole("link", { name: /Go to checkout/ }).click();
  await page.waitForURL("**/checkout");
  await expect(page.getByRole("button", { name: /^Pay ₹/ })).toBeEnabled();
  await page.getByRole("button", { name: /^Pay ₹/ }).click();
  await expect(page.getByText("Enter a valid email address.")).toBeVisible();
  await fillAddress(page);
  await expect(page.getByText(/^Arrives/)).toBeVisible();
  await page.getByRole("button", { name: /^Pay ₹/ }).click();
  await expect(page.getByText("Order placed. Thank you!")).toBeVisible({ timeout: 20_000 });
  const id = orderId(page); const o = await one("select * from store_orders where id=$1", [id]);
  expect(o.payment_status).toBe("paid"); expect(o.status).toBe("confirmed"); expect(o.razorpay_payment_id).toMatch(/^pay_/);
  expect(o.coupon_code).toBe("DEMO10");
  await page.getByRole("link", { name: "Invoice" }).click();
  await expect(page.getByText("Order total")).toBeVisible();
  await page.goto("/track");
  await page.getByLabel("Order number").fill(String(o.order_number)); await page.getByLabel("Mobile number").fill("9999999999");
  await page.getByRole("button", { name: "Find my order" }).click();
  await expect(page.getByText(/No order matches/)).toBeVisible();
  await page.getByLabel("Mobile number").fill("+91 93450 00001"); await page.getByRole("button", { name: "Find my order" }).click();
  await expect(page.getByRole("heading", { name: `Order #${o.order_number}` })).toBeVisible();
  await page.goto("/cart"); await expect(page.getByText("Nothing here yet")).toBeVisible();
});

test("a forged success message never marks an order paid, and closing the page keeps the order payable", async ({ page, context }) => {
  await fakeRazorpay(context, "forged"); await allowPay(page);
  await addToBag(page, "temple-drop-jhumkas"); await page.goto("/checkout"); await fillAddress(page, "9345000002");
  await page.getByRole("button", { name: /^Pay ₹/ }).click();
  await expect(page.getByText("Checking your payment")).toBeVisible({ timeout: 20_000 });
  expect((await one("select payment_status from store_orders where id=$1", [orderId(page)])).payment_status).toBe("pending");

  await fakeRazorpay(context, "closed");
  await addToBag(page, "temple-drop-jhumkas"); await page.goto("/checkout"); await fillAddress(page, "9345000002");
  await page.getByRole("button", { name: /^Pay ₹/ }).click();
  await expect(page.getByText("This order is not paid yet")).toBeVisible({ timeout: 20_000 });
  await fakeRazorpay(context); await page.reload();
  await page.getByRole("button", { name: "Pay now" }).click();
  await expect(page.getByText("This order is not paid yet")).toBeHidden();
  expect((await one("select payment_status from store_orders where id=$1", [orderId(page)])).payment_status).toBe("paid");
});

test("signed-in shopper: bag merges, pay on delivery, cancel, return, review", async ({ page }) => {
  await addToBag(page, "round-sunglasses");
  await signIn(page, "shopper@demo.test", "/cart");
  await expect(page.getByRole("link", { name: "Round sunglasses" }).last()).toBeVisible();
  await expect.poll(async () => (await one("select count(*)::int n from cart_items c join auth.users u on u.id=c.user_id where u.email='shopper@demo.test'")).n).toBeGreaterThan(0);
  await page.goto("/checkout"); await fillAddress(page, "9000000002");
  await page.getByLabel(/^Pay on delivery/).check();
  await page.getByRole("button", { name: /^Place order/ }).click();
  await page.waitForURL("**/account/orders/**", { timeout: 20_000 }).catch(() => {});
  await expect(page.getByRole("heading", { name: /^Order #/ })).toBeVisible({ timeout: 20_000 });
  const first = orderId(page); await page.goto(`/account/orders/${first}`);
  const stock = "select stock_quantity n from products where slug='round-sunglasses'"; const before = (await one(stock)).n;
  await page.getByRole("button", { name: "Cancel item" }).click(); await page.getByRole("button", { name: "Cancel this item" }).click();
  await expect(page.getByText("Cancelled", { exact: true }).first()).toBeVisible();
  expect((await one(stock)).n).toBe(before + 1);

  // Deliver a second order directly, then return and review it through the site.
  await addToBag(page, "round-sunglasses"); await page.goto("/checkout"); await fillAddress(page, "9000000002"); await page.getByLabel(/^Pay on delivery/).check(); await page.getByRole("button", { name: /^Place order/ }).click();
  await expect(page.getByRole("heading", { name: /^Order #/ })).toBeVisible({ timeout: 20_000 }); const id = orderId(page); expect(id).not.toBe(first);
  await deliver(id);
  await page.goto(`/account/orders/${id}`);
  await page.getByRole("button", { name: "Write a review" }).click();
  await page.locator('label:has([aria-label="4 stars"])').click(); await page.getByLabel("What was it like? (optional)").fill("Light and sturdy."); await page.getByRole("button", { name: "Post review" }).click();
  await expect(page.getByRole("button", { name: "Edit your review" })).toBeVisible();
  await page.getByRole("button", { name: "Return or exchange" }).click(); await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByText(/^Return:/)).toBeVisible();
  expect((await one("select r.status from return_requests r join store_order_items i on i.id=r.item_id where i.order_id=$1", [id])).status).toBe("requested");
});

test("one shopper cannot open another person's order", async ({ page }) => {
  const other = await one("select id from store_orders where user_id is null order by created_at desc limit 1");
  test.skip(!other, "needs a guest order");
  await page.goto(`/order/${other.id}`); await expect(page).toHaveURL(/\/login/);
  await page.goto(`/order/${other.id}?token=00000000-0000-4000-8000-000000000000`); await expect(page).toHaveURL(/\/login/);
});

test("discovery: search suggestions, typo search, filters, wishlist, compare, support ticket", async ({ page }) => {
  await one("delete from wishlist_items");
  await page.goto("/"); await page.getByRole("button", { name: /search/i }).first().click(); await page.getByRole("dialog").getByRole("searchbox").or(page.getByRole("dialog").getByRole("textbox")).first().fill("jhumk");
  await expect(page.getByText("Temple drop jhumkas").first()).toBeVisible();
  await page.goto("/shop?q=braclet"); await expect(page.getByText("Beaded bracelet").first()).toBeVisible();
  await page.goto("/shop"); await page.getByRole("button", { name: /^Filter/ }).first().click(); await expect(page.getByRole("dialog")).toBeVisible(); await page.keyboard.press("Escape");
  await signIn(page, "shopper@demo.test", "/products/solitaire-ring");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect.poll(async () => (await one("select count(*)::int n from wishlist_items i join products p on p.id=i.product_id where p.slug='solitaire-ring'")).n).toBe(1);
  await page.getByRole("button", { name: "Compare" }).click(); await page.goto("/compare"); await expect(page.getByRole("rowheader", { name: "Material" })).toBeVisible();
  await page.goto("/wishlist"); await expect(page.getByText("Solitaire ring").first()).toBeVisible();
  await page.goto("/account/support"); await page.getByLabel("Subject").fill("Ring size help"); await page.getByLabel("What happened?").fill("Which size fits 52 mm?"); await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByRole("heading", { name: "Ring size help" })).toBeVisible();
});

test("quick add from a list, undo a removal, and buying always in reach on a product page", async ({ page }) => {
  await page.goto("/category/jewellery");
  await page.getByRole("button", { name: "Put Beaded bracelet in your bag" }).click();
  await expect(page.getByText("Added to your bag")).toBeVisible();
  // A product with sizes asks for one first instead of guessing.
  await page.getByRole("button", { name: "Choose options for Solitaire ring" }).click();
  await page.waitForURL("**/products/solitaire-ring");
  await expect(page.getByRole("button", { name: "Buy now" }).last()).toBeInViewport();
  await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
  await page.getByRole("button", { name: "Ask a question" }).click(); await expect(page.getByLabel("Ask the seller")).toBeFocused();
  await expect(page.getByRole("button", { name: "Buy now" }).last()).toBeInViewport();
  await page.goto("/cart");
  await page.getByRole("button", { name: "Remove Beaded bracelet" }).click(); await expect(page.getByText("Nothing here yet")).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click(); await expect(page.getByRole("link", { name: "Beaded bracelet" })).toBeVisible();
});

test("cards turn towards the pointer, their buttons still work, and reduced motion keeps them still", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/category/jewellery");
  await page.waitForLoadState("networkidle");
  const tile = page.locator("article .tile").first(), turn = () => tile.evaluate(t => getComputedStyle(t).getPropertyValue("--ry").trim());
  const box = (await tile.boundingBox())!;
  await page.mouse.move(box.x + box.width * .9, box.y + box.height * .5);
  await expect.poll(async () => parseFloat(await turn())).toBeGreaterThan(3);
  await tile.getByRole("button", { name: /to wishlist/ }).click();
  await expect(tile.getByRole("button", { name: /from wishlist/ })).toBeVisible();
  await expect(page).toHaveURL(/category/);
  await page.mouse.move(2, 2);
  await expect.poll(async () => parseFloat(await turn()) || 0).toBe(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  expect(await tile.evaluate(t => [getComputedStyle(t).transform, getComputedStyle(t).rotate])).toEqual(["none", "none"]);
});
