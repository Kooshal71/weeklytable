import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { prisma } from "@/lib/prisma";
import { stripe } from "@/lib/stripe";
import { isDeliveryDateEligible, getWeekday } from "@/lib/cutoff";
import { isDeliveryTimeValid } from "@/lib/deliveryTime";
import { sendNewOrderAlert, sendOrderConfirmationEmail } from "@/lib/mail";
import { siteUrl } from "@/lib/siteUrl";
import { UK_POSTCODE_RE, isDeliverablePostcode, outsideDeliveryAreaMessage } from "@/lib/address";
import {
  FIRST_ORDER_DISCOUNT_PERCENT,
  firstOrderDiscountGbp,
  isFirstOrderOfferActive,
  isPlausiblePhone,
  normalizeAddress,
  normalizePhone,
} from "@/lib/promo";
import { addressHasOrdered, isUkMobileKey, phoneHasOrdered } from "@/lib/firstOrder";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const PAYMENT_METHODS = ["stripe", "cash"] as const;
type PaymentMethodInput = (typeof PAYMENT_METHODS)[number];
const MAX_NOTES_LENGTH = 1000;
// Stripe's product_data.name accepts up to 5000 characters (verified
// directly against the Checkout Sessions API) — the dish list is the
// operationally critical part, so notes get truncated first if the
// combined string would somehow exceed it.
const MAX_STRIPE_PRODUCT_NAME_LENGTH = 5000;

function badRequest(message: string) {
  return NextResponse.json({ error: message }, { status: 400 });
}

type OrderItemInput = { dishId: string; deliveryDate: string; deliveryTime: string };

