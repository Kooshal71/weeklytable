"use client";

import { useState } from "react";
import { StarRating } from "@/components/reviews/StarRating";
import { track } from "@/lib/analytics";

const inputClass =
  "min-h-11 w-full rounded-lg border border-card-border bg-cream-dim px-3 py-2 text-base text-espresso placeholder:text-espresso/50 focus:border-terracotta focus:outline-none";

// "How easy was it to order?" Shown once the order is confirmed. Internal
// feedback only, never published. Remembered per order in localStorage so
// a refresh doesn't ask twice.
export default function OrderingFeedbackCard({
  sessionId,
  orderId,
}: {
  sessionId: string;
  orderId: string;
}) {
  const storageKey = `wt-ordering-feedback-${orderId}`;
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [suggestion, setSuggestion] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "done">(() => {
    try {
      return typeof window !== "undefined" && localStorage.getItem(storageKey) ? "done" : "idle";
    } catch {
      return "idle";
    }
  });
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!rating && !suggestion.trim()) {
      setError("Please tap the stars first.");
      return;
    }
    setError(null);
    setStatus("sending");
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, rating: rating || null, comment, dishSuggestion: suggestion }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "Something went wrong. Please try again.");
        setStatus("idle");
        return;
      }
      try {
        localStorage.setItem(storageKey, "1");
      } catch {}
      track("ordering-feedback", { rating, suggestion: Boolean(suggestion.trim()) });
      setStatus("done");
    } catch {
      setError("We couldn't reach the server. Please try again.");
      setStatus("idle");
    }
  }

  if (status === "done") {
    return (
      <p className="rounded-2xl border border-card-border bg-white p-4 text-sm text-espresso/80">
        Thanks for the feedback. After each delivery we&apos;ll email you to ask how the food was.
      </p>
    );
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="flex flex-col gap-3 rounded-2xl border border-card-border bg-white p-4 sm:p-5"
    >
      <h2 className="font-serif text-lg text-espresso">How easy was it to order?</h2>
      <StarRating label="How easy was it to order?" value={rating} onChange={setRating} />
      {rating > 0 && (
        <label className="flex flex-col gap-1 text-sm text-espresso/80">
          {rating <= 3 ? "What got in the way? (optional)" : "Anything we could make even easier? (optional)"}
          <textarea
            rows={2}
            maxLength={600}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            className={`${inputClass} resize-y`}
          />
        </label>
      )}
      <label className="flex flex-col gap-1 text-sm text-espresso/80">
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
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={status === "sending"}
        className="min-h-11 self-start rounded-full bg-terracotta-dark px-5 font-semibold text-white disabled:opacity-70"
      >
        {status === "sending" ? "Sending…" : "Send"}
      </button>
    </form>
  );
}
