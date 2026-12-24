import SiteNav from "@/components/SiteNav";
import Analytics from "@/components/Analytics";
import {
  SUPPORT_PHONE_DISPLAY,
  SUPPORT_PHONE_TEL,
  SUPPORT_EMAIL_DISPLAY,
  SUPPORT_EMAIL_MAILTO,
} from "@/lib/contact";

// Shared chrome for every customer-facing page (Home, How It Works, Order,
// Contact, order confirmation) — the admin panel has its own separate
// layout under admin/(dashboard) and is untouched by this.
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-cream font-sans text-espresso antialiased">
      <SiteNav />

      <main className="flex-1">{children}</main>

      <footer className="border-t border-card-border bg-cream-dim/40 px-6 py-8 text-sm text-espresso/75">
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-3 text-center sm:flex-row sm:justify-between sm:text-left">
          <div>
            <p className="font-serif text-base font-medium text-espresso">Weekly Table</p>
            <p>Homemade food, made with care — delivered across Southend-on-Sea.</p>
          </div>
          <div className="flex flex-col items-center sm:items-end sm:gap-1">
            <a
              href={SUPPORT_PHONE_TEL}
              data-umami-event="contact"
              data-umami-event-method="phone"
              data-umami-event-location="footer"
              className="inline-flex min-h-11 items-center transition hover:text-terracotta sm:min-h-0"
            >
              {SUPPORT_PHONE_DISPLAY}
            </a>
            <a
              href={SUPPORT_EMAIL_MAILTO}
              data-umami-event="contact"
              data-umami-event-method="email"
              data-umami-event-location="footer"
              className="inline-flex min-h-11 items-center transition hover:text-terracotta sm:min-h-0"
            >
              {SUPPORT_EMAIL_DISPLAY}
            </a>
            <p>&copy; {new Date().getFullYear()} Weekly Table</p>
          </div>
        </div>
      </footer>
      <Analytics />
    </div>
  );
}
