// Shared test setup: blocks analytics, fails a test on any uncaught page
// error, and offers checks used on every page.
import { test as base, expect, type Page } from "@playwright/test";

export const test = base.extend<{ isMobile: boolean; pageErrors: string[] }>({
  isMobile: async ({}, use, testInfo) => {
    await use(testInfo.project.name === "mobile");
  },
  pageErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on("pageerror", (err) => errors.push(err.message));
      // Never send test traffic to analytics.
      await page.route(/umami/, (route) => route.abort());
      await use(errors);
      expect(errors, "uncaught errors in the page").toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

/** The page must not scroll sideways (nothing wider than the screen). */
export async function expectNoSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, "page is wider than the screen").toBeLessThanOrEqual(1);
}

/** Follows a main navigation link, through the menu button on phones. */
export async function navigateTo(page: Page, isMobile: boolean, linkName: string) {
  if (isMobile) {
    const menuButton = page.getByRole("button", { name: "Open menu" });
    await menuButton.click();
    await expect(page.getByRole("button", { name: "Close menu" })).toHaveAttribute("aria-expanded", "true");
  }
  await page.getByRole("banner").getByRole("link", { name: linkName, exact: true }).filter({ visible: true }).first().click();
}
