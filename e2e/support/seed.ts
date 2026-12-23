// Creates orders directly in the database for tests that need an order in a
// state the website can't produce on demand (for example "delivered
// yesterday"). All of them use the made-up E2E details.
import { randomBytes, randomUUID } from "node:crypto";
import { sql } from "./db";
import { testHousehold } from "./data";

/** "YYYY-MM-DD" in UK time, `offset` days from today. */
export function ukDate(offset: number) {
  const d = new Date(Date.now() + offset * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(d);
}

/** An order with `meals` dishes delivered on `date` (default yesterday), with a review link. */
export async function seedDeliveredOrder({ meals = 3, date = ukDate(-1), status = "fulfilled" } = {}) {
  const h = testHousehold();
  const [plan] = await sql<{ id: string; label: string }>(`select id, label from "Plan" order by "mealCount" limit 1`);
  const dishes = await sql<{ id: string; name: string }>(
    `select id, name from "Dish" where "isActive" order by name limit $1`,
    [meals],
  );
  const id = randomUUID();
  const token = randomBytes(24).toString("base64url");
  await sql(
    `insert into "Order"(id, "planId", "planLabelSnapshot", "planPriceGbpSnapshot", "contactName", "contactPhone",
       "contactPhoneKey", "contactAddressKey", "contactEmail", "addressLine1", city, postcode, status,
       "updatedAt", "paymentMethod", "reviewToken")
     values ($1, $2, $3, 1100, $4, $5, $6, $7, $8, $9, $10, $11, $12::"OrderStatus", now(), 'cash', $13)`,
    [id, plan.id, plan.label, h.name, h.phone, h.phone.replace(/\D/g, ""), `E2E|${id}`, h.email, h.addressLine1, h.city, h.postcode, status, token],
  );
  for (const d of dishes) {
    await sql(
      `insert into "OrderItem"(id, "orderId", "dishId", "dishNameSnapshot", "deliveryDate", "deliveryTime", fulfilled)
       values (gen_random_uuid()::text, $1, $2, $3, $4::date, '18:00', $5)`,
      [id, d.id, d.name, date, status === "fulfilled"],
    );
  }
  return { id, token, email: h.email, dishes: dishes.map((d) => d.name) };
}
