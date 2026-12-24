// REG-DISC: 25% off the first order, one per household (see docs/REGRESSION.md)
import { test, expect } from "../support/fixtures";
import { rand, testHousehold, testMobile, type Household } from "../support/data";
import { choosePlanAndMeals, fillDetails, placeCashOrder, placeOrderButton } from "../support/order";
import { sql } from "../support/db";

async function discountOn(orderId: string) {
  const [row] = await sql<{ discountGbp: number }>(`select "discountGbp" from "Order" where id = $1`, [orderId]);
  return row.discountGbp;
}

/** Tries to order; expects the discount to be refused with `message`, then pays full price. */
async function expectRefusedThenFullPrice(page: import("@playwright/test").Page, h: Household, message: RegExp) {
  await choosePlanAndMeals(page);
  await fillDetails(page, h);
  await expect(page.getByText(/First order 25% off \(one per household\)/)).toBeVisible();
  await placeOrderButton(page).click();
  await expect(page.getByRole("alert").filter({ hasText: message })).toBeVisible();
  await expect(page.getByText(/First order 25% off/)).toBeHidden();
  await placeOrderButton(page).click();
  await expect(page).toHaveURL(/\/order-confirmed/);
  const id = new URL(page.url()).searchParams.get("session_id")!;
  expect(await discountOn(id)).toBe(0);
}

test("REG-DISC-01 a new household gets 25% off, shown in the summary and confirmation", async ({ page }) => {
  const h = testHousehold();
  await choosePlanAndMeals(page);
  await fillDetails(page, h);
  await expect(page.getByText(/First order 25% off \(one per household\)/)).toBeVisible();
  await placeOrderButton(page).click();
  await expect(page).toHaveURL(/\/order-confirmed/);
  await expect(page.getByText(/first-order discount/)).toBeVisible();
  expect(await discountOn(new URL(page.url()).searchParams.get("session_id")!)).toBeGreaterThan(0);
});

test("REG-DISC-02 same address, different phone: refused with a clear reason, full price", async ({ page }) => {
  const h = testHousehold();
  await placeCashOrder(page, h);
  // Same house written differently, from another phone.
  const again = { ...h, phone: testMobile(), email: testHousehold().email, addressLine1: h.addressLine1.replace("Road", "rd."), postcode: h.postcode.toLowerCase().replace(" ", "") };
  await expectRefusedThenFullPrice(page, again, /one per household, and this address has already used it/);
});

test("REG-DISC-03 a phone that has used it can't use it again at a new address", async ({ page }) => {
  const h = testHousehold();
  await placeCashOrder(page, h);
  const moved = { ...testHousehold(), phone: h.phone.replace("07911 ", "+44 7911 ") };
  await expectRefusedThenFullPrice(page, moved, /mobile number has already used the first-order discount/);
});

test("REG-DISC-04 landlines and TV/film numbers don't get the discount", async ({ page }) => {
  await expectRefusedThenFullPrice(page, { ...testHousehold(), phone: `01702 ${rand(6)}` }, /needs a valid UK mobile number/);
  await expectRefusedThenFullPrice(page, { ...testHousehold(), phone: `07700 900${rand(3)}` }, /needs a valid UK mobile number/);
});

test("REG-DISC-05 a different flat in the same building is a new household", async ({ page }) => {
  const h = testHousehold();
  await placeCashOrder(page, h);
  const flat = { ...testHousehold(), addressLine1: `Flat 2, ${h.addressLine1}` };
  const id = await placeCashOrder(page, flat);
  expect(await discountOn(id)).toBeGreaterThan(0);
});
