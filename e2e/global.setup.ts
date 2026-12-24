// Creates three throwaway Admin logins (owner, kitchen, delivery) with
// passwords generated for this run only, then signs each in through the real
// login page and saves the session for the Admin tests.
import { test as setup, expect } from "@playwright/test";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { sql } from "./support/db";
import { ADMIN, authFile, type AdminRole } from "./support/data";

for (const role of Object.keys(ADMIN) as AdminRole[]) {
  setup(`sign in as ${role}`, async ({ page }) => {
    const { email } = ADMIN[role];
    const password = randomBytes(18).toString("base64url");
    const hash = await bcrypt.hash(password, 10);
    await sql(
      `insert into "AdminUser"(id, email, "passwordHash", role, "isActive", "createdAt")
       values (gen_random_uuid()::text, $1, $2, $3::"AdminRole", true, now())
       on conflict (email) do update set "passwordHash" = excluded."passwordHash", role = excluded.role, "isActive" = true`,
      [email, hash, role],
    );
    await page.goto("/admin/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(role === "delivery" ? /\/admin\/orders\/upcoming/ : /\/admin\/orders/);
    await page.context().storageState({ path: authFile(role) });
  });
}
