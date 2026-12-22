import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/dal";
import { MIN_REVIEWS_FOR_STRIP } from "@/lib/reviews";
import { deleteDishSuggestion, setFoodReviewStatus } from "./actions";

export const dynamic = "force-dynamic";

function formatDate(d: Date) {
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" });
}

function stars(n: number) {
  return "★".repeat(n) + "☆".repeat(5 - n);
}

function avg(values: number[]) {
  return values.length ? (values.reduce((a, b) => a + b, 0) / values.length).toFixed(1) : "–";
}

const STATUS_LABEL = { pending: "Waiting", approved: "On the site", hidden: "Hidden" } as const;

export default async function FeedbackPage() {
  await requireRole(["owner"]);

  const [reviews, ordering, suggestions] = await Promise.all([
    prisma.foodReview.findMany({
      orderBy: [{ createdAt: "desc" }],
      take: 200,
      include: { order: { select: { contactName: true } } },
    }),
    prisma.orderingFeedback.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { order: { select: { contactName: true } } },
    }),
    prisma.dishSuggestion.findMany({ orderBy: { createdAt: "desc" }, take: 200 }),
  ]);

  const waiting = reviews.filter((r) => r.status === "pending");
  const others = reviews.filter((r) => r.status !== "pending");
  const onSite = reviews.filter((r) => r.status === "approved").length;

  const byDish = new Map<string, number[]>();
  for (const r of reviews) byDish.set(r.dishNameSnapshot, [...(byDish.get(r.dishNameSnapshot) ?? []), r.rating]);
  const dishRows = [...byDish.entries()].sort((a, b) => b[1].length - a[1].length);

  const suggestionCounts = new Map<string, { name: string; count: number; ids: string[] }>();
  for (const s of suggestions) {
    const key = s.dishName.toLowerCase();
    const row = suggestionCounts.get(key) ?? { name: s.dishName, count: 0, ids: [] };
    row.count += 1;
    row.ids.push(s.id);
    suggestionCounts.set(key, row);
  }

  function ReviewRow({ r }: { r: (typeof reviews)[number] }) {
    const canShow = r.consentToPublish && Boolean(r.comment);
    return (
      <li className="flex flex-col gap-2 rounded-lg border border-neutral-200 p-3 text-sm">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="font-medium text-neutral-900">{r.dishNameSnapshot}</span>
          <span className="text-amber-600" aria-label={`${r.rating} out of 5`}>{stars(r.rating)}</span>
        </div>
        {r.comment ? <p className="text-neutral-800">&ldquo;{r.comment}&rdquo;</p> : <p className="text-neutral-500">No comment</p>}
        <p className="text-xs text-neutral-600">
          Shown as &ldquo;{r.area ? `${r.displayName}, ${r.area}` : r.displayName}&rdquo; · order by {r.order.contactName} ·{" "}
          {formatDate(r.createdAt)} · {r.consentToPublish ? "OK to publish" : "Not for publishing"} ·{" "}
          <span className="font-medium">{STATUS_LABEL[r.status]}</span>
        </p>
        <div className="flex flex-wrap gap-2">
          {r.status !== "approved" && canShow && (
            <form action={async () => { "use server"; await setFoodReviewStatus(r.id, "approved"); }}>
              <button className="min-h-11 rounded-md bg-neutral-900 px-3 font-medium text-white">Show on site</button>
            </form>
          )}
          {r.status !== "hidden" && (
            <form action={async () => { "use server"; await setFoodReviewStatus(r.id, "hidden"); }}>
              <button className="min-h-11 rounded-md border border-neutral-300 px-3 text-neutral-800">
                {r.status === "approved" ? "Remove from site" : "Don't show"}
              </button>
            </form>
          )}
          {r.status === "hidden" && (
            <form action={async () => { "use server"; await setFoodReviewStatus(r.id, "pending"); }}>
              <button className="min-h-11 rounded-md border border-neutral-300 px-3 text-neutral-800">Move back to waiting</button>
            </form>
          )}
        </div>
      </li>
    );
  }

  return (
    <div className="flex max-w-4xl flex-col gap-10">
      <div>
        <h1 className="text-2xl font-semibold">Feedback</h1>
        <p className="mt-1 text-sm text-neutral-700">
          Food ratings arrive by email after each delivery day. Reviews appear on the home and order pages only once the customer
          agreed and you press Show on site. The strip appears once {MIN_REVIEWS_FOR_STRIP} are on the site ({onSite} now).
          Approve based on content (no personal details or anything offensive), not on the star rating.
        </p>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Waiting for you ({waiting.length})</h2>
        {waiting.length === 0 ? (
          <p className="text-sm text-neutral-600">Nothing waiting.</p>
        ) : (
          <ul className="flex flex-col gap-3">{waiting.map((r) => <ReviewRow key={r.id} r={r} />)}</ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Ratings by dish</h2>
        {dishRows.length === 0 ? (
          <p className="text-sm text-neutral-600">No food ratings yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-neutral-200 text-left text-neutral-700">
                  <th className="py-1.5 pr-3">Dish</th>
                  <th className="py-1.5 pr-3">Average</th>
                  <th className="py-1.5 pr-3">Ratings</th>
                </tr>
              </thead>
              <tbody>
                {dishRows.map(([dish, values]) => (
                  <tr key={dish} className="border-b border-neutral-100">
                    <td className="py-1.5 pr-3">{dish}</td>
                    <td className="py-1.5 pr-3">{avg(values)}</td>
                    <td className="py-1.5 pr-3">{values.length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">
          How easy was it to order? ({ordering.length} {ordering.length === 1 ? "answer" : "answers"}, average{" "}
          {avg(ordering.map((o) => o.rating))})
        </h2>
        {ordering.length === 0 ? (
          <p className="text-sm text-neutral-600">No answers yet.</p>
        ) : (
          <ul className="flex flex-col gap-2 text-sm">
            {ordering.map((o) => (
              <li key={o.id} className="rounded-lg border border-neutral-200 p-3">
                <span className="text-amber-600">{stars(o.rating)}</span>{" "}
                <span className="text-neutral-600">· {o.order.contactName} · {formatDate(o.createdAt)}</span>
                {o.comment && <p className="mt-1 text-neutral-800">{o.comment}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Dish ideas from customers ({suggestions.length})</h2>
        {suggestionCounts.size === 0 ? (
          <p className="text-sm text-neutral-600">No ideas yet.</p>
        ) : (
          <ul className="flex flex-col gap-2 text-sm">
            {[...suggestionCounts.values()]
              .sort((a, b) => b.count - a.count)
              .map((row) => (
                <li key={row.ids[0]} className="flex items-center justify-between gap-3 rounded-lg border border-neutral-200 p-3">
                  <span>
                    {row.name}
                    {row.count > 1 && <span className="text-neutral-600"> · asked {row.count} times</span>}
                  </span>
                  <form action={async () => { "use server"; for (const id of row.ids) await deleteDishSuggestion(id); }}>
                    <button className="min-h-11 rounded-md border border-neutral-300 px-3 text-neutral-800">Done</button>
                  </form>
                </li>
              ))}
          </ul>
        )}
      </section>

      {others.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">All other reviews ({others.length})</h2>
          <ul className="flex flex-col gap-3">{others.map((r) => <ReviewRow key={r.id} r={r} />)}</ul>
        </section>
      )}
    </div>
  );
}
