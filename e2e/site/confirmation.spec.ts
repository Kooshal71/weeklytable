// REG-CONF: the order confirmation page (see docs/REGRESSION.md)
import { test, expect, expectNoSidewaysScroll } from "../support/fixtures";
import { testHousehold } from "../support/data";
import { placeCashOrder } from "../support/order";
import { sql } from "../support/db";

test("REG-CONF-01 confirmation shows the plan, meals, address and cash note", async ({ page }) => {
  const h = testHousehold();
  await placeCashOrder(page, h);
  const main = page.getByRole("main");
  await expect(main.getByText(`Thanks, ${h.name.split(" ")[0]}`)).toBeVisible();
  await expect(main.getByText("Delivering to")).toBeVisible();
  await expect(main.getByText(h.addressLine1, { exact: false })).toBeVisible();
  await expect(main.getByText(/exact amount ready/)).toBeVisible();
  await expectNoSidewaysScroll(page);
});

test("REG-CONF-02 rating the ordering experience asks a follow-up and saves", async ({ page }) => {
  const orderId = await placeCashOrder(page, testHousehold());
  const card = page.locator("form").filter({ has: page.getByRole("radiogroup", { name: "How easy was it to order?" }) });
  await card.getByRole("radio", { name: /^2 stars/ }).click();
  await expect(card.getByLabel("What got in the way? (optional)")).toBeVisible();
  await card.getByRole("radio", { name: /^5 stars/ }).click();
  const box = card.getByLabel("Anything we could make even easier? (optional)");
  await box.fill("E2E: easy to order");
  await card.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Thanks for the feedback.")).toBeVisible();
  const rows = await sql<{ rating: number }>(`select rating from "OrderingFeedback" where "orderId" = $1`, [orderId]);
  expect(rows[0]?.rating).toBe(5);
});

test("REG-CONF-03 the review-email switch turns emails off and on", async ({ page }) => {
  const h = testHousehold();
  await placeCashOrder(page, h);
  const sw = page.getByRole("switch", { name: /Ask me how my meals were/ });
  await expect(sw).toHaveAttribute("aria-checked", "true");
  await sw.click();
  await expect(sw).toHaveAttribute("aria-checked", "false");
  await expect(page.getByText("We won't email to ask about your meals.")).toBeVisible();
  expect(await sql(`select 1 from "ReviewEmailOptOut" where email = $1`, [h.email])).toHaveLength(1);
  await sw.click();
  await expect(sw).toHaveAttribute("aria-checked", "true");
  expect(await sql(`select 1 from "ReviewEmailOptOut" where email = $1`, [h.email])).toHaveLength(0);
});
