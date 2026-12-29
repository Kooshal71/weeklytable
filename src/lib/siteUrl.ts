import type { NextRequest } from "next/server";

/** The public site address, no trailing slash, for links in emails.
 * Netlify sets URL itself; SITE_URL overrides it. */
export function siteUrl(req: NextRequest): string {
  return (process.env.SITE_URL ?? process.env.URL ?? req.nextUrl.origin).replace(/\/$/, "");
}
