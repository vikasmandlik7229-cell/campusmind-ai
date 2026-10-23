"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LayoutDashboard, Bell, FileText, Users, Bot, ClipboardCheck, ClipboardList, GraduationCap } from "lucide-react";
import { canAccessRolePage, getCurrentUser, logout, type AuthUser } from "@/lib/api";
import Topbar from "@/components/Topbar";
import NavIcon, { type NavColor } from "@/components/NavIcon";

const NAV_ITEMS: { href: string; label: string; icon: typeof LayoutDashboard; color: NavColor }[] = [
  { href: "/faculty", label: "Dashboard", icon: LayoutDashboard, color: "indigo" },
  { href: "/faculty/attendance", label: "Attendance", icon: ClipboardCheck, color: "emerald" },
  { href: "/faculty/assignments", label: "Assignments", icon: ClipboardList, color: "orange" },
  { href: "/faculty/exams", label: "Exams", icon: GraduationCap, color: "rose" },
  { href: "/faculty/notices", label: "Notices", icon: Bell, color: "amber" },
  { href: "/faculty/documents", label: "Study Material", icon: FileText, color: "fuchsia" },
  { href: "/faculty/students", label: "My Students", icon: Users, color: "sky" },
  { href: "/faculty/assistant", label: "AI Assistant", icon: Bot, color: "violet" },
];

export default function FacultyLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    getCurrentUser().then((u) => {
      if (!u) {
        router.replace("/");
        return;
      }
      if (!canAccessRolePage(u.role, "FACULTY")) {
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
            const active = href === "/faculty" ? pathname === href : pathname.startsWith(href);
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
