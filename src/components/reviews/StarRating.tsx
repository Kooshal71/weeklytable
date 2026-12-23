"use client";

import { useId } from "react";

const LABELS = ["Poor", "Not great", "OK", "Good", "Excellent"];

function Star({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-7 w-7">
      <path
        d="M12 2.8l2.83 5.73 6.32.92-4.58 4.46 1.08 6.3L12 17.24l-5.65 2.97 1.08-6.3L2.85 9.45l6.32-.92L12 2.8z"
        className={filled ? "fill-honey stroke-honey" : "fill-transparent stroke-espresso/40"}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Five tappable stars (44px each), as a radio group for screen readers. */
export function StarRating({
  value,
  onChange,
  label,
}: {
  value: number;
  onChange: (rating: number) => void;
  label: string;
}) {
  const id = useId();
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <div role="radiogroup" aria-labelledby={id} className="-ml-2 flex">
        <span id={id} className="sr-only">
          {label}
        </span>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} star${n === 1 ? "" : "s"}, ${LABELS[n - 1]}`}
            onClick={() => onChange(n)}
            className="flex h-11 w-11 items-center justify-center rounded-full transition hover:bg-honey/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-terracotta"
          >
            <Star filled={n <= value} />
          </button>
        ))}
      </div>
      {value > 0 && <span className="text-sm text-espresso/80">{LABELS[value - 1]}</span>}
    </div>
  );
}

/** Read-only stars for the review strip and Admin. */
export function StarsShown({ rating, className = "" }: { rating: number; className?: string }) {
  return (
    <span className={`inline-flex ${className}`} role="img" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <svg key={n} viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4">
          <path
            d="M12 2.8l2.83 5.73 6.32.92-4.58 4.46 1.08 6.3L12 17.24l-5.65 2.97 1.08-6.3L2.85 9.45l6.32-.92L12 2.8z"
            className={n <= rating ? "fill-honey" : "fill-espresso/15"}
          />
        </svg>
      ))}
    </span>
  );
}
