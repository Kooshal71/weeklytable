// Removes everything the tests created: test orders (and their reviews and
// feedback), test dishes and plans, dish ideas, opt-outs and test admins.
// Also makes sure maintenance mode is off.
import { test as teardown } from "@playwright/test";
import { sql } from "./support/db";

teardown("clean up test data", async () => {
  await sql(`delete from "DishSuggestion" where "dishName" like 'E2E%'`);
  await sql(`delete from "Order" where "contactEmail" like '%@example.test'`);
  await sql(`delete from "ReviewEmailOptOut" where email like '%@example.test'`);
  await sql(`delete from "Dish" where name like 'E2E %' and id not in (select "dishId" from "OrderItem")`);
  await sql(`delete from "Plan" where label like 'E2E %' and id not in (select "planId" from "Order")`);
  await sql(`delete from "AdminUser" where email like 'e2e-%@example.test'`);
  await sql(`update "SiteSetting" set "maintenanceMode" = false where "maintenanceMode" = true`);
});
