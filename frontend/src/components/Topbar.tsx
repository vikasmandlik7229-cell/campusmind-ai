"use client";

import Link from "next/link";
import { Menu, Search } from "lucide-react";
import type { AuthUser } from "@/lib/api";
import Logo from "./Logo";
import NotificationBell from "./NotificationBell";

function initials(name: string) {
  return name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export default function Topbar({
  user,
  onLogout,
  simple = false,
  onMenuClick,
}: {
  user: AuthUser;
  onLogout: () => void | Promise<void>;
  simple?: boolean;
  onMenuClick?: () => void;
}) {
  if (simple) {
    return (
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-4 sm:px-6">
        <Logo />
        <div className="flex items-center gap-2 sm:gap-4">
          <span className="hidden text-sm text-slate-500 sm:inline">
            {user.name} · {user.role}
          </span>
          <button onClick={onLogout} className="rounded-md border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50">
            Log out
          </button>
        </div>
      </header>
    );
  }

  return (
    <header className="flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3.5 sm:px-6">
      <button
        onClick={onMenuClick}
        className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden"
        aria-label="Open menu"
      >
        <Menu size={20} />
      </button>

      <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg bg-slate-100 px-3 py-2 sm:max-w-md">
        <Search size={16} className="shrink-0 text-slate-400" />
        <input
          type="text"
          placeholder="Search..."
          className="w-full min-w-0 bg-transparent text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none"
          disabled
        />
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:gap-4">
        <NotificationBell />

        <Link href="/student/profile" className="flex items-center gap-2">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-sm font-semibold text-white">
            {initials(user.name)}
          </div>
          <div className="hidden text-left sm:block">
            <p className="text-sm font-medium leading-tight text-slate-800">{user.name}</p>
            <p className="text-xs leading-tight text-slate-400">{user.role}</p>
          </div>
        </Link>
      </div>
    </header>
  );
}
