import { expect, test } from "@playwright/test";
import { resetRateLimits } from "./helpers";

test.beforeEach(() => resetRateLimits());

test("home page shows catalogue from the database", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText("Lavender Bloom Drops").first()).toBeVisible();
});

test("shop lists active products and category filter narrows results", async ({ page }) => {
  await page.goto("/shop");
  await expect(page.getByText("Lavender Bloom Drops").first()).toBeVisible();
  await expect(page.getByText("Temple Lakshmi Necklace").first()).toBeVisible();
  await page.goto("/category/festive-collection");
  await expect(page.getByText("Temple Lakshmi Necklace").first()).toBeVisible();
  await expect(page.getByText("Lavender Bloom Drops")).toHaveCount(0);
});

test("search results page finds products by name", async ({ page }) => {
  await page.goto("/search?q=lavender");
  await expect(page.getByText("Lavender Bloom Drops").first()).toBeVisible();
  await expect(page.getByText("Temple Lakshmi Necklace")).toHaveCount(0);
});

test("product page: sold-out variant is disabled and wishlist persists", async ({ page }) => {
  await page.goto("/products/pearl-kada-pair");
  await expect(page.getByRole("heading", { level: 1, name: "Pearl Kada Pair" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Size 2.6" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Size 2.4" })).toBeEnabled();
  await page.getByRole("button", { name: "Save to wishlist" }).first().click();
  await page.goto("/wishlist");
  await expect(page.getByText("Pearl Kada Pair").first()).toBeVisible();
});

test("policy pages: published page shows content, unpublished is held back", async ({ page }) => {
  await page.goto("/shipping-policy");
  await expect(page.getByText("Tracked shipping").first()).toBeVisible();
  await page.goto("/faq");
  await expect(page.getByText(/being finalised/i)).toBeVisible();
});

test("unknown product returns 404", async ({ page }) => {
  const response = await page.goto("/products/does-not-exist");
  expect(response?.status()).toBe(404);
});
