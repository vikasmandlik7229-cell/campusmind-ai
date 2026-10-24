"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LayoutDashboard, Users, Building2, FileText, Bell, CalendarDays, BookMarked, ListChecks } from "lucide-react";
import { getCurrentUser, logout, type AuthUser } from "@/lib/api";
import Topbar from "@/components/Topbar";
import NavIcon, { type NavColor } from "@/components/NavIcon";

const NAV_ITEMS: { href: string; label: string; icon: typeof LayoutDashboard; color: NavColor }[] = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, color: "indigo" },
  { href: "/admin/users", label: "Users", icon: Users, color: "rose" },
  { href: "/admin/roll-numbers", label: "Roll Numbers", icon: ListChecks, color: "lime" },
  { href: "/admin/departments", label: "Departments", icon: Building2, color: "teal" },
  { href: "/admin/documents", label: "Documents", icon: FileText, color: "fuchsia" },
  { href: "/admin/notices", label: "Notices", icon: Bell, color: "amber" },
  { href: "/admin/timetable", label: "Timetable", icon: CalendarDays, color: "blue" },
  { href: "/librarian/books", label: "Library", icon: BookMarked, color: "cyan" },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    getCurrentUser().then((u) => {
      if (!u) {
        router.replace("/");
        return;
      }
      if (u.role !== "ADMIN") {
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
        <div className="mx-auto flex max-w-6xl gap-1 overflow-x-auto">
          {NAV_ITEMS.map(({ href, label, icon: Icon, color }) => {
            const active = href === "/admin" ? pathname === href : pathname.startsWith(href);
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
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
