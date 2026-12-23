// REG-ADM-ACCESS: signing in and what each role can open (see docs/REGRESSION.md)
import { test, expect, expectNoSidewaysScroll } from "../support/fixtures";
import { authFile } from "../support/data";

const OWNER_ONLY = ["/admin/dishes", "/admin/plans", "/admin/feedback", "/admin/settings", "/admin/users", "/admin/dishes/new", "/admin/plans/new"];

test("REG-ADM-01 signed-out visitors are sent to the login page", async ({ page }) => {
  for (const path of ["/admin", "/admin/orders", "/admin/settings"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/admin\/login/);
  }
  await expect(page.getByRole("heading", { name: "Admin login" })).toBeVisible();
  await expectNoSidewaysScroll(page);
});

test("REG-ADM-02 a wrong password is refused with a message", async ({ page }) => {
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill("e2e-owner@example.test");
  await page.getByLabel("Password").fill("definitely-not-the-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Invalid email or password.")).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/login/);
});

test.describe("owner", () => {
  test.use({ storageState: authFile("owner") });
  test("REG-ADM-03 owner sees every Admin section and each page loads", async ({ page }) => {
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin\/orders$/);
    const nav = page.getByRole("navigation");
    for (const label of ["Orders", "Upcoming deliveries", "Dishes", "Plans", "Feedback", "Settings", "Admin users"]) {
      await expect(nav.getByRole("link", { name: label, exact: true })).toBeVisible();
    }
    for (const [path, heading] of [
      ["/admin/orders", "Orders"],
      ["/admin/orders/upcoming", "Upcoming deliveries"],
      ["/admin/dishes", "Dishes"],
      ["/admin/dishes/new", "Add a dish"],
      ["/admin/plans", "Plans"],
      ["/admin/plans/new", "Add a plan"],
      ["/admin/feedback", "Feedback"],
      ["/admin/settings", "Order & delivery settings"],
      ["/admin/users", "Admin users"],
    ]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: heading }).first()).toBeVisible();
    }
  });

  // Known issue F2: these tables are wider than a phone. test.fail() keeps the
  // pack green and will flag "unexpectedly passed" once they're fixed.
  const WIDE_ON_PHONES = ["/admin/orders", "/admin/dishes", "/admin/users"];
  for (const path of ["/admin/orders", "/admin/orders/upcoming", "/admin/dishes", "/admin/dishes/new", "/admin/plans", "/admin/plans/new", "/admin/feedback", "/admin/settings", "/admin/users"]) {
    test(`REG-ADM-08 ${path} fits the screen`, async ({ page, isMobile }) => {
      test.fail(isMobile && WIDE_ON_PHONES.includes(path), "Known issue F2: table wider than a phone");
      await page.goto(path);
      await expectNoSidewaysScroll(page);
    });
  }
});

test.describe("kitchen", () => {
  test.use({ storageState: authFile("kitchen") });
  test("REG-ADM-04 kitchen staff get orders and deliveries only", async ({ page }) => {
    await page.goto("/admin/orders");
    await expect(page.getByRole("heading", { name: "Orders" })).toBeVisible();
    await expect(page.getByRole("navigation").getByRole("link", { name: "Settings" })).toHaveCount(0);
    for (const path of OWNER_ONLY) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/admin\/orders$/);
    }
  });
});

test.describe("delivery", () => {
  test.use({ storageState: authFile("delivery") });
  test("REG-ADM-05 drivers only get upcoming deliveries", async ({ page }) => {
    for (const path of ["/admin", "/admin/orders", ...OWNER_ONLY]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/admin\/orders\/upcoming$/);
    }
    await expect(page.getByRole("navigation").getByRole("link", { name: "Orders", exact: true })).toHaveCount(0);
  });
});

test("REG-ADM-06 logging out ends the session", async ({ browser }) => {
  // A fresh sign-in, so the saved sessions used by other tests stay valid.
  const ctx = await browser.newContext({ storageState: authFile("kitchen") });
  const page = await ctx.newPage();
  await page.goto("/admin/orders");
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/admin\/login/);
  await ctx.close();
});

test("REG-ADM-07 a deactivated staff member sees the login page", async ({ browser }) => {
  test.fail(true, "Known issue F1: endless redirect between /admin and /admin/login");
  const { sql } = await import("../support/db");
  const bcrypt = (await import("bcryptjs")).default;
  const email = `e2e-gone-${Date.now()}@example.test`;
  const password = Math.random().toString(36).slice(2) + "Aa1!";
  await sql(`insert into "AdminUser"(id, email, "passwordHash", role, "isActive", "createdAt") values (gen_random_uuid()::text, $1, $2, 'kitchen', true, now())`, [email, await bcrypt.hash(password, 10)]);
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/admin\/orders/);
  await sql(`update "AdminUser" set "isActive" = false where email = $1`, [email]);
  await page.goto("/admin/orders");
  await expect(page).toHaveURL(/\/admin\/login/);
  await ctx.close();
});