function parseItems(value: unknown): OrderItemInput[] | null {
  if (!Array.isArray(value) || value.length === 0) return null;
  const items: OrderItemInput[] = [];
  for (const raw of value) {
    if (
      typeof raw !== "object" ||
      raw === null ||
      typeof (raw as Record<string, unknown>).dishId !== "string" ||
      typeof (raw as Record<string, unknown>).deliveryDate !== "string" ||
      typeof (raw as Record<string, unknown>).deliveryTime !== "string"
    ) {
      return null;
    }
    items.push({
      dishId: (raw as Record<string, unknown>).dishId as string,
      deliveryDate: (raw as Record<string, unknown>).deliveryDate as string,
      deliveryTime: (raw as Record<string, unknown>).deliveryTime as string,
    });
  }
  return items;
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return badRequest("Something went wrong sending your order. Please try again.");
  }

  if (typeof body !== "object" || body === null) {
    return badRequest("Something went wrong sending your order. Please try again.");
  }

  const {
    planId,
    items: rawItems,
    contactName,
    contactPhone,
    contactEmail,
    addressLine1,
    addressLine2: rawAddressLine2,
    city,
    postcode: rawPostcode,
    paymentMethod: rawPaymentMethod,
    notes: rawNotes,
    expectedTotalGbp,
  } = body as Record<string, unknown>;

  if (typeof planId !== "string" || planId.trim() === "") {
    return badRequest("Please choose a plan.");
  }
  const items = parseItems(rawItems);
  if (!items) {
    return badRequest("Please choose at least one meal.");
  }
  if (!items.every((item) => DATE_RE.test(item.deliveryDate))) {
    return badRequest("One of your delivery dates wasn't recognised. Please refresh the page and try again.");
  }
  if (!items.every((item) => TIME_RE.test(item.deliveryTime))) {
    return badRequest("One of your delivery times wasn't recognised. Please refresh the page and try again.");
  }
  if (typeof contactName !== "string" || contactName.trim() === "") {
    return badRequest("Please enter your name.");
  }
  if (typeof contactPhone !== "string" || !isPlausiblePhone(contactPhone)) {
    return badRequest("Please enter a valid phone number so our driver can reach you.");
  }
  const contactPhoneKey = normalizePhone(contactPhone);
  if (typeof contactEmail !== "string" || !EMAIL_RE.test(contactEmail)) {
    return badRequest("Please check your email address, for example name@example.com.");
  }
  if (typeof addressLine1 !== "string" || addressLine1.trim() === "") {
    return badRequest("Please enter the first line of your address.");
  }
  let addressLine2: string | null = null;
  if (rawAddressLine2 !== undefined && rawAddressLine2 !== null) {
    if (typeof rawAddressLine2 !== "string") {
      return badRequest("Please check the second line of your address.");
    }
    const trimmed = rawAddressLine2.trim();
    addressLine2 = trimmed === "" ? null : trimmed;
  }
  if (typeof city !== "string" || city.trim() === "") {
    return badRequest("Please enter your town or city.");
  }
  if (typeof rawPostcode !== "string" || !UK_POSTCODE_RE.test(rawPostcode.trim())) {
    return badRequest("Please enter a full UK postcode, for example SS1 1AA.");
  }
  if (!isDeliverablePostcode(rawPostcode)) {
    return badRequest(outsideDeliveryAreaMessage(rawPostcode));
  }
  const postcode = rawPostcode.trim().toUpperCase();
  if (
    typeof rawPaymentMethod !== "string" ||
    !PAYMENT_METHODS.includes(rawPaymentMethod as PaymentMethodInput)
  ) {
    return badRequest("Please choose card or cash payment.");
  }
  const paymentMethod = rawPaymentMethod as PaymentMethodInput;

  let notes: string | null = null;
  if (rawNotes !== undefined && rawNotes !== null) {
    if (typeof rawNotes !== "string") {
      return badRequest("Please check your notes.");
    }
    const trimmed = rawNotes.trim();
    if (trimmed.length > MAX_NOTES_LENGTH) {
      return badRequest(`Please keep your notes under ${MAX_NOTES_LENGTH} characters.`);
    }
    notes = trimmed === "" ? null : trimmed;
  }

  // --- Authoritative server-side checks. Nothing above this line is trusted. ---

  const cutoffConfig = await prisma.cutoffConfig.findUniqueOrThrow({
    where: { id: "default" },
  });
  const ineligibleDates = Array.from(
    new Set(items.map((i) => i.deliveryDate)),
  ).filter((date) => !isDeliveryDateEligible(date, cutoffConfig));
  if (ineligibleDates.length > 0) {
    return badRequest(
      "One or more selected delivery dates are no longer available — please refresh and choose again.",
    );
  }

  const invalidTimes = Array.from(
    new Set(items.map((i) => i.deliveryTime)),
  ).filter((time) => !isDeliveryTimeValid(time, cutoffConfig));
  if (invalidTimes.length > 0) {
    return badRequest(
      "One or more requested delivery times are outside our delivery hours — please refresh and choose again.",
    );
  }

  const plan = await prisma.plan.findUnique({ where: { id: planId } });
  if (!plan || !plan.isActive) {
    return badRequest("That plan is no longer available.");
  }
  if (plan.allowExtraMeals) {
    if (items.length < plan.mealCount) {
      return badRequest(
        `${plan.label} requires at least ${plan.mealCount} meal${plan.mealCount === 1 ? "" : "s"}.`,
      );
    }
  } else if (items.length !== plan.mealCount) {
    return badRequest(
      `${plan.label} requires exactly ${plan.mealCount} meal${plan.mealCount === 1 ? "" : "s"}.`,
    );
  }

  // Fixed plans charge the plan's own price regardless of item count
  // (already validated as exact above). Open-ended plans ("5+ meals")
  // charge per meal at the plan's own rate — never trust a client-supplied
  // total, this is the sole source of truth for what gets charged.
  const pricePerMealGbp = Math.round(plan.priceGbp / plan.mealCount);
  const fullPriceGbp = plan.allowExtraMeals
    ? pricePerMealGbp * items.length
    : plan.priceGbp;

  // First-order discount: one per household. Neither the delivery address
  // nor the phone number may have had it before, and the phone must be a
  // real-looking UK mobile (see src/lib/firstOrder.ts).
  const contactAddressKey = normalizeAddress(addressLine1, addressLine2, postcode);
  let discountGbp = 0;
  let noDiscountReason: "address_used" | "phone_used" | "not_uk_mobile" | null = null;
  if (isFirstOrderOfferActive()) {
    if (await addressHasOrdered(contactAddressKey)) noDiscountReason = "address_used";
    else if (await phoneHasOrdered(contactPhoneKey)) noDiscountReason = "phone_used";
    else if (!isUkMobileKey(contactPhoneKey)) noDiscountReason = "not_uk_mobile";
  }
  if (isFirstOrderOfferActive() && noDiscountReason === null) {
    discountGbp = firstOrderDiscountGbp(fullPriceGbp);
  }
  const totalPriceGbp = fullPriceGbp - discountGbp;

  // The order page shows a price before we know whether the discount
  // applies. If it showed something else, stop and tell the customer the
  // real total rather than charging an amount they didn't see.
  if (typeof expectedTotalGbp === "number" && expectedTotalGbp !== totalPriceGbp) {
    let error = `Your total is £${(totalPriceGbp / 100).toFixed(2)}. Press pay again to continue.`;
    const total = `£${(totalPriceGbp / 100).toFixed(2)}`;
    if (noDiscountReason === "address_used") {
      error = `The first-order discount is one per household, and this address has already used it, so your total is ${total}. Press pay again to continue.`;
    } else if (noDiscountReason === "phone_used") {
      error = `This mobile number has already used the first-order discount, so your total is ${total}. Press pay again to continue.`;
    } else if (noDiscountReason === "not_uk_mobile") {
      error = `The first-order discount needs a valid UK mobile number, so your total is ${total}. Check the number, or press pay again to continue at this price.`;
    }
    return NextResponse.json(
      { error, totalGbp: totalPriceGbp, discountGbp, noDiscountReason },
      { status: 409 },
    );
  }

  const uniqueDishIds = Array.from(new Set(items.map((i) => i.dishId)));
  const activeDishes = await prisma.dish.findMany({
    where: { id: { in: uniqueDishIds }, isActive: true },
    select: { id: true, name: true, availableDays: true },
  });
  const dishById = new Map(activeDishes.map((d) => [d.id, d]));
  if (activeDishes.length !== uniqueDishIds.length) {
    return badRequest("One or more selected dishes are no longer available.");
  }

  // Not every dish is made every day — re-check each item's own date
  // independently of whatever the client filtered client-side.
  const mismatched = items.filter((item) => {
    const dish = dishById.get(item.dishId)!;
    return !dish.availableDays.includes(getWeekday(item.deliveryDate));
  });
  if (mismatched.length > 0) {
    const names = Array.from(
      new Set(mismatched.map((i) => dishById.get(i.dishId)!.name)),
    );
    return badRequest(
      `${names.join(", ")} ${names.length === 1 ? "is" : "are"} not available for delivery on the selected day — please refresh and choose again.`,
    );
  }

  // --- Everything validated. Branch on payment method. ---

  if (paymentMethod === "cash") {
    // No Stripe interaction at all — the order sits "awaiting payment"
    // until an admin manually marks it paid once cash is collected (see
    // markOrderPaidCash in admin/orders/actions.ts, strictly gated to
    // paymentMethod: "cash"). This is the only other way an Order can
    // ever reach "paid" besides the Stripe webhook.
    const order = await prisma.order.create({
      data: {
        planId: plan.id,
        planLabelSnapshot: plan.label,
        planPriceGbpSnapshot: totalPriceGbp,
        discountGbp,
        contactName,
        contactPhone,
        contactPhoneKey,
        contactAddressKey,
        contactEmail,
        addressLine1,
        addressLine2,
        city,
        postcode,
        notes,
        paymentMethod: "cash",
        status: "pending_payment",
        items: {
          create: items.map((item) => ({
            dishId: item.dishId,
            dishNameSnapshot: dishById.get(item.dishId)!.name,
            deliveryDate: new Date(`${item.deliveryDate}T00:00:00.000Z`),
            deliveryTime: item.deliveryTime,
          })),
        },
      },
      include: { items: true },
    });

    await Promise.all([
      sendOrderConfirmationEmail(order),
      sendNewOrderAlert(order, `${siteUrl(req)}/admin/orders/${order.id}`),
    ]);

    return NextResponse.json({ orderId: order.id });
  }

  // --- paymentMethod === "stripe": create the Checkout Session first, so
  // we never write an Order row that doesn't correspond to a real session. ---

  const orderId = randomUUID();
  const origin = req.nextUrl.origin;

  // The line item is priced per-plan, not per-dish (no à la carte pricing),
  // so the chosen dishes would otherwise never appear anywhere on the
  // Stripe receipt. Stripe's receipt template only ever renders the line
  // item's name (verified against a real receipt page) — product_data's
  // own `description` field is stored but never shown — so the dish list
  // (and now notes) has to go in the name itself.
  const itemsSummary = [...items]
    .sort((a, b) => a.deliveryDate.localeCompare(b.deliveryDate))
    .map(
      (item) =>
        `${dishById.get(item.dishId)!.name} (${item.deliveryDate} at ${item.deliveryTime})`,
    )
    .join(", ");

  const discountLabel =
    discountGbp > 0
      ? ` (${FIRST_ORDER_DISCOUNT_PERCENT}% first-order discount, −£${(discountGbp / 100).toFixed(2)})`
      : "";
  const baseProductName = `${plan.label}${discountLabel} — ${itemsSummary}`;
  let productName = notes ? `${baseProductName} | Notes: ${notes}` : baseProductName;
  if (productName.length > MAX_STRIPE_PRODUCT_NAME_LENGTH) {
    const prefix = `${baseProductName} | Notes: `;
    const budget = MAX_STRIPE_PRODUCT_NAME_LENGTH - prefix.length - 1; // reserve 1 for "…"
    productName =
      notes && budget > 10
        ? `${prefix}${notes.slice(0, budget)}…`
        : baseProductName.slice(0, MAX_STRIPE_PRODUCT_NAME_LENGTH);
  }

  let session;
  try {
    session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [
        {
          price_data: {
            currency: "gbp",
            unit_amount: totalPriceGbp,
            product_data: { name: productName },
          },
          quantity: 1,
        },
      ],
      metadata: {
        orderId,
        mealCount: String(items.length),
      },
      customer_email: contactEmail,
      success_url: `${origin}/order-confirmed?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/order?checkout=cancelled`,
    });
  } catch (err) {
    console.error("Stripe Checkout session creation failed:", err);
    return NextResponse.json(
      { error: "Could not start checkout. Please try again." },
      { status: 502 },
    );
  }

  if (!session.url) {
    return NextResponse.json(
      { error: "Could not start checkout. Please try again." },
      { status: 502 },
    );
  }

  await prisma.order.create({
    data: {
      id: orderId,
      planId: plan.id,
      planLabelSnapshot: plan.label,
      planPriceGbpSnapshot: totalPriceGbp,
      discountGbp,
      contactName,
      contactPhone,
      contactPhoneKey,
      contactAddressKey,
      contactEmail,
      addressLine1,
      addressLine2,
      city,
      postcode,
      notes,
      paymentMethod: "stripe",
      status: "pending_payment",
      stripeCheckoutSessionId: session.id,
      items: {
        create: items.map((item) => ({
          dishId: item.dishId,
          dishNameSnapshot: dishById.get(item.dishId)!.name,
          deliveryDate: new Date(`${item.deliveryDate}T00:00:00.000Z`),
          deliveryTime: item.deliveryTime,
        })),
      },
    },
  });

  return NextResponse.json({ checkoutUrl: session.url });
}
