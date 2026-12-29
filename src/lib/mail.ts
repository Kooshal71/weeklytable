import { formatGuaranteeWindow, formatTime12h } from "@/lib/deliveryTime";
import { SUPPORT_PHONE_DISPLAY, SUPPORT_PHONE_TEL } from "@/lib/contact";
import { formatDeliveryAddress } from "@/lib/address";

type OrderForEmail = {
  paymentMethod: "stripe" | "cash";
  planLabelSnapshot: string;
  planPriceGbpSnapshot: number;
  discountGbp: number;
  contactName: string;
  contactEmail: string;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  postcode: string;
  notes: string | null;
  items: { dishNameSnapshot: string; deliveryDate: Date; deliveryTime: string | null }[];
};

let cachedToken: { value: string; expiresAt: number } | null = null;

function graphCredentials() {
  const tenantId = process.env.MS365_TENANT_ID;
  const clientId = process.env.MS365_CLIENT_ID;
  const clientSecret = process.env.MS365_CLIENT_SECRET;
  const senderEmail = process.env.MS365_SENDER_EMAIL;
  if (!tenantId || !clientId || !clientSecret || !senderEmail) return null;
  return { tenantId, clientId, clientSecret, senderEmail };
}

async function getGraphAccessToken(
  creds: NonNullable<ReturnType<typeof graphCredentials>>,
): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now()) {
    return cachedToken.value;
  }

  const res = await fetch(
    `https://login.microsoftonline.com/${creds.tenantId}/oauth2/v2.0/token`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: creds.clientId,
        client_secret: creds.clientSecret,
        grant_type: "client_credentials",
        scope: "https://graph.microsoft.com/.default",
      }),
    },
  );

  if (!res.ok) {
    throw new Error(`Graph token request failed: ${res.status} ${await res.text()}`);
  }

  const data = (await res.json()) as { access_token: string; expires_in: number };
  // Refresh a minute early so we never hand out a token that expires
  // mid-request.
  cachedToken = { value: data.access_token, expiresAt: Date.now() + (data.expires_in - 60) * 1000 };
  return cachedToken.value;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildEmailHtml(order: OrderForEmail): string {
  const mealsHtml = [...order.items]
    .sort((a, b) => a.deliveryDate.getTime() - b.deliveryDate.getTime())
    .map((item) => {
      const dateStr = item.deliveryDate.toISOString().slice(0, 10);
      const timeHtml = item.deliveryTime
        ? ` <span style="color:#2B2421B3;font-size:13px;">(requested ${formatTime12h(item.deliveryTime)}, guaranteed ${formatGuaranteeWindow(item.deliveryTime)})</span>`
        : "";
      return `<li style="margin-bottom:6px;"><strong style="color:#B04E2A;">${escapeHtml(dateStr)}</strong> — ${escapeHtml(item.dishNameSnapshot)}${timeHtml}</li>`;
    })
    .join("");

  const paymentNote =
    order.paymentMethod === "cash"
      ? "Please have the exact amount ready — payment is collected on delivery."
      : "Your payment has been received. A separate receipt was also sent by our payment processor.";

  const notesHtml = order.notes
    ? `<p style="margin:16px 0 0;"><strong>Notes:</strong> ${escapeHtml(order.notes)}</p>`
    : "";

  return `
<div style="font-family:Georgia,serif;max-width:560px;margin:0 auto;background:#FBF7EE;padding:32px;color:#2B2421;">
  <p style="color:#B04E2A;font-weight:600;margin:0 0 4px;">Weekly Table</p>
  <h1 style="font-size:22px;margin:0 0 16px;">Thanks, ${escapeHtml(order.contactName.split(" ")[0])} — your order is confirmed</h1>
  <p style="margin:0 0 16px;"><strong>${escapeHtml(order.planLabelSnapshot)}</strong> (£${(order.planPriceGbpSnapshot / 100).toFixed(2)}${order.discountGbp > 0 ? `, including £${(order.discountGbp / 100).toFixed(2)} first-order discount` : ""})</p>
  <ul style="list-style:none;padding:0;margin:0 0 16px;">${mealsHtml}</ul>
  <p style="margin:0 0 16px;"><strong>Delivering to:</strong> ${escapeHtml(formatDeliveryAddress(order))}</p>
  ${notesHtml}
  <p style="margin:16px 0;color:#2B2421B3;">${paymentNote}</p>
  <p style="margin:24px 0 0;font-size:13px;color:#2B2421B3;">
    Need help? Call us on
    <a href="${SUPPORT_PHONE_TEL}" style="color:#B04E2A;font-weight:600;">${SUPPORT_PHONE_DISPLAY}</a>.
  </p>
</div>`.trim();
}

