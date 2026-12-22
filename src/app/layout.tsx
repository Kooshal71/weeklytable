import type { Metadata, Viewport } from "next";
import { Newsreader, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

// Loaded globally so the CSS variables exist everywhere, but the
// font-family/color utilities themselves are only applied on the
// customer-facing page wrappers (see page.tsx, order-confirmed/page.tsx) —
// the admin panel intentionally keeps its existing plain styling.
const newsreader = Newsreader({
  subsets: ["latin"],
  variable: "--font-newsreader",
  weight: ["500", "600"],
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "Weekly Table",
  description:
    "Homemade food, made with care, delivered hot across Southend-on-Sea, 7 days a week.",
};

const ICON_NAMES = [
  "add_shopping_cart", "block", "calendar_month", "call", "chat", "check",
  "check_circle", "close", "credit_card", "delivery_dining", "error", "event",
  "event_busy", "grid_view", "info", "location_on", "lock", "mail", "menu",
  "payments", "restaurant_menu", "schedule", "search", "search_off", "sell",
];

// viewportFit "cover" lets the order page's fixed bottom bar pad itself
// clear of the iPhone home indicator with env(safe-area-inset-bottom).
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#FBF7EE",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en-GB">
      <head>
        {/* Icons (src/components/Icon.tsx). Only the icons listed in
            ICON_NAMES are downloaded, at the one style Icon uses: ~4 KB
            instead of ~4 MB for the full set. A new icon must be added to
            ICON_NAMES (alphabetical) or it will show as its name.
            display=block hides icon names instead of flashing them as text. */}
        <link
          rel="stylesheet"
          href={`https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20,400,0,0&icon_names=${ICON_NAMES.join(",")}&display=block`}
        />
      </head>
      <body className={`${newsreader.variable} ${jakarta.variable}`}>
        {children}
      </body>
    </html>
  );
}
