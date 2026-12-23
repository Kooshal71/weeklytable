// REG-LOGIC: business rules checked directly, no browser (see docs/REGRESSION.md)
import { test, expect } from "@playwright/test";
import {
  firstOrderDiscountGbp,
  isFirstOrderOfferActive,
  isPlausiblePhone,
  normalizeAddress,
  normalizePhone,
} from "../../src/lib/promo";
import {
  CLOSED_DATES,
  getEligibleWindow,
  getNextEligibleDate,
  isClosureUpcoming,
  isDeliveryDateEligible,
} from "../../src/lib/cutoff";
import { formatGuaranteeWindow, formatTime12h, getDeliveryTimeSlots, isDeliveryTimeValid } from "../../src/lib/deliveryTime";
import { dueReviewEmailGroups, reviewEmailDueAt, wallTimeToDate } from "../../src/lib/reviews";
import { UK_POSTCODE_RE, isDeliverablePostcode, postcodeDistrict } from "../../src/lib/address";

const LONDON = "Europe/London";
const cfg = { leadDays: 1, cutoffTime: "18:00", timezone: LONDON };

test.describe("first-order discount", () => {
  test("REG-LOGIC-01 25% off, rounded to the penny", () => {
    expect(firstOrderDiscountGbp(1100)).toBe(275);
    expect(firstOrderDiscountGbp(3333)).toBe(833);
    expect(firstOrderDiscountGbp(0)).toBe(0);
  });

  test("REG-LOGIC-02 offer runs to the end of 28 February 2027, UK time", () => {
    expect(isFirstOrderOfferActive(new Date("2027-02-28T23:59:00Z"))).toBe(true);
    expect(isFirstOrderOfferActive(new Date("2027-03-01T00:00:00Z"))).toBe(false);
  });

  test("REG-LOGIC-03 phone numbers written differently match", () => {
    for (const raw of ["07911 123456", "+44 7911 123456", "0044 (0)7911-123456", "447911123456"]) {
      expect(normalizePhone(raw)).toBe("07911123456");
    }
    expect(isPlausiblePhone("0123")).toBe(false);
    expect(isPlausiblePhone("07911 123456")).toBe(true);
  });

  test("REG-LOGIC-04 the same house written differently is one household", () => {
    const key = normalizeAddress("10 High Street", null, "SS1 1AA");
    expect(normalizeAddress("10 high st.", "", "ss11aa")).toBe(key);
    expect(normalizeAddress("10, High Street", "Leigh-on-Sea", "SS1  1AA")).toBe(key);
  });

  test("REG-LOGIC-05 different flats and houses are different households", () => {
    const flat2 = normalizeAddress("Flat 2", "10 High Street", "SS1 1AA");
    expect(flat2).not.toBe(normalizeAddress("Flat 3", "10 High Street", "SS1 1AA"));
    expect(flat2).not.toBe(normalizeAddress("10 High Street", null, "SS1 1AA"));
    expect(normalizeAddress("12 High Street", null, "SS1 1AA")).not.toBe(normalizeAddress("10 High Street", null, "SS1 1AA"));
    expect(normalizeAddress("10 High Street", null, "SS1 1AB")).not.toBe(normalizeAddress("10 High Street", null, "SS1 1AA"));
  });

  test("REG-LOGIC-06 named houses with no number use the name", () => {
    expect(normalizeAddress("Rose Cottage", "Church Lane", "SS1 1AA")).toBe(normalizeAddress("rose cottage", "church lane", "ss1 1aa"));
    expect(normalizeAddress("Rose Cottage", null, "SS1 1AA")).not.toBe(normalizeAddress("Ivy Cottage", null, "SS1 1AA"));
  });
});

