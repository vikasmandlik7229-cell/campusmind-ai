"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LayoutDashboard, ScanLine, BookMarked, BarChart3, IndianRupee, IdCard } from "lucide-react";
import { canAccessRolePage, getCurrentUser, logout, type AuthUser } from "@/lib/api";
import Topbar from "@/components/Topbar";
import NavIcon, { type NavColor } from "@/components/NavIcon";

const NAV_ITEMS: { href: string; label: string; icon: typeof LayoutDashboard; color: NavColor }[] = [
  { href: "/librarian", label: "Dashboard", icon: LayoutDashboard, color: "indigo" },
  { href: "/librarian/scan", label: "Scan", icon: ScanLine, color: "lime" },
  { href: "/librarian/books", label: "Books", icon: BookMarked, color: "yellow" },
  { href: "/librarian/card-requests", label: "Card Requests", icon: IdCard, color: "cyan" },
  { href: "/librarian/fines", label: "Fines", icon: IndianRupee, color: "rose" },
  { href: "/librarian/analytics", label: "Analytics", icon: BarChart3, color: "pink" },
];

export default function LibrarianLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    getCurrentUser().then((u) => {
      if (!u) {
        router.replace("/");
        return;
      }
      if (!canAccessRolePage(u.role, "LIBRARIAN")) {
        router.replace(`/${u.role.toLowerCase()}`);
        return;
      }
      setUser(u);
    });
  }, [router]);

  async function handleLogout() {
    await logout();
    router.replace("/");
  }

  if (!user) return null;

  return (
    <div className="min-h-screen bg-slate-50">
      <Topbar user={user} onLogout={handleLogout} simple />
      <nav className="border-b border-slate-200 bg-white px-4 sm:px-6">
        <div className="mx-auto flex max-w-5xl gap-1 overflow-x-auto">
          {NAV_ITEMS.map(({ href, label, icon: Icon, color }) => {
            const active = href === "/librarian" ? pathname === href : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={
                  "group flex shrink-0 items-center gap-2 border-b-2 px-2.5 py-2.5 text-sm font-medium transition-all duration-200 " +
                  (active ? "border-indigo-600 text-slate-900" : "border-transparent text-slate-500 hover:border-slate-200 hover:text-slate-800")
                }
              >
                <NavIcon icon={Icon} color={color} active={active} size="sm" />
                {label}
              </Link>
            );
          })}
        </div>
      </nav>
      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
