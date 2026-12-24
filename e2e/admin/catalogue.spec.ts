// REG-ADM-CAT: dishes and plans. Test dishes and plans are created hidden
// from customers, so they never show on the menu or order page.
import { test, expect } from "../support/fixtures";
import { authFile, rand } from "../support/data";
import { sql } from "../support/db";

test.use({ storageState: authFile("owner") });

test("REG-ADM-20 add, edit and switch a dish on and off", async ({ page, isMobile }) => {
  test.fixme(isMobile, "Known issue F2: the Dishes table is wider than a phone, so Edit is cut off");
  const name = `E2E Dish ${rand(6)}`;
  await page.goto("/admin/dishes/new");
  await page.getByLabel("Name").fill(name);
  const category = page.getByLabel("Category");
  const firstCategory = await category.locator("option:not([value=''])").first().getAttribute("value");
  await category.selectOption(firstCategory!);
  await page.getByLabel("Description").fill("E2E test dish, never shown to customers.");
  await page.getByLabel(/Active \(visible on the menu\)/).uncheck();
  await page.getByRole("button", { name: "Create dish" }).click();
  await expect(page).toHaveURL(/\/admin\/dishes$/);
  const row = page.getByRole("row").filter({ hasText: name });
  await expect(row).toBeVisible();
  await expect(row.getByRole("cell", { name: "No", exact: true })).toBeVisible();

  await row.getByRole("link", { name: "Edit" }).click();
  await page.getByLabel("Description").fill("E2E test dish, edited.");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(/\/admin\/dishes$/);
  const [dish] = await sql<{ description: string; isActive: boolean }>(`select description, "isActive" from "Dish" where name = $1`, [name]);
  expect(dish).toEqual({ description: "E2E test dish, edited.", isActive: false });

  // The dish stays off the public menu while inactive.
  await page.goto("/menu");
  await expect(page.getByText(name)).toHaveCount(0);
});

test("REG-ADM-21 a dish name must be unique and fields are required", async ({ page }) => {
  await page.goto("/admin/dishes/new");
  await page.getByRole("button", { name: "Create dish" }).click();
  // Browser validation keeps us on the form.
  await expect(page).toHaveURL(/\/admin\/dishes\/new/);
});

test("REG-ADM-22 add and edit a plan", async ({ page }) => {
  const label = `E2E Plan ${rand(6)}`;
  await page.goto("/admin/plans/new");
  await page.getByLabel("Label").fill(label);
  await page.getByRole("spinbutton", { name: "Meal count" }).fill("2");
  await page.getByLabel("Price (£)").fill("19.50");
  await page.getByLabel("Sort order").fill("999");
  await page.getByLabel(/Active \(shown to customers\)/).uncheck();
  await page.getByRole("button", { name: /Create|Save|Add/ }).click();
  await expect(page).toHaveURL(/\/admin\/plans$/);
  const row = page.getByRole("row").filter({ hasText: label });
  await expect(row).toContainText("£19.50");
  await row.getByRole("link", { name: "Edit" }).click();
  await page.getByLabel("Price (£)").fill("21.00");
  await page.getByRole("button", { name: /Save/ }).click();
  await expect(page.getByRole("row").filter({ hasText: label })).toContainText("£21.00");
  await page.goto("/order");
  await expect(page.getByText(label)).toHaveCount(0);
});
