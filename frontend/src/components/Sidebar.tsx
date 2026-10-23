"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Bot,
  CalendarDays,
  ClipboardCheck,
  Bell,
  BookOpen,
  ClipboardList,
  FileText,
  User,
  LogOut,
  GraduationCap,
  Award,
} from "lucide-react";
import Logo from "./Logo";
import NavIcon, { type NavColor } from "./NavIcon";

const NAV_ITEMS: { href: string; label: string; icon: typeof LayoutDashboard; color: NavColor }[] = [
  { href: "/student", label: "Dashboard", icon: LayoutDashboard, color: "indigo" },
  { href: "/student/assistant", label: "AI Assistant", icon: Bot, color: "violet" },
  { href: "/student/timetable", label: "Timetable", icon: CalendarDays, color: "blue" },
  { href: "/student/attendance", label: "Attendance", icon: ClipboardCheck, color: "emerald" },
  { href: "/student/exams", label: "Exams", icon: GraduationCap, color: "rose" },
  { href: "/student/grades", label: "Grades", icon: Award, color: "teal" },
  { href: "/student/notices", label: "Notices", icon: Bell, color: "amber" },
  { href: "/student/library", label: "Library", icon: BookOpen, color: "cyan" },
  { href: "/student/assignments", label: "Assignments", icon: ClipboardList, color: "orange" },
  { href: "/student/documents", label: "Documents", icon: FileText, color: "fuchsia" },
  { href: "/student/profile", label: "Profile", icon: User, color: "slate" },
];

export default function Sidebar({
  onLogout,
  open,
  onClose,
}: {
  onLogout: () => void | Promise<void>;
  open: boolean;
  onClose: () => void;
}) {
  const pathname = usePathname();

  return (
    <>
      {/* Backdrop — mobile only, shown while the drawer is open */}
      {open && <div className="fixed inset-0 z-40 bg-slate-900/30 lg:hidden" onClick={onClose} aria-hidden />}

      <aside
        className={
          "fixed inset-y-0 left-0 z-50 flex h-screen w-64 shrink-0 flex-col border-r border-slate-200 " +
          "bg-white px-4 py-5 transition-transform duration-200 ease-in-out " +
          "lg:static lg:translate-x-0 " +
          (open ? "translate-x-0" : "-translate-x-full")
        }
      >
        <div className="px-2">
          <Logo />
        </div>

        <nav className="mt-8 flex-1 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map(({ href, label, icon: Icon, color }) => {
            const active = href === "/student" ? pathname === href : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                onClick={onClose}
                className={
                  "group flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium transition-all duration-200 " +
                  (active ? "bg-slate-50 text-slate-900" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900")
                }
              >
                <NavIcon icon={Icon} color={color} active={active} />
                {label}
              </Link>
            );
          })}
        </nav>

        <button
          onClick={onLogout}
          className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-500 hover:bg-slate-50"
        >
          <LogOut size={18} strokeWidth={2} />
          Logout
        </button>
      </aside>
    </>
  );
}
