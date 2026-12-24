"use client";

import { useEffect, useState } from "react";

// Always shown on the confirmation page (not tied to the rating card):
// review emails are on unless the customer switches them off here or uses
// the link in any review email.
export default function ReviewEmailToggle({ sessionId }: { sessionId: string }) {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/review-emails?sessionId=${encodeURIComponent(sessionId)}`)
      .then((r) => (r.ok ? (r.json() as Promise<{ enabled: boolean }>) : null))
      .then((d) => {
        if (!cancelled && d) setEnabled(d.enabled);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  async function toggle() {
    if (enabled === null) return;
    const next = !enabled;
    setBusy(true);
    setError(false);
    try {
      const res = await fetch("/api/review-emails", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, enabled: next }),
      });
      if (res.ok) setEnabled(next);
      else setError(true);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  if (enabled === null) return null;

  return (
    <div className="flex items-start justify-between gap-4 rounded-2xl border border-card-border bg-white p-4">
      <div className="text-sm">
        <p id="review-email-label" className="font-medium text-espresso">
          Ask me how my meals were
        </p>
        <p className="mt-0.5 text-espresso/75">
          {enabled
            ? "We'll email once after each delivery day. Turn this off any time."
            : "We won't email to ask about your meals."}
        </p>
        {error && <p className="mt-1 text-red-700">That didn&apos;t save. Please try again.</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-labelledby="review-email-label"
        disabled={busy}
        onClick={toggle}
        className="flex min-h-11 shrink-0 items-center"
      >
        <span
          className={`relative inline-flex h-7 w-12 items-center rounded-full transition ${
            enabled ? "bg-sage" : "bg-espresso/25"
          }`}
        >
          <span
            className={`inline-block h-5 w-5 rounded-full bg-white shadow transition ${
              enabled ? "translate-x-6" : "translate-x-1"
            }`}
          />
        </span>
      </button>
    </div>
  );
}
