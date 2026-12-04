import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

// The first sofa that can be bought, found the way a shopper finds it.
async function openProduct(page: Page) {
  await page.goto("/c/furniture/sofas?stock=1");
  await page.locator('main a[href^="/product/"]').first().click();
  await expect(page.getByRole("button", { name: "Add to cart" })).toBeEnabled();
}

test("a guest browses, orders and cancels", async ({ page }) => {
  await openProduct(page);
  const name = await page.getByRole("heading", { level: 1 }).innerText();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(page.getByRole("link", { name: "Cart, 1 item" })).toBeVisible();

  await page.getByRole("link", { name: "Cart, 1 item" }).click();
  await page.getByRole("link", { name: "Checkout" }).click();
  await page.getByLabel("Email").fill("e2e@example.test");
  await page.getByLabel("Full name").fill("Test Buyer");
  await page.getByLabel("Address", { exact: true }).fill("1 Test Street");
  await page.getByLabel("City").fill("Sunrise");
  await page.getByLabel("State").fill("FL");
  await page.getByLabel("ZIP code").fill("33321");
  await page.getByLabel("Phone").fill("555-010-0000");
  await page.getByRole("button", { name: /Place order, \$/ }).click();

  await expect(page.getByRole("heading", { name: /^Order \d+$/ })).toBeVisible();
  await expect(page.getByText("Waiting for payment")).toBeVisible();
  await expect(page.getByText(`1 × ${name}`)).toBeVisible();
  await page.getByRole("button", { name: "Cancel order" }).click();
  await expect(page.getByText("Cancelled", { exact: true })).toBeVisible();
});

test("a new shopper saves a product to the wishlist", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("Name").fill("Wish Tester");
  await page.getByLabel("Email").fill(`${randomUUID()}@example.test`);
  await page.getByLabel("Password").fill(randomUUID()); // a throwaway password for a throwaway account
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("link", { name: "Wish Tester" })).toBeVisible();

  await openProduct(page);
  const name = await page.getByRole("heading", { level: 1 }).innerText();
  await page.getByRole("button", { name: "Save to wishlist" }).click();
  await expect(page.getByRole("button", { name: "Saved to wishlist" })).toBeEnabled();
  await page.getByRole("link", { name: "Wish Tester" }).click();
  await expect(page.getByRole("link", { name })).toBeVisible();
});

test("Stripe's script is not loaded where nothing is paid", async ({ page }) => {
  const stripe: string[] = [];
  page.on("request", (r) => /(^|\.)stripe\.(com|network)$/.test(new URL(r.url()).hostname) && stripe.push(r.url()));
  await page.goto("/account");
  await expect(page.getByText("You are not logged in.")).toBeVisible();
  await page.waitForTimeout(1000);
  expect(stripe).toEqual([]);
});
