// REG-HOME, REG-HOW, REG-CONTACT, REG-NAV, REG-ERR (see docs/REGRESSION.md)
import { test, expect, expectNoSidewaysScroll, navigateTo } from "../support/fixtures";

const PAGES = [
  { path: "/", heading: "Good food. More time for you." },
  { path: "/menu", heading: "Our menu" },
  { path: "/how-it-works", heading: "How it works" },
  { path: "/contact", heading: "Get in touch" },
  { path: "/order", heading: "Choose your week" },
];

for (const { path, heading } of PAGES) {
  test(`REG-NAV-01 ${path} loads, fits the screen and has the shared header and footer`, async ({ page }) => {
    const res = await page.goto(path);
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expect(page.getByRole("link", { name: "Order now" }).first()).toBeVisible();
    const footer = page.getByRole("contentinfo");
    await expect(footer.getByRole("link", { name: /^\+44/ })).toHaveAttribute("href", /^tel:/);
    await expect(footer.getByRole("link", { name: /@/ })).toHaveAttribute("href", /^mailto:/);
  });
}

test("REG-NAV-02 main navigation reaches every page", async ({ page, isMobile }) => {
  await page.goto("/");
  for (const [link, heading] of [
    ["Menu", "Our menu"],
    ["How It Works", "How it works"],
    ["Contact", "Get in touch"],
    ["Home", "Good food. More time for you."],
  ]) {
    await navigateTo(page, isMobile, link);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  }
});

test("REG-NAV-03 phone menu opens and closes", async ({ page, isMobile }) => {
  test.skip(!isMobile, "The menu button only shows on phones");
  await page.goto("/");
  const open = page.getByRole("button", { name: "Open menu" });
  await open.click();
  const close = page.getByRole("button", { name: "Close menu" });
  await expect(close).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("link", { name: "Contact", exact: true }).filter({ visible: true })).toBeVisible();
  await close.click();
  await expect(page.getByRole("button", { name: "Open menu" })).toHaveAttribute("aria-expanded", "false");
});

test("REG-NAV-04 Order now goes to the order page", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Order now" }).first().click();
  await expect(page).toHaveURL(/\/order$/);
});

test("REG-HOME-01 home page shows its sections and links to How it works", async ({ page }) => {
  await page.goto("/");
  for (const h of ["Pick your own days", "A time slot, not a guess", "Pay your way", "No subscriptions"]) {
    await expect(page.getByRole("heading", { name: h })).toBeVisible();
  }
  await page.getByRole("main").getByRole("link", { name: "How it works" }).first().click();
  await expect(page).toHaveURL(/\/how-it-works/);
});

test("REG-HOW-01 How it works lists the five steps and starts an order", async ({ page }) => {
  await page.goto("/how-it-works");
  for (const h of [
    "Browse the menu",
    "Pick a plan",
    "Choose a day and time per meal",
    "Pay however suits you",
    "We deliver, on time",
  ]) {
    await expect(page.getByRole("heading", { name: h })).toBeVisible();
  }
  await page.getByRole("link", { name: "Start your order" }).click();
  await expect(page).toHaveURL(/\/order/);
});

test("REG-CONTACT-01 contact page has working call, WhatsApp and email links", async ({ page }) => {
  await page.goto("/contact");
  const main = page.getByRole("main");
  await expect(main.getByRole("link", { name: /Call us/ })).toHaveAttribute("href", /^tel:\+44/);
  await expect(main.getByRole("link", { name: /WhatsApp/ })).toHaveAttribute("href", /wa\.me|whatsapp/);
  await expect(main.getByRole("link", { name: /Email us/ })).toHaveAttribute("href", /^mailto:/);
  await expect(page.getByRole("heading", { name: "Delivery hours" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Delivery area" })).toBeVisible();
  await expect(page.getByText(/postcodes SS0 to SS7 and SS9/)).toBeVisible();
});

test("REG-ERR-01 an unknown page shows a not-found page", async ({ page }) => {
  const res = await page.goto("/this-page-does-not-exist");
  expect(res?.status()).toBe(404);
  await expectNoSidewaysScroll(page);
});

test("REG-ERR-02 order confirmation without a reference explains itself", async ({ page }) => {
  await page.goto("/order-confirmed");
  await expect(page.getByText("No order reference was given.")).toBeVisible();
  await page.getByRole("link", { name: /Back to home/ }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("REG-ERR-03 a broken review link says so", async ({ page }) => {
  await page.goto("/review/not-a-real-token");
  await expect(page.getByRole("heading", { name: "This link isn't working" })).toBeVisible();
});

test("REG-MAINT-01 maintenance page shows when visited directly", async ({ page }) => {
  await page.goto("/maintenance");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expectNoSidewaysScroll(page);
});
