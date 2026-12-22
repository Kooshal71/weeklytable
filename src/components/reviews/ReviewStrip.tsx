"use client";

import { useEffect, useState } from "react";
import { StarsShown } from "@/components/reviews/StarRating";

type StripReview = { id: string; rating: number; comment: string; name: string; dish: string };
type StripData = { reviews: StripReview[]; average: number | null; count: number };

function Card({ review }: { review: StripReview }) {
  return (
    <figure className="flex h-full w-72 shrink-0 flex-col gap-2 rounded-2xl border border-card-border bg-white p-4 text-left sm:w-80">
      <StarsShown rating={review.rating} />
      <blockquote className="line-clamp-3 text-sm text-espresso">&ldquo;{review.comment}&rdquo;</blockquote>
      <figcaption className="mt-auto text-xs text-espresso/75">
        <span className="font-semibold text-espresso">{review.name}</span> · {review.dish}
      </figcaption>
    </figure>
  );
}

// Customer reviews scrolling sideways. Loaded after the page so the home
// page stays static and fast; renders nothing until there are at least
// MIN_REVIEWS_FOR_STRIP approved reviews. Pauses on hover, keyboard focus
// or the Pause button; with "Reduce motion" on it doesn't move and scrolls by hand.
export default function ReviewStrip({
  className = "",
  compact = false,
}: {
  className?: string;
  /** Tighter spacing, for the order page where the plans come next. */
  compact?: boolean;
}) {
  const [data, setData] = useState<StripData | null>(null);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/reviews/top")
      .then((r) => (r.ok ? (r.json() as Promise<StripData>) : null))
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (!data || data.reviews.length === 0) return null;

  // Long enough to read: about 6 seconds per card.
  const duration = `${Math.max(30, data.reviews.length * 6)}s`;

  return (
    <section
      aria-labelledby="reviews-heading"
      className={`overflow-hidden ${compact ? "py-5 sm:py-8" : "py-10 sm:py-14"} ${className}`}
    >
      <div className={`mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-6 ${compact ? "mb-3" : "mb-5"}`}>
        <h2
          id="reviews-heading"
          className={`font-serif font-medium text-espresso ${compact ? "text-xl sm:text-2xl" : "text-2xl sm:text-3xl"}`}
        >
          What our customers say
        </h2>
        <div className="flex flex-wrap items-center gap-3">
          {data.average !== null && (
            <p className="flex items-center gap-2 text-sm text-espresso/80">
              <StarsShown rating={Math.round(data.average)} />
              {data.average.toFixed(1)} average from {data.count} meal rating{data.count === 1 ? "" : "s"}
            </p>
          )}
          {/* Anything that moves for more than 5 seconds needs a pause control. */}
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-pressed={paused}
            className="min-h-11 rounded-full border border-card-border bg-white px-4 text-sm font-medium text-espresso motion-reduce:hidden"
          >
            {paused ? "Play" : "Pause"}
          </button>
        </div>
      </div>

      <div className="group relative pl-6 motion-reduce:overflow-x-auto">
        <div
          className={`flex w-max animate-marquee group-hover:[animation-play-state:paused] group-focus-within:[animation-play-state:paused] motion-reduce:animate-none ${
            paused ? "[animation-play-state:paused]" : ""
          }`}
          style={{ animationDuration: duration }}
        >
          <ul className="flex gap-4 pr-4" aria-label="Customer reviews">
            {data.reviews.map((r) => (
              <li key={r.id}>
                <Card review={r} />
              </li>
            ))}
          </ul>
          {/* Second copy makes the loop seamless; hidden from screen readers
              and gone entirely when motion is reduced. */}
          <ul className="flex gap-4 pr-4 motion-reduce:hidden" aria-hidden="true">
            {data.reviews.map((r) => (
              <li key={r.id}>
                <Card review={r} />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
