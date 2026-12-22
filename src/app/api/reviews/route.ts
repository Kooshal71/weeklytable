import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getDateWindow } from "@/lib/cutoff";
import {
  LIVE_ORDER_WHERE,
  MAX_AREA_LENGTH,
  MAX_COMMENT_LENGTH,
  MAX_DISH_SUGGESTION_LENGTH,
  MAX_NAME_LENGTH,
  REVIEW_LINK_DAYS,
  cleanText,
  deliveryWindowEnd,
  isRating,
  isoDate,
} from "@/lib/reviews";

function bad(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

// Saves food reviews from /review/<token>. The token is the only key: it is
// random, private to the customer's email, and expires REVIEW_LINK_DAYS
// after the order's last delivery.
export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return bad("Something went wrong sending your review. Please try again.");
  }

  const token = typeof body.token === "string" ? body.token : "";
  if (!token) return bad("This review link isn't valid.", 404);

  const order = await prisma.order.findFirst({
    where: { reviewToken: token, ...LIVE_ORDER_WHERE },
    select: {
      id: true,
      items: { select: { id: true, dishId: true, dishNameSnapshot: true, deliveryDate: true, deliveryTime: true } },
    },
  });
  if (!order) return bad("This review link isn't valid.", 404);

  const config = await prisma.cutoffConfig.findUniqueOrThrow({ where: { id: "default" } });
  const today = getDateWindow(config.timezone, 1)[0];
  const lastDelivery = order.items.map((i) => isoDate(i.deliveryDate)).sort().at(-1) ?? today;
  const expires = isoDate(new Date(Date.parse(`${lastDelivery}T00:00:00.000Z`) + REVIEW_LINK_DAYS * 86400000));
  if (today > expires) return bad("This review link has expired. Thank you for ordering with us.", 410);

  const displayName = cleanText(body.displayName, MAX_NAME_LENGTH);
  if (!displayName) return bad("Please enter your first name.");
  const area = cleanText(body.area, MAX_AREA_LENGTH);
  if (area === undefined) return bad("Please keep your area short, for example Leigh-on-Sea.");
  const consent = body.consentToPublish === true;

  const suggestion = cleanText(body.dishSuggestion, MAX_DISH_SUGGESTION_LENGTH);
  if (suggestion === undefined) return bad("Please keep your dish idea short.");

  if (!Array.isArray(body.reviews)) return bad("Please rate at least one meal.");
  const now = Date.now();
  const byId = new Map(order.items.map((i) => [i.id, i]));
  const reviews: { itemId: string; rating: number; comment: string | null }[] = [];
  for (const raw of body.reviews as Record<string, unknown>[]) {
    const item = byId.get(String(raw?.orderItemId ?? ""));
    if (!item) return bad("One of these meals isn't part of your order.");
    const delivered =
      deliveryWindowEnd(isoDate(item.deliveryDate), item.deliveryTime, config.timezone).getTime() <= now;
    if (!delivered) return bad("You can rate a meal once it has been delivered.");
    if (!isRating(raw.rating)) return bad("Please choose 1 to 5 stars for each meal you rate.");
    const comment = cleanText(raw.comment, MAX_COMMENT_LENGTH);
    if (comment === undefined) return bad(`Please keep each comment under ${MAX_COMMENT_LENGTH} characters.`);
    reviews.push({ itemId: item.id, rating: raw.rating, comment });
  }
  if (reviews.length === 0 && !suggestion) return bad("Please rate at least one meal.");

  await prisma.$transaction([
    ...reviews.map((r) => {
      const item = byId.get(r.itemId)!;
      const fields = {
        rating: r.rating,
        comment: r.comment,
        displayName,
        area,
        consentToPublish: consent,
        // Any change goes back to the owner for approval.
        status: "pending" as const,
      };
      return prisma.foodReview.upsert({
        where: { orderItemId: item.id },
        create: {
          ...fields,
          orderItemId: item.id,
          orderId: order.id,
          dishId: item.dishId,
          dishNameSnapshot: item.dishNameSnapshot,
        },
        update: fields,
      });
    }),
    ...(suggestion
      ? [prisma.dishSuggestion.create({ data: { orderId: order.id, dishName: suggestion } })]
      : []),
  ]);

  return NextResponse.json({ ok: true });
}
