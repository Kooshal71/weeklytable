"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { StarRating } from "@/components/reviews/StarRating";
import { track } from "@/lib/analytics";

export type ReviewableMeal = {
  id: string;
  dishName: string;
  imageUrl: string;
  deliveryDate: string; // YYYY-MM-DD
  delivered: boolean;
  existing: { rating: number; comment: string } | null;
};

function formatDay(date: string) {
  return new Date(`${date}T00:00:00.000Z`).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
}

const inputClass =
  "min-h-11 w-full rounded-lg border border-card-border bg-cream-dim px-3 py-2 text-base text-espresso placeholder:text-espresso/50 focus:border-terracotta focus:outline-none";

export default function ReviewForm({
  token,
  firstName,
  meals,
  highlightDay,
  defaults,
}: {
  token: string;
  firstName: string;
  meals: ReviewableMeal[];
  highlightDay?: string;
  defaults: { displayName: string; area: string; consentToPublish: boolean };
}) {
  const [ratings, setRatings] = useState<Record<string, number>>(() =>
    Object.fromEntries(meals.filter((m) => m.existing).map((m) => [m.id, m.existing!.rating])),
  );
  const [comments, setComments] = useState<Record<string, string>>(() =>
    Object.fromEntries(meals.filter((m) => m.existing).map((m) => [m.id, m.existing!.comment])),
  );
  const [displayName, setDisplayName] = useState(defaults.displayName);
  const [area, setArea] = useState(defaults.area);
  const [consent, setConsent] = useState(defaults.consentToPublish);
  const [suggestion, setSuggestion] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  const delivered = meals.filter((m) => m.delivered);
  const upcoming = meals.filter((m) => !m.delivered);

  // Delivered meals grouped by day, the emailed day first.
  const days = [...new Set(delivered.map((m) => m.deliveryDate))].sort((a, b) =>
    a === highlightDay ? -1 : b === highlightDay ? 1 : b.localeCompare(a),
  );

  const rated = delivered.filter((m) => ratings[m.id]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (rated.length === 0 && !suggestion.trim()) {
      setError("Please tap the stars for at least one meal.");
      return;
    }
    if (!displayName.trim()) {
      setError("Please enter your first name.");
      return;
    }
    setStatus("sending");
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          displayName,
          area,
          consentToPublish: consent,
          dishSuggestion: suggestion,
          reviews: rated.map((m) => ({
            orderItemId: m.id,
            rating: ratings[m.id],
            comment: comments[m.id] ?? "",
          })),
        }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "Something went wrong. Please try again.");
        setStatus("idle");
        return;
      }
      track("review-submitted", { meals: rated.length, consent, suggestion: Boolean(suggestion.trim()) });
      setStatus("done");
    } catch {
      setError("We couldn't reach the server. Check your connection and try again.");
      setStatus("idle");
    }
  }

  if (status === "done") {
    return (
      <div className="mx-auto max-w-xl px-6 py-16 text-center">
        <h1 className="font-serif text-3xl font-medium text-espresso">Thank you, {firstName}</h1>
        <p className="mt-3 text-espresso/80">
          Your feedback goes straight to our kitchen.
          {upcoming.length > 0 && " You can come back to this page to rate your next meals after they arrive."}
        </p>
        <Link
          href="/order"
          className="mt-6 inline-flex min-h-11 items-center rounded-full bg-terracotta-dark px-6 font-semibold text-white"
        >
          Order your next week
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="mx-auto flex max-w-2xl flex-col gap-8 px-4 py-10 sm:px-6 sm:py-14">
      <header className="text-center">
        <h1 className="font-serif text-3xl font-medium text-espresso sm:text-4xl">
          How was your dinner, {firstName}?
        </h1>
        <p className="mt-2 text-espresso/80">Tap the stars for each meal. Comments are optional.</p>
      </header>

      {delivered.length === 0 ? (
        <p className="rounded-xl border border-card-border bg-white p-5 text-center text-espresso/80">
          Your meals haven&apos;t been delivered yet. You can rate them here after they arrive.
        </p>
      ) : (
        days.map((date) => (
          <section key={date} className="flex flex-col gap-3">
            <h2 className="font-serif text-xl text-espresso">{formatDay(date)}</h2>
            {delivered
              .filter((m) => m.deliveryDate === date)
              .map((meal) => (
                <div key={meal.id} className="flex flex-col gap-3 rounded-2xl border border-card-border bg-white p-4">
                  <div className="flex items-center gap-3">
                    <Image
                      src={meal.imageUrl}
                      alt=""
                      width={64}
                      height={64}
                      sizes="64px"
                      className="h-16 w-16 shrink-0 rounded-xl bg-cream-dim object-cover"
                    />
                    <p className="font-medium text-espresso">{meal.dishName}</p>
                  </div>
                  <StarRating
                    label={`Your rating for ${meal.dishName}`}
                    value={ratings[meal.id] ?? 0}
                    onChange={(n) => setRatings((r) => ({ ...r, [meal.id]: n }))}
                  />
                  {ratings[meal.id] ? (
                    <label className="flex flex-col gap-1 text-sm text-espresso/80">
                      {ratings[meal.id] <= 3 ? "What could we do better? (optional)" : "What did you enjoy? (optional)"}
                      <textarea
                        rows={2}
                        maxLength={600}
                        value={comments[meal.id] ?? ""}
                        onChange={(e) => setComments((c) => ({ ...c, [meal.id]: e.target.value }))}
                        className={`${inputClass} resize-y`}
                      />
                    </label>
                  ) : null}
                </div>
              ))}
          </section>
        ))
      )}

      {upcoming.length > 0 && delivered.length > 0 && (
        <p className="text-sm text-espresso/70">
          {upcoming.length} more meal{upcoming.length === 1 ? "" : "s"} still to come. We&apos;ll email you after
          each delivery day.
        </p>
      )}

      <section className="flex flex-col gap-4 rounded-2xl border border-card-border bg-cream-dim/50 p-4 sm:p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm font-medium text-espresso">
            First name
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              autoComplete="given-name"
              maxLength={40}
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-espresso">
            Area (optional)
            <input
              value={area}
              onChange={(e) => setArea(e.target.value)}
              placeholder="e.g. Leigh-on-Sea"
              autoComplete="address-level2"
              maxLength={40}
              className={inputClass}
            />
          </label>
        </div>
        <label className="flex items-start gap-3 text-sm text-espresso">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 accent-terracotta"
          />
          <span>
            Happy for us to show my review on our website, with my first name and area.
          </span>
        </label>
      </section>

      <label className="flex flex-col gap-1 text-sm font-medium text-espresso">
        Is there a dish you&apos;d love us to cook? (optional)
        <input
          value={suggestion}
          onChange={(e) => setSuggestion(e.target.value)}
          placeholder="e.g. Lamb rogan josh"
          maxLength={80}
          className={inputClass}
        />
      </label>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={status === "sending"}
        className="min-h-12 rounded-full bg-terracotta-dark px-6 font-semibold text-white shadow-md disabled:opacity-70"
      >
        {status === "sending" ? "Sending…" : "Send feedback"}
      </button>
    </form>
  );
}
