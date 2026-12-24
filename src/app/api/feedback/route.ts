import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  MAX_COMMENT_LENGTH,
  MAX_DISH_SUGGESTION_LENGTH,
  cleanText,
  isRating,
} from "@/lib/reviews";

function bad(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

// "How easy was it to order?" from the confirmation page. Keyed by the
// same unguessable session id the confirmation page already uses (see
// api/orders/by-session): a Stripe Checkout session id, or a cash order's
// own id.
export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return bad("Something went wrong sending your feedback. Please try again.");
  }

  const sessionId = typeof body.sessionId === "string" ? body.sessionId : "";
  const order = sessionId
    ? await prisma.order.findFirst({
        where: {
          OR: [
            { stripeCheckoutSessionId: sessionId },
            { id: sessionId, paymentMethod: "cash" },
          ],
        },
        select: { id: true },
      })
    : null;
  if (!order) return bad("We couldn't find your order.", 404);

  const rating = body.rating;
  if (rating !== undefined && rating !== null && !isRating(rating)) {
    return bad("Please choose 1 to 5 stars.");
  }
  const comment = cleanText(body.comment, MAX_COMMENT_LENGTH);
  if (comment === undefined) return bad(`Please keep your comment under ${MAX_COMMENT_LENGTH} characters.`);
  const suggestion = cleanText(body.dishSuggestion, MAX_DISH_SUGGESTION_LENGTH);
  if (suggestion === undefined) return bad("Please keep your dish idea short.");
  if (!isRating(rating) && !suggestion) return bad("Please choose 1 to 5 stars.");

  await prisma.$transaction([
    ...(isRating(rating)
      ? [
          prisma.orderingFeedback.upsert({
            where: { orderId: order.id },
            create: { orderId: order.id, rating, comment },
            update: { rating, comment },
          }),
        ]
      : []),
    ...(suggestion
      ? [prisma.dishSuggestion.create({ data: { orderId: order.id, dishName: suggestion } })]
      : []),
  ]);

  return NextResponse.json({ ok: true });
}
