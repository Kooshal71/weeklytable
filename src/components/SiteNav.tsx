"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/Icon";

const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/menu", label: "Menu" },
  { href: "/how-it-works", label: "How It Works" },
  { href: "/contact", label: "Contact" },
];

// Site header. From 640px up the links sit in a pill between the logo and
// Order now; below that they don't fit (the pill alone is ~420px), so they
// fold into a panel opened by a button, with Order now always visible.
export default function SiteNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [openedOn, setOpenedOn] = useState(pathname);

  // Close the panel whenever the page changes.
  if (open && openedOn !== pathname) setOpen(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const isCurrent = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <header className="sticky top-0 z-20 border-b border-card-border bg-cream/95 backdrop-blur-sm">
      <nav
        aria-label="Main"
        className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-2 sm:gap-3 sm:px-6 sm:py-3"
      >
        <Link href="/" className="flex min-w-0 shrink items-center">
          <Image
            src="/logo.svg"
            alt="Weekly Table"
            width={400}
            height={120}
            className="h-9 w-auto max-w-full object-contain object-left sm:h-16"
            priority
          />
        </Link>

        <div className="hidden items-center gap-1 rounded-full border border-card-border bg-white/60 px-2 py-1.5 text-sm font-bold text-espresso/85 shadow-sm sm:flex">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={isCurrent(link.href) ? "page" : undefined}
              className={`rounded-full px-4 py-1.5 transition hover:bg-terracotta/10 hover:text-terracotta-dark ${
                isCurrent(link.href) ? "bg-terracotta/10 text-terracotta-dark" : ""
              }`}
            >
              {link.label}
            </Link>
          ))}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Link
            href="/order"
            data-umami-event="cta-order"
            data-umami-event-location="header"
            className="flex min-h-11 items-center whitespace-nowrap rounded-full bg-terracotta-dark px-3 text-sm sm:px-4 font-semibold text-white shadow-sm transition hover:shadow-md"
          >
            Order now
          </Link>
          <button
            type="button"
            aria-expanded={open}
            aria-controls="site-nav-panel"
            onClick={() => {
              setOpenedOn(pathname);
              setOpen((o) => !o);
            }}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-card-border bg-white/70 text-espresso sm:hidden"
          >
            <Icon name={open ? "close" : "menu"} className="text-[22px]" />
            <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
          </button>
        </div>
      </nav>

      {open && (
        <div
          id="site-nav-panel"
          className="border-t border-card-border bg-cream px-4 pb-3 pt-1 shadow-md sm:hidden"
        >
          <ul className="flex flex-col">
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  aria-current={isCurrent(link.href) ? "page" : undefined}
                  onClick={() => setOpen(false)}
                  className={`flex min-h-12 items-center rounded-lg px-3 text-base font-semibold ${
                    isCurrent(link.href)
                      ? "bg-terracotta/10 text-terracotta-dark"
                      : "text-espresso"
                  }`}
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </header>
  );
}
