// Steps for placing an order on /order, shared by the order tests.
import { expect, type Page } from "@playwright/test";
import { sql } from "./db";
import type { Household } from "./data";

/** The smallest active plan with a fixed meal count (normally "1 Meal a Week"). */
export async function smallestPlan() {
  const [plan] = await sql<{ label: string; mealCount: number }>(
    `select label, "mealCount" from "Plan" where "isActive" and not "allowExtraMeals" order by "mealCount", "sortOrder" limit 1`,
  );
  if (!plan) throw new Error("No active plan in the database");
  return plan;
}

export const dishCards = (page: Page) => page.getByRole("main").locator("button:has(img)");

export async function choosePlanAndMeals(page: Page) {
  const plan = await smallestPlan();
  await page.goto("/order");
  await page.getByRole("main").getByRole("button", { name: new RegExp(`^${plan.label}`) }).click();
  for (let i = 0; i < plan.mealCount; i++) {
    await dishCards(page).filter({ visible: true }).and(page.locator(":not([disabled])")).first().click();
  }
  return plan;
}

export async function fillDetails(page: Page, h: Household) {
  await page.getByLabel("Name", { exact: true }).fill(h.name);
  await page.getByLabel("Phone", { exact: true }).fill(h.phone);
  await page.getByLabel("Email", { exact: true }).fill(h.email);
  await page.getByLabel("Address line 1").fill(h.addressLine1);
  await page.getByLabel("Town/City").fill(h.city);
  await page.getByLabel("Postcode").fill(h.postcode);
  await page.getByLabel("Postcode").blur();
  await page.getByLabel("Cash on delivery").check();
}

export const placeOrderButton = (page: Page) =>
  page.getByRole("button", { name: /^Place order — pay/ });

/** Places a cash order and waits for the confirmation page. */
export async function placeCashOrder(page: Page, h: Household) {
  await choosePlanAndMeals(page);
  await fillDetails(page, h);
  await placeOrderButton(page).click();
  await expect(page).toHaveURL(/\/order-confirmed\?session_id=/);
  await expect(page.getByText(/your order is confirmed/)).toBeVisible();
  return new URL(page.url()).searchParams.get("session_id")!;
}
