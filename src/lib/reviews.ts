// Shared rules for customer feedback and food reviews.
//
// Two moments:
// 1. Right after checkout, the confirmation page asks how easy ordering
//    was (OrderingFeedback). Internal only.
// 2. 30 minutes after a meal's guaranteed delivery window ends, one email
//    per order per delivery day asks how the food was (FoodReview). Reviews
//    only reach the site's review strip once the customer has ticked the
//    consent box AND the owner has approved them in Admin > Feedback.

import { randomBytes } from "node:crypto";
import { DELIVERY_GUARANTEE_MINUTES } from "@/lib/deliveryTime";

/** Minutes after the guaranteed window ends before the review email goes. */
export const REVIEW_EMAIL_DELAY_MINUTES = 30;

/** Meals with no requested time (historical orders) count as this time. */
const FALLBACK_DELIVERY_TIME = "22:00";

/** A review link keeps working this many days after the last delivery. */
export const REVIEW_LINK_DAYS = 14;

/** The review strip stays hidden until at least this many reviews exist. */
export const MIN_REVIEWS_FOR_STRIP = 3;

export const MAX_COMMENT_LENGTH = 600;
export const MAX_NAME_LENGTH = 40;
export const MAX_DISH_SUGGESTION_LENGTH = 80;

export function newReviewToken(): string {
  return randomBytes(24).toString("base64url");
}

/** UTC offset (in minutes) of `timezone` at the given instant. */
function offsetMinutes(at: Date, timezone: string): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(at)
      .map((p) => [p.type, p.value]),
  );
  const asUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second),
  );
  return Math.round((asUtc - at.getTime()) / 60000);
}

/** The instant a local wall-clock time ("YYYY-MM-DD", "HH:MM") happens in
 * `timezone` (handles BST/GMT). */
export function wallTimeToDate(date: string, time: string, timezone: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const first = guess - offsetMinutes(new Date(guess), timezone) * 60000;
  // Second pass settles the rare case where the guess sat across a DST switch.
  return new Date(guess - offsetMinutes(new Date(first), timezone) * 60000);
}

/** When the guaranteed window for a meal ends. */
export function deliveryWindowEnd(
  deliveryDate: string,
  deliveryTime: string | null,
  timezone: string,
): Date {
  const start = wallTimeToDate(deliveryDate, deliveryTime ?? FALLBACK_DELIVERY_TIME, timezone);
  return new Date(start.getTime() + DELIVERY_GUARANTEE_MINUTES * 60000);
}

/** When the "How was your dinner?" email for a meal is due. */
export function reviewEmailDueAt(
  deliveryDate: string,
  deliveryTime: string | null,
  timezone: string,
): Date {
  const end = deliveryWindowEnd(deliveryDate, deliveryTime, timezone);
  return new Date(end.getTime() + REVIEW_EMAIL_DELAY_MINUTES * 60000);
}

export function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

// Emails due more than this long ago are skipped, so turning the feature
// on (or a long outage) never emails people about old dinners.
export const MAX_REVIEW_EMAIL_LATENESS_MS = 12 * 60 * 60 * 1000;

type ItemForEmail = { id: string; orderId: string; deliveryDate: Date; deliveryTime: string | null };

/** Groups meals into one email per order per delivery day, and returns the
 * groups whose email is due now: 30 minutes after the latest guaranteed
 * window that day has ended, and not more than 12 hours late. */
export function dueReviewEmailGroups<T extends ItemForEmail>(
  items: T[],
  timezone: string,
  now: number,
): { orderId: string; date: string; items: T[] }[] {
  const groups = new Map<string, { orderId: string; date: string; items: T[] }>();
  for (const item of items) {
    const date = isoDate(item.deliveryDate);
    const key = `${item.orderId}|${date}`;
    const group = groups.get(key) ?? { orderId: item.orderId, date, items: [] };
    group.items.push(item);
    groups.set(key, group);
  }
  return [...groups.values()].filter((group) => {
    const dueAt = Math.max(
      ...group.items.map((i) => reviewEmailDueAt(group.date, i.deliveryTime, timezone).getTime()),
    );
    return dueAt <= now && now - dueAt <= MAX_REVIEW_EMAIL_LATENESS_MS;
  });
}

/** Orders that really happened: not cancelled, and not an abandoned card
 * checkout. Use as a Prisma `where` on Order. */
export const LIVE_ORDER_WHERE = {
  status: { not: "cancelled" as const },
  NOT: { status: "pending_payment" as const, paymentMethod: "stripe" as const },
};

/** Trim a free-text field, or null when empty. Returns undefined when it is
 * not a string or is too long, so callers can reject it. */
export function cleanText(value: unknown, max: number): string | null | undefined {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim().replace(/\s+/g, " ");
  if (trimmed.length > max) return undefined;
  return trimmed === "" ? null : trimmed;
}

/** Key for ReviewEmailOptOut. */
export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isRating(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 5;
}
