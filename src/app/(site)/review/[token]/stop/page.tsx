import type { Metadata } from "next";
import StopEmails from "./StopEmails";

export const metadata: Metadata = {
  title: "Review emails | Weekly Table",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

// Linked from the bottom of every review email. Asks for a button press
// rather than stopping on page load, because email security scanners open
// links automatically.
export default async function StopPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <StopEmails token={token} />;
}
