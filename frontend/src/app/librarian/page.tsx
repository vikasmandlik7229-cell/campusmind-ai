"use client";

import Link from "next/link";
import { ScanLine, BookMarked, BarChart3 } from "lucide-react";

const ACTIONS = [
  {
    href: "/librarian/scan",
    label: "Scan Library Card",
    description: "Use the camera to check students in and out of the library.",
    icon: ScanLine,
    color: "bg-blue-50 text-blue-600",
  },
  {
    href: "/librarian/books",
    label: "Manage Books",
    description: "Add books and copies, issue and return loans.",
    icon: BookMarked,
    color: "bg-emerald-50 text-emerald-600",
  },
  {
    href: "/librarian/analytics",
    label: "Analytics",
    description: "Visitor trends, peak hours, borrowing stats and overdue books.",
    icon: BarChart3,
    color: "bg-violet-50 text-violet-600",
  },
];

export default function LibrarianDashboardPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Librarian Dashboard</h1>
        <p className="text-sm text-slate-500">Scan students in/out, manage the catalog, and review library analytics.</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {ACTIONS.map(({ href, label, description, icon: Icon, color }) => (
          <Link
            key={href}
            href={href}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md"
          >
            <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${color}`}>
              <Icon size={19} />
            </div>
            <p className="mt-3 text-sm font-semibold text-slate-800">{label}</p>
            <p className="mt-1 text-xs text-slate-400">{description}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
