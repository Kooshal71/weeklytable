import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { MIN_REVIEWS_FOR_STRIP } from "@/lib/reviews";

// Public data for the review strip (src/components/reviews/ReviewStrip.tsx):
// only reviews the customer agreed to publish AND the owner approved, with
// a comment. The average covers every food rating received, published or
// not, so the headline number is never cherry-picked.
export async function GET() {
  const [reviews, all] = await Promise.all([
    prisma.foodReview.findMany({
      where: { status: "approved", consentToPublish: true, comment: { not: null } },
      orderBy: [{ rating: "desc" }, { createdAt: "desc" }],
      take: 12,
      select: { id: true, rating: true, comment: true, displayName: true, area: true, dishNameSnapshot: true },
    }),
    prisma.foodReview.aggregate({ _avg: { rating: true }, _count: { _all: true } }),
  ]);

  const show = reviews.length >= MIN_REVIEWS_FOR_STRIP;
  return NextResponse.json(
    {
      reviews: show
        ? reviews.map((r) => ({
            id: r.id,
            rating: r.rating,
            comment: r.comment,
            name: r.area ? `${r.displayName}, ${r.area}` : r.displayName,
            dish: r.dishNameSnapshot,
          }))
        : [],
      average: all._avg.rating ? Math.round(all._avg.rating * 10) / 10 : null,
      count: all._count._all,
    },
    // Cached at the edge for 5 minutes so ad traffic doesn't hit the database.
    { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } },
  );
}
