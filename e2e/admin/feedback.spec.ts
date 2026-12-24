// REG-ADM-FB: the Feedback page (approval itself is covered in site/reviews.spec.ts)
import { test, expect, expectNoSidewaysScroll } from "../support/fixtures";
import { authFile } from "../support/data";

test.use({ storageState: authFile("owner") });

test("REG-ADM-40 feedback page shows each section", async ({ page }) => {
  await page.goto("/admin/feedback");
  for (const h of [/^Waiting for you \(\d+\)$/, /^Ratings by dish$/, /^Dish ideas from customers \(\d+\)$/]) {
    await expect(page.getByRole("heading", { name: h })).toBeVisible();
  }
  await expect(page.getByText(/The strip appears once 3 are on the site/)).toBeVisible();
  await expectNoSidewaysScroll(page);
});
