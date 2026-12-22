import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getDateWindow } from "@/lib/cutoff";
import {
  LIVE_ORDER_WHERE,
  REVIEW_LINK_DAYS,
  deliveryWindowEnd,
  isoDate,
} from "@/lib/reviews";
import ReviewForm, { type ReviewableMeal } from "./ReviewForm";

export const dynamic = "force-dynamic";

// Private, per-customer page: keep it out of search engines and don't leak
// the token to other sites through the Referer header.
export const metadata: Metadata = {
  title: "Rate your meal | Weekly Table",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

function Message({ title, body }: { title: string; body: string }) {
  return (
    <div className="mx-auto max-w-xl px-6 py-16 text-center">
      <h1 className="font-serif text-3xl font-medium text-espresso">{title}</h1>
      <p className="mt-3 text-espresso/80">{body}</p>
      <Link
        href="/"
        className="mt-6 inline-flex min-h-11 items-center rounded-full border border-card-border bg-white px-5 font-medium text-espresso"
      >
        Back to home
      </Link>
    </div>
  );
}

export default async function ReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ day?: string | string[] }>;
}) {
  const { token } = await params;
  const { day } = await searchParams;

  const order = await prisma.order.findFirst({
    where: { reviewToken: token, ...LIVE_ORDER_WHERE },
    select: {
      contactName: true,
      items: {
        orderBy: [{ deliveryDate: "asc" }, { deliveryTime: "asc" }],
        select: {
          id: true,
          dishNameSnapshot: true,
          deliveryDate: true,
          deliveryTime: true,
          dish: { select: { imageUrl: true } },
          review: {
            select: { rating: true, comment: true, displayName: true, area: true, consentToPublish: true },
          },
        },
      },
    },
  });

  if (!order) {
    return (
      <Message
        title="This link isn't working"
        body="It may have been copied incompletely. Try opening it again from your email, or call us and we'll help."
      />
    );
  }

  const config = await prisma.cutoffConfig.findUniqueOrThrow({ where: { id: "default" } });
  const today = getDateWindow(config.timezone, 1)[0];
  const lastDelivery = order.items.map((i) => isoDate(i.deliveryDate)).sort().at(-1) ?? today;
  const expires = isoDate(
    new Date(Date.parse(`${lastDelivery}T00:00:00.000Z`) + REVIEW_LINK_DAYS * 86400000),
  );
  if (today > expires) {
    return (
      <Message
        title="This link has expired"
        body="Thank you for ordering with us. We'd still love to hear from you: get in touch any time."
      />
    );
  }

  const now = Date.now();
  const meals: ReviewableMeal[] = order.items.map((item) => {
    const date = isoDate(item.deliveryDate);
    return {
      id: item.id,
      dishName: item.dishNameSnapshot,
      imageUrl: item.dish.imageUrl,
      deliveryDate: date,
      delivered: deliveryWindowEnd(date, item.deliveryTime, config.timezone).getTime() <= now,
      existing: item.review ? { rating: item.review.rating, comment: item.review.comment ?? "" } : null,
    };
  });
  const previous = order.items.find((i) => i.review)?.review ?? null;

  return (
    <ReviewForm
      token={token}
      firstName={order.contactName.split(" ")[0]}
      meals={meals}
      highlightDay={typeof day === "string" ? day : undefined}
      defaults={{
        displayName: previous?.displayName ?? order.contactName.split(" ")[0],
        area: previous?.area ?? "",
        consentToPublish: previous?.consentToPublish ?? false,
      }}
    />
  );
}
