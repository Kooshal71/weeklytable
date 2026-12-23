import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { normaliseEmail } from "@/lib/reviews";

// Turns "How was your dinner?" emails on or off for a customer's email
// address. The customer is identified the same way as elsewhere: the
// confirmation page's session id (Stripe session id, or a cash order's own
// id), or the private review token from the email.
async function findEmail(sessionId: unknown, token: unknown): Promise<string | null> {
  if (typeof token === "string" && token) {
    const order = await prisma.order.findUnique({ where: { reviewToken: token }, select: { contactEmail: true } });
    return order ? normaliseEmail(order.contactEmail) : null;
  }
  if (typeof sessionId === "string" && sessionId) {
    const order = await prisma.order.findFirst({
      where: {
        OR: [{ stripeCheckoutSessionId: sessionId }, { id: sessionId, paymentMethod: "cash" }],
      },
      select: { contactEmail: true },
    });
    return order ? normaliseEmail(order.contactEmail) : null;
  }
  return null;
}

export async function GET(req: NextRequest) {
  const email = await findEmail(req.nextUrl.searchParams.get("sessionId"), req.nextUrl.searchParams.get("token"));
  if (!email) return NextResponse.json({ error: "We couldn't find your order." }, { status: 404 });
  const optOut = await prisma.reviewEmailOptOut.findUnique({ where: { email } });
  return NextResponse.json({ enabled: !optOut });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const email = await findEmail(body.sessionId, body.token);
  if (!email) return NextResponse.json({ error: "We couldn't find your order." }, { status: 404 });
  if (typeof body.enabled !== "boolean") {
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 400 });
  }
  if (body.enabled) {
    await prisma.reviewEmailOptOut.deleteMany({ where: { email } });
  } else {
    await prisma.reviewEmailOptOut.upsert({ where: { email }, create: { email }, update: {} });
  }
  return NextResponse.json({ enabled: body.enabled });
}
