"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Admin section links. On phones they scroll sideways in one row instead
// of overflowing; the current section is highlighted (longest matching
// prefix, so Upcoming deliveries doesn't also light up Orders).
export default function AdminNav({ links }: { links: { href: string; label: string }[] }) {
  const pathname = usePathname();
  const current = links
    .filter((l) => pathname === l.href || pathname.startsWith(`${l.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  return (
    <nav aria-label="Admin" className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ul className="flex gap-1 text-sm font-medium">
        {links.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              aria-current={link.href === current ? "page" : undefined}
              className={`flex min-h-11 items-center whitespace-nowrap rounded-md px-3 ${
                link.href === current
                  ? "bg-neutral-900 text-white"
                  : "text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900"
              }`}
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
