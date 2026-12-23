// Made-up test data. Every record the tests create is marked with E2E so
// cleanup can find it. Never put real names, numbers or addresses here.
import { randomBytes } from "node:crypto";

export const E2E_EMAIL_DOMAIN = "example.test";
export const ADMIN = {
  owner: { email: `e2e-owner@${E2E_EMAIL_DOMAIN}`, role: "owner" },
  kitchen: { email: `e2e-kitchen@${E2E_EMAIL_DOMAIN}`, role: "kitchen" },
  delivery: { email: `e2e-delivery@${E2E_EMAIL_DOMAIN}`, role: "delivery" },
} as const;
export type AdminRole = keyof typeof ADMIN;
export const authFile = (role: AdminRole) => `e2e/.auth/${role}.json`;

export const rand = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join("");

/** A made-up UK mobile in the 07911 range (passes the mobile check). */
export const testMobile = () => `07911 ${rand(6)}`;

/** A new household: a street number no other test has used. */
export function testHousehold() {
  return {
    name: "E2E Tester",
    phone: testMobile(),
    email: `e2e+${randomBytes(4).toString("hex")}@${E2E_EMAIL_DOMAIN}`,
    addressLine1: `${rand(5)} E2E Test Road`,
    city: "Southend-on-Sea",
    postcode: "SS9 9ZZ",
  };
}
export type Household = ReturnType<typeof testHousehold>;
