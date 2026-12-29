# Third-party integrations

Five services. Each section says what it does, how it is wired in the code, how to set it up from scratch, and what breaks if it is wrong. Account owners are in `DEPLOYMENT.md`.

## Neon (Postgres database)

**Does:** stores everything: dishes, plans, orders, admin users, cutoff settings, the maintenance switch, and admin-uploaded dish photos.

**In the code:** `src/lib/prisma.ts` creates one Prisma client with the `@prisma/adapter-pg` driver adapter, reading `DATABASE_URL`. `prisma7.config.ts` points the Prisma CLI (migrations) at the same variable. Generated client output goes to `src/generated/prisma` (gitignored; created by `npm install`).

**Set up from scratch:**
1. Create a Neon project in an EU region (London or Frankfurt, for GDPR).
2. Copy the connection string (with `sslmode=require`) into `DATABASE_URL`.
3. `npx prisma migrate deploy`, then optionally `npm run db:seed`, then create an admin (see README).

**Environments:** production and staging use two separate Neon databases with their own connection strings. Local development should use a third (a Neon branch is the easiest way). Migrations are not run by the deploy, so apply each one by hand to each database.

**If wrong:** the whole site errors. Exception: the maintenance check fails open, so a database outage will not lock everyone onto the maintenance page.

**Limits:** the free tier is 0.5 GB. Uploaded dish photos are about 200 to 400 KB each. The compute scales to zero, so the first request after idle can be slow.

## Stripe (card payments)

**Does:** takes card payment through hosted Stripe Checkout. The site never sees card details.

**In the code:**
- `src/lib/stripe.ts` creates the client from `STRIPE_SECRET_KEY`.
- `POST /api/orders` saves the order as `pending_payment`, then creates a Checkout Session (`mode: "payment"`, currency `gbp`, `metadata.orderId`). Success and cancel URLs use the request origin.
- `POST /api/webhooks/stripe` verifies the signature with `STRIPE_WEBHOOK_SECRET`, handles `checkout.session.completed`, marks the order `paid`, stores the payment intent id and sends the confirmation email.
- Cash orders skip Stripe entirely.

**Set up from scratch:**
1. Create a Stripe account in the business owner's name.
2. Developers > API keys: copy the secret key into `STRIPE_SECRET_KEY` (`sk_test_` for dev and staging, `sk_live_` for production).
3. Developers > Webhooks > Add endpoint: `https://<domain>/api/webhooks/stripe`, event `checkout.session.completed` only. Copy its signing secret into `STRIPE_WEBHOOK_SECRET`.
4. Redeploy so the new variables load.

**Local testing:** install the Stripe CLI, run `stripe listen --forward-to localhost:3000/api/webhooks/stripe`, and use the `whsec_...` it prints as `STRIPE_WEBHOOK_SECRET` in `.env`. Test card `4242 4242 4242 4242`.

**Test and live are fully separate:** keys, webhook endpoints and webhook secrets. When going live, replace all of them together.

**If wrong:** customers pay but orders stay `pending_payment`. Check the delivery attempts under the webhook in the Stripe dashboard, then the signing secret.

## Microsoft 365 (confirmation emails and new-order alerts)

**Does:** emails the customer an order confirmation, and emails you a "New order" alert, sent from `info@weeklytable.co.uk`, using the Microsoft Graph `sendMail` API. It uses an app (client-credentials) login rather than a person's password.

**In the code:** `src/lib/mail.ts` gets a token from `login.microsoftonline.com/<tenant>/oauth2/v2.0/token` (cached until a minute before expiry), then POSTs to `graph.microsoft.com/v1.0/users/<sender>/sendMail`. Messages are saved to the sender's Sent Items. A missing variable skips the email with a warning, and a failed send is logged but never blocks the order.

**New-order alerts:** sent when a cash order is placed, or when Stripe confirms a card payment (abandoned card checkouts send nothing). They always go to `MS365_SENDER_EMAIL`. To send them to other people too, set `ORDER_ALERT_EMAILS` in Netlify (comma-separated) and redeploy. Replying to an alert writes to the customer.

**Set up from scratch (Azure portal, as a tenant admin):**
1. Microsoft Entra ID > App registrations > New registration (single tenant). Note the **Application (client) ID** (`MS365_CLIENT_ID`) and **Directory (tenant) ID** (`MS365_TENANT_ID`).
2. Certificates & secrets > New client secret. Copy the **Value** immediately (`MS365_CLIENT_SECRET`) and note the expiry date.
3. API permissions > Add > Microsoft Graph > **Application permissions** > `Mail.Send` > Grant admin consent.
4. Set `MS365_SENDER_EMAIL` to the mailbox that sends, which must exist and be licensed.
5. Recommended: restrict the app to that one mailbox with an Exchange Online application access policy. Without one, `Mail.Send` lets the app send as any mailbox in the tenant.

