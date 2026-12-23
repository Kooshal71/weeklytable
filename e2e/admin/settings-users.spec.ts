// REG-ADM-SET: settings, maintenance mode and admin users
import { test, expect } from "../support/fixtures";
import { authFile, rand } from "../support/data";
import { sql } from "../support/db";
import { randomBytes } from "node:crypto";

test.use({ storageState: authFile("owner") });

test("REG-ADM-30 delivery settings show the current values", async ({ page }) => {
  const [cfg] = await sql<{ leadDays: number; cutoffTime: string }>(`select "leadDays", "cutoffTime" from "CutoffConfig" limit 1`);
  await page.goto("/admin/settings");
  await expect(page.locator("input[name=leadDays]")).toHaveValue(String(cfg.leadDays));
  await expect(page.locator("input[name=cutoffTime]")).toHaveValue(cfg.cutoffTime);
  await expect(page.locator("input[name=deliveryWindowStart]")).not.toHaveValue("");
});

test("REG-ADM-31 maintenance mode closes the public site and reopens it", async ({ page, browser }) => {
  const visitor = await browser.newContext();
  const v = await visitor.newPage();
  try {
    await page.goto("/admin/settings");
    await page.getByRole("button", { name: "Turn maintenance ON" }).click();
    await expect(page.getByRole("button", { name: "Turn maintenance OFF" })).toBeVisible();
    // The site checks the setting every few seconds.
    await expect(async () => {
      await v.goto("/menu");
      expect(v.url()).toMatch(/\/maintenance$/);
    }).toPass({ timeout: 30_000 });
    // Admin stays reachable during maintenance.
    await page.goto("/admin/settings");
    await page.getByRole("button", { name: "Turn maintenance OFF" }).click();
    await expect(page.getByRole("button", { name: "Turn maintenance ON" })).toBeVisible();
    await expect(async () => {
      await v.goto("/menu");
      expect(v.url()).toMatch(/\/menu$/);
    }).toPass({ timeout: 30_000 });
  } finally {
    await sql(`update "SiteSetting" set "maintenanceMode" = false`);
    await visitor.close();
  }
});

test("REG-ADM-32 owner adds a kitchen user, then deactivates them", async ({ page, isMobile }) => {
  test.fixme(isMobile, "Known issue F2: the Admin users table is wider than a phone, so Deactivate is cut off");
  const email = `e2e-new-${rand(6)}@example.test`;
  await page.goto("/admin/users");
  const form = page.locator("form").filter({ has: page.getByRole("button", { name: "Create" }) });
  await form.getByLabel("Email").fill(email);
  await form.getByLabel("Password").fill(randomBytes(18).toString("base64url"));
  await form.getByLabel("Role").selectOption("kitchen");
  await form.getByRole("button", { name: "Create" }).click();
  const row = page.getByRole("row").filter({ hasText: email });
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: "Deactivate" }).click();
  await expect(row.getByRole("button", { name: "Reactivate" })).toBeVisible();
  const [u] = await sql<{ isActive: boolean; role: string }>(`select "isActive", role from "AdminUser" where email = $1`, [email]);
  expect(u).toEqual({ isActive: false, role: "kitchen" });
});
