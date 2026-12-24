// First-order discount: a percentage off a customer's first order, limited
// to one per household: an address that has had it can't have it again,
// even from a different phone, and nor can a phone number at a new address.
// (The owner chose this; the wording below says so up front.) Pure helpers only — safe to import from client
// components. The authoritative eligibility check is in api/orders/route.ts.

export const FIRST_ORDER_DISCOUNT_PERCENT = 25;

// Last day the offer can be used, inclusive, in UK time (YYYY-MM-DD).
export const FIRST_ORDER_OFFER_LAST_DAY = "2027-02-28";

export const FIRST_ORDER_OFFER_TERMS =
  "25% off your first order. One per household: each address and each mobile number can use it once. Ends 28 February 2027.";

function londonDate(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function isFirstOrderOfferActive(now: Date = new Date()): boolean {
  return londonDate(now) <= FIRST_ORDER_OFFER_LAST_DAY;
}

// Amounts are in pence.
export function firstOrderDiscountGbp(totalGbp: number): number {
  return Math.round((totalGbp * FIRST_ORDER_DISCOUNT_PERCENT) / 100);
}

// Canonical form of a phone number, so "07700 900123", "+44 7700 900123"
// and "0044 (0)7700-900123" all compare equal. UK numbers come out in
// national format (leading 0); anything else is kept as its digits.
// Must stay in step with the backfill in the add_first_order_discount
// migration.
export function normalizePhone(raw: string): string {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("0044")) digits = digits.slice(2);
  if (digits.startsWith("44") && digits.length >= 12) {
    digits = "0" + digits.slice(2).replace(/^0+/, "");
  }
  return digits;
}

export function isPlausiblePhone(raw: string): boolean {
  const digits = normalizePhone(raw);
  return digits.length >= 10 && digits.length <= 15;
}

// Canonical form of a delivery address, so "10 High Street" and "10 high
// st." at the same postcode match, while "Flat 2, 10 High St" and "Flat 3,
// 10 High St" don't. It's the postcode plus every house/flat number in the
// address lines (e.g. "SS11AA|2-10"); addresses with no numbers at all
// ("Rose Cottage") use their letters instead. Must stay in step with the
// backfill in the add_first_order_discount migration.
export function normalizeAddress(addressLine1: string, addressLine2: string | null | undefined, postcode: string): string {
  const pc = postcode.replace(/\s+/g, "").toUpperCase();
  const lines = `${addressLine1} ${addressLine2 ?? ""}`.toLowerCase();
  const numbers = (lines.match(/\d+[a-z]?\b/g) ?? []).sort();
  if (numbers.length > 0) return `${pc}|${numbers.join("-")}`;
  return `${pc}|${lines.replace(/[^a-z]/g, "")}`;
}
