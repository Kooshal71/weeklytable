// REG-API: server-side checks that don't depend on screen size (laptop run only)
import { test, expect } from "../support/fixtures";
import { sql } from "../support/db";

test.beforeEach(({ isMobile }) => test.skip(isMobile, "Server checks run once, in the laptop project"));

test("REG-API-01 the review-email job refuses calls without the secret", async ({ request }) => {
  expect((await request.post("/api/cron/review-requests")).status()).toBe(401);
  const wrong = await request.post("/api/cron/review-requests", { headers: { Authorization: "Bearer wrong" } });
  expect(wrong.status()).toBe(401);
});

test("REG-API-02 orders API rejects incomplete orders with a plain message", async ({ request }) => {
  const res = await request.post("/api/orders", { data: {} });
  expect(res.status()).toBe(400);
  expect((await res.json()).error).toBeTruthy();
});

test("REG-API-03 reviews API rejects an unknown link", async ({ request }) => {
  const res = await request.post("/api/reviews", { data: { token: "nope", ratings: [] } });
  expect(res.status()).toBeGreaterThanOrEqual(400);
  expect(res.status()).toBeLessThan(500);
});

test("REG-API-04 public status and top-reviews endpoints answer", async ({ request }) => {
  const status = await request.get("/api/site-status");
  expect(status.ok()).toBe(true);
  expect(typeof (await status.json()).maintenance).toBe("boolean");
  const top = await request.get("/api/reviews/top");
  expect(top.ok()).toBe(true);
});

test("REG-API-05 Admin APIs need a login", async ({ request }) => {
  const res = await request.get("/admin/orders", { maxRedirects: 0 });
  expect([302, 303, 307, 308]).toContain(res.status());
  expect(res.headers()["location"]).toContain("/admin/login");
});

test("REG-API-06 the server refuses postcodes outside the delivery area", async ({ request }) => {
  const [plan] = await sql<{ id: string }>(`select id from "Plan" where "isActive" order by "mealCount" limit 1`);
  const res = await request.post("/api/orders", {
    data: {
      planId: plan.id, paymentMethod: "cash",
      items: [{ dishId: "x", deliveryDate: "2030-01-01", deliveryTime: "18:00" }],
      contactName: "E2E Tester", contactPhone: "07911 000000", contactEmail: "e2e+api@example.test",
      addressLine1: "1 E2E Test Road", city: "Basildon", postcode: "SS14 1AA",
    },
  });
  expect(res.status()).toBe(400);
  expect((await res.json()).error).toContain("we don't deliver to SS14");
});
