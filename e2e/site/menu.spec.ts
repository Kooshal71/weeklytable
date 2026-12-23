// REG-MENU (see docs/REGRESSION.md)
import { test, expect, expectNoSidewaysScroll } from "../support/fixtures";
import { sql } from "../support/db";

test.beforeEach(async ({ page }) => {
  await page.goto("/menu");
});

test("REG-MENU-01 menu lists dishes grouped by category", async ({ page }) => {
  const categories = page.getByRole("main").getByRole("heading", { level: 2 });
  expect(await categories.count()).toBeGreaterThan(1);
  expect(await page.getByRole("main").getByRole("heading", { level: 3 }).count()).toBeGreaterThan(5);
  await expectNoSidewaysScroll(page);
});

test("REG-MENU-02 search narrows the list and can find nothing", async ({ page }) => {
  const dishes = page.getByRole("main").getByRole("heading", { level: 3 });
  const before = await dishes.count();
  const search = page.getByPlaceholder(/Search dishes/);
  await search.fill("pie");
  await expect.poll(() => dishes.count()).toBeLessThan(before);
  expect((await dishes.allTextContents()).some((n) => n.toLowerCase().includes("pie"))).toBe(true);
  await search.fill("zzzz-no-such-dish");
  await expect(page.getByText("No dishes match these filters.")).toBeVisible();
});

test("REG-MENU-03 day filter changes which dishes show", async ({ page }) => {
  const anyDay = page.getByRole("button", { name: "Any day" });
  await expect(anyDay).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Mon", exact: true }).click();
  await expect(page.getByRole("button", { name: "Mon", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(anyDay).toHaveAttribute("aria-pressed", "false");
});

test("REG-MENU-04 category links jump to their section", async ({ page }) => {
  const link = page.getByRole("main").getByRole("link", { name: /\(\d+\)$/ }).first();
  const href = await link.getAttribute("href");
  await link.click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
});

test("REG-MENU-05 Add to order takes the dish to the order page", async ({ page }) => {
  const link = page.getByRole("link", { name: /^Add .+ to your order$/ }).first();
  const dishId = new URL((await link.getAttribute("href"))!, "http://x").searchParams.get("dish");
  const [dish] = await sql<{ name: string }>(`select name from "Dish" where id = $1`, [dishId]);
  await link.click();
  // The order page adds the dish, then tidies ?dish=… out of the address.
  await expect(page).toHaveURL(/\/order/);
  const dishName = dish.name;
  await expect(page.getByRole("button", { name: `Remove ${dishName} on`, exact: false })).toBeVisible();
});