test.describe("ordering window", () => {
  test("REG-LOGIC-10 before the 6pm cut-off you can order for tomorrow", () => {
    expect(getNextEligibleDate(cfg, new Date("2027-01-11T17:59:00Z"))).toBe("2027-01-12");
  });

  test("REG-LOGIC-11 from 6pm the earliest day moves on by one", () => {
    expect(getNextEligibleDate(cfg, new Date("2027-01-11T18:00:00Z"))).toBe("2027-01-13");
  });

  test("REG-LOGIC-12 cut-off follows UK summer time", () => {
    // 17:30 UTC on 1 July is 18:30 in London, so after the cut-off.
    expect(getNextEligibleDate(cfg, new Date("2027-07-01T17:30:00Z"))).toBe("2027-07-03");
  });

  test("REG-LOGIC-13 the window is 7 days and skips closed days", () => {
    const window = getEligibleWindow(cfg, new Date("2026-12-22T10:00:00Z"));
    for (const closed of CLOSED_DATES) expect(window).not.toContain(closed);
    expect(window[0]).toBe("2026-12-23");
    expect(window).toContain("2026-12-26");
    expect(isDeliveryDateEligible("2026-12-24", cfg, new Date("2026-12-22T10:00:00Z"))).toBe(false);
    expect(getEligibleWindow(cfg, new Date("2027-01-11T10:00:00Z"))).toHaveLength(7);
  });

  test("REG-LOGIC-14 Christmas notice shows until 25 December, then disappears", () => {
    expect(isClosureUpcoming("2026-12-20")).toBe(true);
    expect(isClosureUpcoming("2026-12-25")).toBe(true);
    expect(isClosureUpcoming("2026-12-26")).toBe(false);
  });

  test("REG-LOGIC-15 delivery slots are every 30 minutes inside the window", () => {
    const window = { deliveryWindowStart: "16:00", deliveryWindowEnd: "22:00" };
    const slots = getDeliveryTimeSlots(window);
    expect(slots[0]).toBe("16:00");
    expect(slots.at(-1)).toBe("22:00");
    expect(slots).toHaveLength(13);
    expect(isDeliveryTimeValid("16:30", window)).toBe(true);
    expect(isDeliveryTimeValid("16:15", window)).toBe(false);
    expect(isDeliveryTimeValid("23:00", window)).toBe(false);
    expect(formatTime12h("16:00")).toBe("4:00 PM");
    expect(formatGuaranteeWindow("18:30")).toBe("6:30 PM – 7:30 PM");
  });

  test("REG-LOGIC-16 postcode shape check", () => {
    for (const ok of ["SS1 1AA", "ss11aa", "SW1A 1AA", "M1 1AE", "B33 8TH"]) expect(UK_POSTCODE_RE.test(ok)).toBe(true);
    for (const bad of ["SS1", "12345", "SS1 1A", ""]) expect(UK_POSTCODE_RE.test(bad)).toBe(false);
  });
});

test.describe("delivery area", () => {
  test("REG-LOGIC-17 we deliver to SS0-SS7 and SS9, matched on the whole district", () => {
    for (const ok of ["SS0 7AA", "SS1 2AB", "ss12ab", "SS2 6XX", "SS3 9QQ", "SS4 1AA", "SS5 4AA", "SS6 7AA", "SS7 1AA", "SS9 9ZZ"]) {
      expect(isDeliverablePostcode(ok), ok).toBe(true);
    }
    // SS11-SS17 start with "SS1" but are Wickford/Basildon; SS8 is Canvey Island.
    for (const no of ["SS11 7AA", "SS12 9AA", "SS13 1AA", "SS17 0AA", "SS8 0AA", "CM1 1AA", "E1 6AN"]) {
      expect(isDeliverablePostcode(no), no).toBe(false);
    }
    expect(postcodeDistrict("ss11 7aa")).toBe("SS11");
    expect(postcodeDistrict("SS17AA")).toBe("SS1");
  });
});

test.describe("review emails", () => {
  test("REG-LOGIC-20 wall-clock times convert correctly in winter, summer and clock-change days", () => {
    expect(wallTimeToDate("2027-01-15", "18:00", LONDON).toISOString()).toBe("2027-01-15T18:00:00.000Z");
    expect(wallTimeToDate("2027-07-15", "18:00", LONDON).toISOString()).toBe("2027-07-15T17:00:00.000Z");
    expect(wallTimeToDate("2027-03-28", "18:00", LONDON).toISOString()).toBe("2027-03-28T17:00:00.000Z");
    expect(wallTimeToDate("2027-10-31", "18:00", LONDON).toISOString()).toBe("2027-10-31T18:00:00.000Z");
  });

  test("REG-LOGIC-21 email is due 30 minutes after the 1-hour window ends", () => {
    // 18:00 slot -> window ends 19:00 -> email at 19:30 (winter, UTC = London).
    expect(reviewEmailDueAt("2027-01-15", "18:00", LONDON).toISOString()).toBe("2027-01-15T19:30:00.000Z");
  });

  test("REG-LOGIC-22 one email per order per day, after the latest meal that day", () => {
    const day = new Date("2027-01-15T00:00:00Z");
    const items = [
      { id: "a", orderId: "o1", deliveryDate: day, deliveryTime: "17:00" },
      { id: "b", orderId: "o1", deliveryDate: day, deliveryTime: "19:00" },
      { id: "c", orderId: "o2", deliveryDate: day, deliveryTime: "17:00" },
    ];
    const at = (iso: string) => new Date(iso).getTime();
    // 19:00 meal -> due 20:30. At 19:00 only order o2 (due 18:30) is ready.
    expect(dueReviewEmailGroups(items, LONDON, at("2027-01-15T19:00:00Z")).map((g) => g.orderId)).toEqual(["o2"]);
    const later = dueReviewEmailGroups(items, LONDON, at("2027-01-15T20:30:00Z"));
    expect(later.find((g) => g.orderId === "o1")?.items).toHaveLength(2);
    // More than 12 hours late: not sent at all.
    expect(dueReviewEmailGroups(items, LONDON, at("2027-01-16T09:00:00Z"))).toEqual([]);
  });
});
