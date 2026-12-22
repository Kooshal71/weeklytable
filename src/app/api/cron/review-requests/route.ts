import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getDateWindow } from "@/lib/cutoff";
import { isMailConfigured, sendReviewRequestEmail } from "@/lib/mail";
import {
  LIVE_ORDER_WHERE,
  dueReviewEmailGroups,
  isoDate,
  newReviewToken,
  normaliseEmail,
} from "@/lib/reviews";

export const dynamic = "force-dynamic";

function authorised(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = req.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function siteUrl(req: NextRequest): string {
  return (process.env.SITE_URL ?? process.env.URL ?? req.nextUrl.origin).replace(/\/$/, "");
}

// Called every 15 minutes by netlify/functions/review-requests.mts.
// Sends one "How was your dinner?" email per order per delivery day, 30
// minutes after the latest guaranteed window that day has ended.
export async function POST(req: NextRequest) {
  if (!authorised(req)) {
    return NextResponse.json({ error: "Unauthorised." }, { status: 401 });
  }
  if (!isMailConfigured()) {
    return NextResponse.json({ sent: 0, skipped: "mail not configured" });
  }

  const config = await prisma.cutoffConfig.findUniqueOrThrow({ where: { id: "default" } });
  const today = getDateWindow(config.timezone, 1)[0];
  const yesterday = isoDate(new Date(Date.parse(`${today}T00:00:00.000Z`) - 86400000));

  const items = await prisma.orderItem.findMany({
    where: {
      reviewRequestedAt: null,
      deliveryDate: {
        gte: new Date(`${yesterday}T00:00:00.000Z`),
        lte: new Date(`${today}T00:00:00.000Z`),
      },
      order: LIVE_ORDER_WHERE,
    },
    select: {
      id: true,
      orderId: true,
      deliveryDate: true,
      deliveryTime: true,
      dishNameSnapshot: true,
    },
  });

  let sent = 0;
  let failed = 0;

  for (const group of dueReviewEmailGroups(items, config.timezone, Date.now())) {
    const date = group.date;
    const ids = group.items.map((i) => i.id);
    // Claim the meals first so two overlapping runs can't both email.
    const claimed = await prisma.orderItem.updateMany({
      where: { id: { in: ids }, reviewRequestedAt: null },
      data: { reviewRequestedAt: new Date() },
    });
    if (claimed.count !== ids.length) continue;

    const order = await prisma.order.findUniqueOrThrow({
      where: { id: group.orderId },
      select: { id: true, contactName: true, contactEmail: true, reviewToken: true },
    });
    // Customer turned review emails off: leave the meals marked as asked.
    const optedOut = await prisma.reviewEmailOptOut.findUnique({
      where: { email: normaliseEmail(order.contactEmail) },
    });
    if (optedOut) continue;

    let token = order.reviewToken;
    if (!token) {
      token = newReviewToken();
      await prisma.order.update({ where: { id: order.id }, data: { reviewToken: token } });
    }

    const ok = await sendReviewRequestEmail({
      contactName: order.contactName,
      contactEmail: order.contactEmail,
      dishNames: group.items.map((i) => i.dishNameSnapshot),
      reviewUrl: `${siteUrl(req)}/review/${token}?day=${date}`,
      stopUrl: `${siteUrl(req)}/review/${token}/stop`,
    });

    if (ok) {
      sent += 1;
    } else {
      failed += 1;
      // Let the next run try again.
      await prisma.orderItem.updateMany({
        where: { id: { in: ids } },
        data: { reviewRequestedAt: null },
      });
    }
  }

  return NextResponse.json({ sent, failed });
}