**Gotchas:**
- **The current client secret expires on 3 October 2028.** Create its replacement in Azure by early September 2028, update `MS365_CLIENT_SECRET` in Netlify, redeploy, then delete the old secret.
- The client secret expires (the maximum is 24 months). When it does, emails stop silently. Put a reminder in the calendar and create the replacement before expiry.
- Microsoft has temporarily throttled outbound mail from new tenants before. Sends then failed until the limit lifted.
- Failures show in the Netlify function logs as `sendOrderConfirmationEmail: Graph sendMail failed: <status>`.

## Umami (visitor analytics)

**Does:** counts visitors, page views, where they came from (Google, Facebook, WhatsApp links…), country and device, and records what people do on the menu and order pages. It sets no cookies and stores no personal data, so no cookie banner is needed. The admin panel and the maintenance page are never tracked.

**In the code:** `src/components/Analytics.tsx` loads `https://cloud.umami.is/script.js` from the customer-facing layout (`src/app/(site)/layout.tsx`), and only when `NEXT_PUBLIC_UMAMI_WEBSITE_ID` is set. Link clicks are tracked with `data-umami-event` attributes. Everything else goes through `track()` in `src/lib/analytics.ts`, which queues events until the script loads and never throws. Never send names, emails, phones, addresses, postcodes or notes.

**Events:**

| Event | When | Data |
|---|---|---|
| `cta-order`, `cta-how-it-works` | An Order now / How it works button is clicked | `location` |
| `contact` | A phone, WhatsApp or email link is clicked | `method`, `location` |
| `menu-search` | Someone searches the menu (after they stop typing) | `term`, `results` |
| `menu-filter-day`, `menu-filter-diet`, `menu-category-jump`, `menu-clear-filters` | Menu filters are used | `day` / `diet` / `category` |
| `order-plan-select` | A plan is chosen | `plan`, `meals` |
| `order-meal-add`, `order-meal-remove` | A dish is added or removed | `dish`, `category`, `day` |
| `order-search` | Someone searches on the order page | `term`, `results` |
| `order-meals-complete` | Enough meals are picked for the plan | `plan`, `meals` |
| `order-details-start` | The first delivery-details field is focused | `meals` |
| `order-payment-method` | Card or cash is chosen | `method` |
| `order-checkout-submit` | Pay / Place order is pressed | `plan`, `meals`, `method`, `total` |
| `order-checkout-error` | The order is rejected or the server can't be reached | `error`, `method` |
| `order-checkout-cancelled` | Someone comes back from Stripe without paying | — |
| `order-confirmed` | The confirmation page shows a confirmed order (once per order) | `plan`, `meals`, `method`, `revenue`, `currency` |
| `order-confirm-not-found`, `order-confirm-still-processing` | The confirmation page can't confirm the order | — |

**Set up from scratch:**
1. Create an account at cloud.umami.is (the free Hobby plan is enough).
2. Settings > Websites > Add website: name `Weekly Table`, domain `weeklytable.co.uk`. Copy the **Website ID**.
3. Netlify > Site configuration > Environment variables: add `NEXT_PUBLIC_UMAMI_WEBSITE_ID`, then redeploy.
4. In Umami, add a **Funnel** report: `/order` → `order-plan-select` → `order-meals-complete` → `order-details-start` → `order-checkout-submit` → `order-confirmed`. This shows where people drop out of ordering.

**Gotchas:**
- The ID is baked in at build time, so changing it needs a redeploy.
- Only visits on `weeklytable.co.uk` and `www.weeklytable.co.uk` are counted (`TRACKED_DOMAINS` in `Analytics.tsx`). Local dev and `*.netlify.app` URLs are ignored even with the ID set, so to see events while testing, use the live domain. If the domain ever changes, update that list.
- Ad blockers stop the script for some visitors, so the numbers are a little low. Orders in the admin panel stay the source of truth for sales.
- The free plan keeps data for a limited time and caps monthly events; check the current limits on the Umami pricing page.

## Netlify (hosting)

**Does:** builds and runs the Next.js app (server-rendered pages, API routes, server actions, `src/proxy.ts`) and serves the domain over HTTPS.

**In the code:** nothing Netlify-specific. There is no `netlify.toml`; the Next.js runtime is auto-detected. The runtime filesystem is read-only, which is why admin photo uploads go to the database and not to disk.

**Set up from scratch:**
1. New site > Import from Git > pick the repo, production branch `main`, build command `npm run build`.
2. Site configuration > Environment variables: add everything in `.env.example` (except `ADMIN_*`).
3. Domain management > add `weeklytable.co.uk` and follow its DNS instructions at GoDaddy.
4. Keep branch deploys and deploy previews off unless wanted; they cost credits.

**Gotchas:**
- Environment variable changes only apply to the next deploy.
- On the free plan a deploy costs about 15 of roughly 300 monthly credits. When credits run out, builds are skipped (the message reads "Skipped due to account credit usage exceeded") and the site keeps running the last good deploy.
- The maintenance switch lives in the database, so it works even when no deploy is possible.

## Domain (GoDaddy)

weeklytable.co.uk is registered there. Only DNS records need to change when the host changes: the root domain and `www` point to Netlify, and the Microsoft 365 mail records (MX, SPF, DKIM, and the verification TXT) must be left untouched or email stops.
