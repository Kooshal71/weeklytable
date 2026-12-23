// REG-ORDER (see docs/REGRESSION.md)
import { test, expect, expectNoSidewaysScroll } from "../support/fixtures";
import { testHousehold } from "../support/data";
import { sql } from "../support/db";
import { choosePlanAndMeals, dishCards, fillDetails, placeOrderButton, smallestPlan } from "../support/order";

const mealsSection = (page: import("@playwright/test").Page) =>
  page.locator("section").filter({ has: page.getByRole("heading", { name: /Pick a meal for each day/ }) });

test("REG-ORDER-01 order page shows the offer, fits the screen and has a plan ready", async ({ page }) => {
  const plan = await smallestPlan();
  await page.goto("/order");
  await expect(page.getByText(/25% off your first order/).first()).toBeVisible();
  await expect(page.getByText(/One per household/).first()).toBeVisible();
  await expect(page.getByRole("definition").filter({ hasText: plan.label })).toBeVisible();
  await expectNoSidewaysScroll(page);
});

test("REG-ORDER-02 choosing a plan fills the summary and the button tells you what's next", async ({ page, isMobile }) => {
  const plan = await smallestPlan();
  await page.goto("/order");
  await page.getByRole("main").getByRole("button", { name: new RegExp(`^${plan.label}`) }).click();
  await expect(page.getByRole("definition").filter({ hasText: plan.label })).toBeVisible();
  await expect(page.getByText(`0 of ${plan.mealCount}`).first()).toBeVisible();
  if (isMobile) await expect(page.getByRole("button", { name: `Pick ${plan.mealCount} more` })).toBeVisible();
});

test("REG-ORDER-03 day and category pickers: dropdowns on phones, buttons on laptops", async ({ page, isMobile }) => {
  await page.goto("/order");
  const section = mealsSection(page);
  const timeLabel = page.getByText(/Delivery time for meals on/);
  const before = await timeLabel.textContent();
  if (isMobile) {
    const day = section.getByLabel("Delivery day");
    const category = section.getByLabel("Category");
    await expect(day).toBeVisible();
    await expect(category).toHaveValue("all");
    const options = await day.locator("option").evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
    expect(options.length).toBeGreaterThan(1);
    await day.selectOption(options[1]);
    await expect(timeLabel).not.toHaveText(before!);
    const cats = await category.locator("option").evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
    expect(cats[0]).toBe("all");
    if (cats.length > 1) {
      await category.selectOption(cats[1]);
      await expect(category).toHaveValue(cats[1]);
    }
  } else {
    await expect(section.getByLabel("Delivery day")).toBeHidden();
    const dayButtons = section.locator("button[aria-pressed]").filter({ hasText: /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)/ });
    expect(await dayButtons.count()).toBeGreaterThan(1);
    await dayButtons.nth(1).click();
    await expect(dayButtons.nth(1)).toHaveAttribute("aria-pressed", "true");
    await expect(timeLabel).not.toHaveText(before!);
    await expect(section.getByRole("button", { name: "All", exact: true })).toHaveAttribute("aria-pressed", "true");
  }
});

test("REG-ORDER-04 picking a meal marks the day as chosen and can be removed", async ({ page, isMobile }) => {
  const plan = await smallestPlan();
  await page.goto("/order");
  await page.getByRole("main").getByRole("button", { name: new RegExp(`^${plan.label}`) }).click();
  await dishCards(page).filter({ visible: true }).first().click();
  await expect(page.getByText(`1 of ${plan.mealCount}`).first()).toBeVisible();
  if (isMobile) {
    await expect(mealsSection(page).getByLabel("Delivery day").locator("option:checked")).toHaveText(/1 chosen/);
  }
  await page.getByRole("button", { name: /^Remove / }).click();
  await expect(page.getByText(`0 of ${plan.mealCount}`).first()).toBeVisible();
});

test("REG-ORDER-05 delivery time picker changes the arrival window", async ({ page }) => {
  await page.goto("/order");
  const time = page.getByLabel(/Delivery time for meals on/);
  const slots = await time.locator("option").evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
  test.skip(slots.length < 2, "Only one delivery time is set up");
  const arrives = page.getByText(/^Arrives /).last();
  const before = await arrives.textContent();
  await time.selectOption(slots[slots.length - 1]);
  await expect(arrives).not.toHaveText(before!);
});

