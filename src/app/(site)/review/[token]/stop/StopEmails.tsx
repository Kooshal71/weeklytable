"use client";

import { useState } from "react";

export default function StopEmails({ token }: { token: string }) {
  const [enabled, setEnabled] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(next: boolean) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/review-emails", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, enabled: next }),
      });
      const data = (await res.json().catch(() => ({}))) as { enabled?: boolean; error?: string };
      if (!res.ok) setError(data.error ?? "Something went wrong. Please try again.");
      else setEnabled(Boolean(data.enabled));
    } catch {
      setError("We couldn't reach the server. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl px-6 py-16 text-center">
      <h1 className="font-serif text-3xl font-medium text-espresso">
        {enabled ? "Stop review emails?" : "Review emails stopped"}
      </h1>
      <p className="mt-3 text-espresso/80">
        {enabled
          ? "We email once after each delivery day to ask how your meals were. You'll still get your order confirmations."
          : "We won't email you to ask about your meals, on this order or future ones. Your order confirmations still arrive as usual."}
      </p>
      {error && (
        <p role="alert" className="mt-4 text-sm text-red-700">
          {error}
        </p>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={() => save(!enabled)}
        className={`mt-6 inline-flex min-h-11 items-center rounded-full px-6 font-semibold disabled:opacity-70 ${
          enabled ? "bg-terracotta-dark text-white" : "border border-card-border bg-white text-espresso"
        }`}
      >
        {busy ? "Saving…" : enabled ? "Stop these emails" : "Turn them back on"}
      </button>
    </div>
  );
}