// Sends one HTML email from the MS365 mailbox. Never throws. Returns false
// when credentials are missing or Graph refused the message.
async function sendGraphMail(
  context: string,
  to: string,
  subject: string,
  html: string,
  options: { replyTo?: string; importance?: "high" } = {},
): Promise<boolean> {
  const creds = graphCredentials();
  if (!creds) {
    console.warn(`${context}: MS365 env vars not configured, skipping.`);
    return false;
  }

  try {
    const token = await getGraphAccessToken(creds);
    const res = await fetch(
      `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(creds.senderEmail)}/sendMail`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: {
            subject,
            body: { contentType: "HTML", content: html },
            toRecipients: [{ emailAddress: { address: to } }],
            ...(options.replyTo && { replyTo: [{ emailAddress: { address: options.replyTo } }] }),
            ...(options.importance && { importance: options.importance }),
          },
          saveToSentItems: true,
        }),
      },
    );

    if (!res.ok) {
      console.error(`${context}: Graph sendMail failed:`, res.status, await res.text());
      return false;
    }
    return true;
  } catch (err) {
    console.error(`${context}: unexpected error:`, err);
    return false;
  }
}

/** True when the MS365 mailbox is configured, so emails can be sent. */
export function isMailConfigured(): boolean {
  return graphCredentials() !== null;
}

// Never throws — a failed confirmation email must not fail order creation
// or the Stripe webhook response. No-ops entirely (after logging once)
// until all four MS365_* env vars are set, so this is safe to deploy
// before credentials exist in any environment.
export async function sendOrderConfirmationEmail(order: OrderForEmail): Promise<void> {
  await sendGraphMail(
    "sendOrderConfirmationEmail",
    order.contactEmail,
    "Your Weekly Table order is confirmed",
    buildEmailHtml(order),
  );
}

/** Who hears about new orders: the sending mailbox itself, plus any
 * addresses in ORDER_ALERT_EMAILS (comma-separated). */
function orderAlertRecipients(): string[] {
  const all = [process.env.MS365_SENDER_EMAIL, ...(process.env.ORDER_ALERT_EMAILS ?? "").split(",")];
  return [...new Set(all.map((e) => (e ?? "").trim().toLowerCase()).filter(Boolean))];
}

type OrderForAlert = OrderForEmail & { contactPhone: string };

function buildOrderAlertHtml(order: OrderForAlert, adminUrl: string): string {
  const meals = [...order.items]
    .sort(
      (a, b) =>
        a.deliveryDate.getTime() - b.deliveryDate.getTime() ||
        (a.deliveryTime ?? "").localeCompare(b.deliveryTime ?? ""),
    )
    .map((item) => {
      const time = item.deliveryTime ? `, ${formatTime12h(item.deliveryTime)}` : "";
      return `<li style="margin-bottom:6px;"><strong>${formatAlertDate(item.deliveryDate)}${time}</strong> — ${escapeHtml(item.dishNameSnapshot)}</li>`;
    })
    .join("");
  const total = `£${(order.planPriceGbpSnapshot / 100).toFixed(2)}`;
  const payment = order.paymentMethod === "cash" ? `${total} cash to collect` : `${total} paid by card`;
  const discount =
    order.discountGbp > 0 ? ` (after £${(order.discountGbp / 100).toFixed(2)} first-order discount)` : "";
  const tel = order.contactPhone.replace(/[^\d+]/g, "");
  return `
<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#2B2421;">
  <h1 style="font-size:20px;margin:0 0 12px;">New order from ${escapeHtml(order.contactName)}</h1>
  <p style="margin:0 0 12px;"><strong>${payment}</strong>${discount}<br>${escapeHtml(order.planLabelSnapshot)}</p>
  <ul style="padding-left:20px;margin:0 0 12px;">${meals}</ul>
  <p style="margin:0 0 12px;"><strong>Deliver to:</strong> ${escapeHtml(formatDeliveryAddress(order))}</p>
  <p style="margin:0 0 12px;"><strong>Phone:</strong> <a href="tel:${tel}">${escapeHtml(order.contactPhone)}</a><br>
  <strong>Email:</strong> ${escapeHtml(order.contactEmail)}</p>
  ${order.notes ? `<p style="margin:0 0 12px;"><strong>Notes:</strong> ${escapeHtml(order.notes)}</p>` : ""}
  <p style="margin:20px 0 0;"><a href="${escapeHtml(adminUrl)}" style="display:inline-block;background:#93391A;color:#FFFFFF;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:999px;">Open in Admin</a></p>
</div>`.trim();
}

