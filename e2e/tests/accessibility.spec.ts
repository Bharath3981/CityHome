// axe finds the mistakes a machine can find (names, contrast, structure). It does not replace trying the shop with a
// keyboard and a screen reader.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function settled(page: Page) {
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  await expect(page.locator("main")).not.toContainText(/Loading|Checking stock/);
}

async function check(page: Page, what: string) {
  await settled(page);
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect.soft(violations.map((v) => `${what}: ${v.id} — ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`)).toEqual([]);
}

for (const path of ["/", "/c/furniture", "/product/1/harlow-3-seat-sofa", "/cart", "/login", "/register", "/account"]) {
  test(`no accessibility violations on ${path}`, async ({ page }) => {
    await page.goto(path);
    await check(page, path);
  });
}

test("no accessibility violations in checkout with a filled cart", async ({ page }) => {
  await page.goto("/product/1/harlow-3-seat-sofa");
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(page.getByRole("link", { name: "Cart, 1 item" })).toBeVisible();
  await check(page, "product with notice");
  await page.goto("/cart");
  await check(page, "cart");
  await page.goto("/checkout");
  await page.getByLabel("ZIP code").fill("33321");
  await expect(page.getByText("Total", { exact: true })).toBeVisible();
  await check(page, "checkout");
});

test("the keyboard can jump to the content", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => !!document.activeElement?.closest("main"))).toBe(true);
});
