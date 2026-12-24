import AdminNav from "@/components/admin/AdminNav";
import LogoutButton from "@/components/admin/LogoutButton";
import { requireAdminSession } from "@/lib/dal";

export default async function AdminDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Authoritative check — see src/proxy.ts for the optimistic redirect and
  // src/lib/dal.ts for why both exist.
  const session = await requireAdminSession();

  const navLinks = [
    ...(session.role !== "delivery"
      ? [{ href: "/admin/orders", label: "Orders" }]
      : []),
    { href: "/admin/orders/upcoming", label: "Upcoming deliveries" },
    ...(session.role === "owner"
      ? [
          { href: "/admin/dishes", label: "Dishes" },
          { href: "/admin/plans", label: "Plans" },
          { href: "/admin/feedback", label: "Feedback" },
          { href: "/admin/settings", label: "Settings" },
          { href: "/admin/users", label: "Admin users" },
        ]
      : []),
  ];

  return (
    <div className="min-h-screen">
      <header className="flex flex-col gap-2 border-b border-neutral-200 px-4 py-2 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-3 print:hidden">
        <AdminNav links={navLinks} />
        <div className="flex items-center justify-between gap-3 text-sm text-neutral-700 sm:justify-end">
          <span className="truncate">
            {session.email} <span className="text-neutral-600">({session.role})</span>
          </span>
          <LogoutButton />
        </div>
      </header>
      <main className="p-4 sm:p-6 print:p-0">{children}</main>
    </div>
  );
}