function formatAlertDate(date: Date): string {
  return date.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

/** Tells the owner a new order is in. Replying goes to the customer.
 * Never throws, so it can't affect the order or the customer's email. */
export async function sendNewOrderAlert(order: OrderForAlert, adminUrl: string): Promise<void> {
  const recipients = orderAlertRecipients();
  if (recipients.length === 0) return;
  const total = `£${(order.planPriceGbpSnapshot / 100).toFixed(2)}`;
  const meals = `${order.items.length} meal${order.items.length === 1 ? "" : "s"}`;
  const subject = `New order: ${order.contactName}, ${meals}, ${total} ${order.paymentMethod === "cash" ? "cash" : "card"}`;
  const html = buildOrderAlertHtml(order, adminUrl);
  // One message each, so a mistyped address can't stop the others.
  await Promise.all(
    recipients.map((to) =>
      sendGraphMail("sendNewOrderAlert", to, subject, html, {
        replyTo: order.contactEmail,
        importance: "high",
      }),
    ),
  );
}

type ReviewRequestEmail = {
  contactName: string;
  contactEmail: string;
  dishNames: string[];
  reviewUrl: string;
  stopUrl: string;
};

function buildReviewRequestHtml(email: ReviewRequestEmail): string {
  const firstName = escapeHtml(email.contactName.split(" ")[0]);
  const dishes = email.dishNames.map((d) => `<li style="margin-bottom:4px;">${escapeHtml(d)}</li>`).join("");
  const url = escapeHtml(email.reviewUrl);
  return `
<div style="font-family:Georgia,serif;max-width:560px;margin:0 auto;background:#FBF7EE;padding:32px;color:#2B2421;">
  <p style="color:#B04E2A;font-weight:600;margin:0 0 4px;">Weekly Table</p>
  <h1 style="font-size:22px;margin:0 0 16px;">How was your dinner, ${firstName}?</h1>
  <p style="margin:0 0 8px;">We hope you enjoyed it. Tonight we cooked:</p>
  <ul style="margin:0 0 16px;padding-left:20px;">${dishes}</ul>
  <p style="margin:0 0 20px;">It takes less than a minute to tell us how it was, and it helps us cook better for you.</p>
  <p style="margin:0 0 24px;">
    <a href="${url}" style="display:inline-block;background:#93391A;color:#FFFFFF;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:999px;">Rate your meal</a>
  </p>
  <p style="margin:0;font-size:13px;color:#2B2421B3;">
    Something not right? Call us on
    <a href="${SUPPORT_PHONE_TEL}" style="color:#93391A;font-weight:600;">${SUPPORT_PHONE_DISPLAY}</a> and we'll put it right.
  </p>
  <p style="margin:16px 0 0;font-size:12px;color:#2B2421B3;">
    We send this once after each delivery day.
    <a href="${escapeHtml(email.stopUrl)}" style="color:#2B2421B3;">Stop these emails</a>
  </p>
</div>`.trim();
}

/** "How was your dinner?" email. Returns true once Graph accepted it. */
export async function sendReviewRequestEmail(email: ReviewRequestEmail): Promise<boolean> {
  return sendGraphMail(
    "sendReviewRequestEmail",
    email.contactEmail,
    "How was your Weekly Table dinner?",
    buildReviewRequestHtml(email),
  );
}
