// REG-ADM-ORDERS: orders list, order page actions and the driver screen
import { test, expect, expectNoSidewaysScroll } from "../support/fixtures";
import { authFile } from "../support/data";
import { seedDeliveredOrder, ukDate } from "../support/seed";
import { sql } from "../support/db";

const status = async (id: string) =>
  (await sql<{ status: string }>(`select status from "Order" where id = $1`, [id]))[0].status;

test.describe("owner", () => {
  test.use({ storageState: authFile("owner") });

  test("REG-ADM-10 orders list shows a new order and opens it", async ({ page }) => {
    const order = await seedDeliveredOrder({ meals: 1, date: ukDate(1), status: "pending_payment" });
    await page.goto("/admin/orders");
    await expect(page.getByRole("columnheader", { name: "Status" })).toBeVisible();
    await page.goto(`/admin/orders/${order.id}`);
    await expect(page.getByText(order.email).first()).toBeVisible();
    await expectNoSidewaysScroll(page);
  });

  test("REG-ADM-11 cash order: mark paid, then cancel", async ({ page }) => {
    const order = await seedDeliveredOrder({ meals: 1, date: ukDate(1), status: "pending_payment" });
    await page.goto(`/admin/orders/${order.id}`);
    await page.getByRole("button", { name: "Mark paid (cash received)" }).click();
    await expect.poll(() => status(order.id)).toBe("paid");
    await expect(page.getByRole("button", { name: "Mark paid (cash received)" })).toHaveCount(0);
    await page.getByRole("button", { name: "Cancel order" }).click();
    await expect.poll(() => status(order.id)).toBe("cancelled");
  });

  test("REG-ADM-12 driver card has call, maps and mark delivered (phone)", async ({ page, isMobile }) => {
    test.skip(!isMobile, "Cards are the phone layout; laptops get a printable table (REG-ADM-14)");
    const order = await seedDeliveredOrder({ meals: 1, date: ukDate(1), status: "paid" });
    const [o] = await sql<{ contactPhone: string; addressLine1: string }>(`select "contactPhone", "addressLine1" from "Order" where id = $1`, [order.id]);
    await page.goto("/admin/orders/upcoming");
    const call = page.getByRole("link", { name: `Call ${o.contactPhone}` });
    await expect(call).toHaveAttribute("href", /^tel:/);
    const card = page.locator("li, article, div").filter({ has: call }).filter({ has: page.getByRole("button", { name: /delivered/ }) }).last();
    await expect(card.getByRole("link", { name: "Open in Maps" })).toHaveAttribute("href", /google\.com\/maps|maps\.apple|maps/);
    await card.getByRole("button", { name: "Mark delivered" }).click();
    await expect(card.getByRole("button", { name: "Undo delivered" })).toBeVisible();
    await card.getByRole("button", { name: "Undo delivered" }).click();
    await expect(card.getByRole("button", { name: "Mark delivered" })).toBeVisible();
    await expectNoSidewaysScroll(page);
  });
});

test.describe("owner, laptop", () => {
  test.use({ storageState: authFile("owner") });
  test("REG-ADM-14 upcoming deliveries table lists the order (laptop)", async ({ page, isMobile }) => {
    test.skip(isMobile, "The table is the laptop and print layout");
    const order = await seedDeliveredOrder({ meals: 1, date: ukDate(1), status: "paid" });
    const [o] = await sql<{ contactPhone: string }>(`select "contactPhone" from "Order" where id = $1`, [order.id]);
    await page.goto("/admin/orders/upcoming");
    const row = page.getByRole("row").filter({ hasText: o.contactPhone });
    await expect(row).toContainText(order.dishes[0]);
    await expect(row).toContainText("E2E Test Road");
  });
});

test.describe("delivery", () => {
  test.use({ storageState: authFile("delivery") });
  test("REG-ADM-13 drivers see the delivery card but can't change orders (phone)", async ({ page, isMobile }) => {
    test.skip(!isMobile, "Cards are the phone layout");
    const order = await seedDeliveredOrder({ meals: 1, date: ukDate(1), status: "paid" });
    const [o] = await sql<{ contactPhone: string }>(`select "contactPhone" from "Order" where id = $1`, [order.id]);
    await page.goto("/admin/orders/upcoming");
    await expect(page.getByRole("link", { name: `Call ${o.contactPhone}` })).toBeVisible();
    await expect(page.getByRole("button", { name: "Mark delivered" })).toHaveCount(0);
    await expectNoSidewaysScroll(page);
  });
});
