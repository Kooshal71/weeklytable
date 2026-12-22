// Netlify Scheduled Function: every 15 minutes, asks the site to send any
// "How was your dinner?" emails that are due (see
// src/app/api/cron/review-requests/route.ts). Scheduled functions only run
// on the production deploy, never on deploy previews.
//
// Needs CRON_SECRET set in Netlify (any long random string).

export default async function reviewRequests() {
  const base = (process.env.SITE_URL ?? process.env.URL ?? "").replace(/\/$/, "");
  const secret = process.env.CRON_SECRET;
  if (!base || !secret) {
    console.warn("review-requests: SITE_URL/URL or CRON_SECRET missing, skipping.");
    return;
  }
  const res = await fetch(`${base}/api/cron/review-requests`, {
    method: "POST",
    headers: { authorization: `Bearer ${secret}` },
  });
  console.log("review-requests:", res.status, await res.text());
}

export const config = { schedule: "*/15 * * * *" };