test("REG-ORDER-06 empty form shows a message under each field", async ({ page }) => {
  await choosePlanAndMeals(page);
  await page.getByLabel("Cash on delivery").check();
  await placeOrderButton(page).click();
  for (const msg of [
    "Please enter your name.",
    "Please enter a phone number so our driver can reach you.",
    "Please enter your email so we can send your confirmation.",
    "Please enter the first line of your address.",
    "Please enter your town or city.",
    "Please enter your postcode.",
  ]) {
    await expect(page.getByText(msg)).toBeVisible();
  }
  await expect(page).toHaveURL(/\/order/);
});

test("REG-ORDER-07 wrong email, phone and postcode get specific help", async ({ page }) => {
  await choosePlanAndMeals(page);
  await fillDetails(page, { ...testHousehold(), email: "not-an-email", phone: "0123", postcode: "SS1" });
  await placeOrderButton(page).click();
  await expect(page.getByText("Please check your email address, for example name@example.com.")).toBeVisible();
  await expect(page.getByText(/doesn't look like a full phone number/)).toBeVisible();
  await expect(page.getByText("Please enter a full UK postcode, for example SS1 1AA.")).toBeVisible();
});

test("REG-ORDER-08 phone and email fields bring up the right keyboard", async ({ page }) => {
  await page.goto("/order");
  await expect(page.getByLabel("Phone", { exact: true })).toHaveAttribute("type", "tel");
  await expect(page.getByLabel("Email", { exact: true })).toHaveAttribute("type", "email");
  await expect(page.getByLabel("Postcode")).toHaveAttribute("autocomplete", "postal-code");
});

test("REG-ORDER-09 details survive a reload, and a cancelled payment keeps the order", async ({ page }) => {
  const h = testHousehold();
  await choosePlanAndMeals(page);
  await fillDetails(page, h);
  await page.goto("/order?checkout=cancelled");
  await expect(page.getByText(/Payment cancelled, and you haven.t been charged/)).toBeVisible();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue(h.name);
  await expect(page.getByLabel("Postcode")).toHaveValue(h.postcode);
  await expect(page.getByText(/1 of 1|of \d+ selected/).first()).toBeVisible();
});

test("REG-ORDER-10 Pay by card is offered and is the default", async ({ page }) => {
  await page.goto("/order");
  await expect(page.getByLabel(/Pay by card now/)).toBeChecked();
  await expect(page.getByLabel("Cash on delivery")).not.toBeChecked();
});

test("REG-ORDER-11 postcodes outside the delivery area are refused before paying", async ({ page }) => {
  await choosePlanAndMeals(page);
  await fillDetails(page, { ...testHousehold(), postcode: "SS11 7AA" });
  await placeOrderButton(page).click();
  await expect(page.getByText("Sorry, we don't deliver to SS11 yet. We deliver to postcodes SS0 to SS7 and SS9.")).toBeVisible();
  await expect(page).toHaveURL(/\/order/);
  await page.getByLabel("Postcode").fill("SS8 0AA");
  await page.getByLabel("Postcode").blur();
  await expect(page.getByText(/we don't deliver to SS8 yet/)).toBeVisible();
  await page.getByLabel("Postcode").fill("SS0 7AA");
  await page.getByLabel("Postcode").blur();
  await expect(page.getByText(/we don't deliver to/)).toHaveCount(0);
});

test("REG-ORDER-12 with a postcode error no pay button sends the order, card or cash", async ({ page }) => {
  const orderRequests: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/orders") || r.url().includes("stripe.com")) orderRequests.push(r.url());
  });
  const household = { ...testHousehold(), postcode: "SS14 1AA" };
  await choosePlanAndMeals(page);
  await fillDetails(page, household);
  const areaError = page.getByText(/we don't deliver to SS14/);
  await expect(areaError).toBeVisible();

  // Cash: the main button only points at the postcode.
  await placeOrderButton(page).click();
  await expect(page.getByLabel("Postcode")).toBeFocused();

  // Card: same.
  await page.getByLabel("Pay by card now").check();
  await page.getByRole("button", { name: /^Pay £/ }).first().click();
  await expect(page.getByLabel("Postcode")).toBeFocused();

  // The sticky bar at the bottom of the screen can't pay either.
  const sticky = page.getByRole("button", { name: "Your details ↓" });
  await expect(sticky).toBeVisible();
  await sticky.click();

  await page.waitForTimeout(1000);
  await expect(page).toHaveURL(/\/order/);
  expect(orderRequests).toEqual([]);
  const rows = await sql(`select id from "Order" where "contactEmail" = $1`, [household.email]);
  expect(rows).toHaveLength(0);

  // Fixing the postcode makes paying possible again.
  await page.getByLabel("Postcode").fill("SS0 7AA");
  await page.getByLabel("Postcode").blur();
  await expect(areaError).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Pay £/ }).last()).toBeEnabled();
});
