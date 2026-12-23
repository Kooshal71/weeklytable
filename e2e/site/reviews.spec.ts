// REG-REV: food reviews from the email link, approval in Admin, the review
// strip, and stopping review emails (see docs/REGRESSION.md)
import { test, expect, expectNoSidewaysScroll } from "../support/fixtures";
import { authFile } from "../support/data";
import { seedDeliveredOrder, ukDate } from "../support/seed";
import { sql } from "../support/db";

test.describe.serial("review journey", () => {
  let order: Awaited<ReturnType<typeof seedDeliveredOrder>>;

  test.beforeAll(async () => {
    order = await seedDeliveredOrder({ meals: 3 });
  });

  test("REG-REV-01 customer rates each meal, gives a first name and consent", async ({ page }) => {
    await page.goto(`/review/${order.token}`);
    await expect(page.getByRole("heading", { name: /How was your dinner, E2E\?/ })).toBeVisible();
    await expectNoSidewaysScroll(page);
    const ratings = [5, 4, 2];
    for (const [i, dish] of order.dishes.entries()) {
      const group = page.getByRole("radiogroup", { name: `Your rating for ${dish}` });
      await group.getByRole("radio", { name: new RegExp(`^${ratings[i]} star`) }).click();
    }
    await expect(page.getByLabel("What could we do better? (optional)")).toBeVisible();
    const enjoy = page.getByLabel("What did you enjoy? (optional)");
    await expect(enjoy).toHaveCount(2);
    await enjoy.nth(0).fill("E2E: lovely and hot");
    await enjoy.nth(1).fill("E2E: good portion");
    await page.getByLabel("What could we do better? (optional)").fill("E2E: a bit salty");
    await page.getByRole("textbox", { name: "First name" }).fill("Sam");
    await page.getByLabel(/Happy for us to show my review/).check();
    await page.getByLabel(/Is there a dish you.d love us to cook/).fill("E2E Lamb rogan josh");
    await page.getByRole("button", { name: "Send feedback" }).click();
    // Thanks by the name on the order; "Sam" is only the name shown publicly.
    await expect(page.getByRole("heading", { name: "Thank you, E2E" })).toBeVisible();
    const rows = await sql<{ rating: number; status: string; displayName: string; consentToPublish: boolean }>(
      `select rating, status, "displayName", "consentToPublish" from "FoodReview" where "orderId" = $1 order by rating desc`,
      [order.id],
    );
    expect(rows.map((r) => r.rating)).toEqual([5, 4, 2]);
    expect(rows.every((r) => r.status === "pending" && r.displayName === "Sam" && r.consentToPublish)).toBe(true);
  });

  test("REG-REV-02 owner approves the reviews and the strip shows on Home and Order", async ({ browser, page }) => {
    const owner = await browser.newContext({ storageState: authFile("owner") });
    const admin = await owner.newPage();
    await admin.goto("/admin/feedback");
    for (const dish of order.dishes) {
      const item = admin.getByRole("listitem").filter({ hasText: dish }).filter({ hasText: "Sam" }).first();
      await item.getByRole("button", { name: "Show on site" }).click();
      await expect(admin.getByRole("listitem").filter({ hasText: dish }).filter({ hasText: "Sam" }).getByRole("button", { name: "Remove from site" })).toBeVisible();
    }
    await expect(admin.getByText("E2E Lamb rogan josh")).toBeVisible();
    await owner.close();

    for (const path of ["/", "/order"]) {
      await page.goto(path);
      const strip = page.locator("section[aria-labelledby='reviews-heading']");
      await expect(strip).toBeVisible();
      await expect(strip.getByText("E2E: lovely and hot").first()).toBeVisible();
      const pause = strip.getByRole("button", { name: "Pause" });
      await pause.click();
      await expect(strip.getByRole("button", { name: "Play" })).toBeVisible();
      await expectNoSidewaysScroll(page);
    }
  });

  test("REG-REV-03 removing a review takes it off the site", async ({ browser, page }) => {
    const owner = await browser.newContext({ storageState: authFile("owner") });
    const admin = await owner.newPage();
    await admin.goto("/admin/feedback");
    const item = admin.getByRole("listitem").filter({ hasText: order.dishes[0] }).filter({ hasText: "Sam" }).first();
    await item.getByRole("button", { name: "Remove from site" }).click();
    await expect(item.getByRole("button", { name: "Move back to waiting" })).toBeVisible();
    await owner.close();
    await page.goto("/");
    await expect(page.getByText("E2E: lovely and hot")).toHaveCount(0);
  });

  test("REG-REV-04 stop-emails page turns review emails off and back on", async ({ page }) => {
    await page.goto(`/review/${order.token}/stop`);
    await expect(page.getByRole("heading", { name: "Stop review emails?" })).toBeVisible();
    await page.getByRole("button", { name: "Stop these emails" }).click();
    await expect(page.getByRole("heading", { name: "Review emails stopped" })).toBeVisible();
    expect(await sql(`select 1 from "ReviewEmailOptOut" where email = $1`, [order.email])).toHaveLength(1);
    await page.getByRole("button", { name: "Turn them back on" }).click();
    await expect(page.getByRole("heading", { name: "Stop review emails?" })).toBeVisible();
  });
});

test("REG-REV-05 meals not delivered yet can't be rated", async ({ page }) => {
  const order = await seedDeliveredOrder({ meals: 1, date: ukDate(2), status: "paid" });
  await page.goto(`/review/${order.token}`);
  await expect(page.getByText(/haven.t been delivered yet/)).toBeVisible();
});

test("REG-REV-06 review links stop working after 14 days", async ({ page }) => {
  const order = await seedDeliveredOrder({ meals: 1, date: ukDate(-20) });
  await page.goto(`/review/${order.token}`);
  await expect(page.getByRole("button", { name: "Send feedback" })).toHaveCount(0);
});
