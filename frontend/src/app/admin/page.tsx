"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Users, GraduationCap, BookOpenCheck, Building2, FileText, Bell, BookMarked, AlertTriangle, Clock3 } from "lucide-react";
import { getAdminReports, type AdminReports } from "@/lib/api";

function StatTile({
  label,
  value,
  icon: Icon,
  tone = "default",
}: {
  label: string;
  value: number;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  tone?: "default" | "warning";
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2 text-slate-400">
        <Icon size={14} />
        <span className="text-xs font-medium">{label}</span>
      </div>
      <p className={"mt-1.5 text-2xl font-bold " + (tone === "warning" && value > 0 ? "text-red-600" : "text-slate-900")}>{value}</p>
    </div>
  );
}

export default function AdminOverviewPage() {
  const [reports, setReports] = useState<AdminReports | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getAdminReports()
      .then(setReports)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load reports"));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">System Overview</h1>
        <p className="text-sm text-slate-500">College-wide stats across every module.</p>
      </div>

      {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {!reports ? (
        <p className="text-sm text-slate-400">Loading…</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <StatTile label="Students" value={reports.studentCount} icon={GraduationCap} />
          <StatTile label="Faculty" value={reports.facultyCount} icon={Users} />
          <StatTile label="Librarians" value={reports.librarianCount} icon={BookOpenCheck} />
          <StatTile label="Departments" value={reports.departmentCount} icon={Building2} />
          <StatTile label="Documents" value={reports.documentCount} icon={FileText} />
          <StatTile label="Notices" value={reports.noticeCount} icon={Bell} />
          <StatTile label="Book Copies" value={reports.bookCopyCount} icon={BookMarked} />
          <StatTile label="Active Issues" value={reports.activeIssueCount} icon={Clock3} />
          <StatTile label="Overdue Books" value={reports.overdueIssueCount} icon={AlertTriangle} tone="warning" />
          <StatTile label="Pending Reservations" value={reports.pendingReservationCount} icon={BookMarked} />
          <StatTile label="Total Library Visits" value={reports.totalLibraryVisits} icon={Clock3} />
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 font-semibold">Quick Links</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Link href="/admin/users" className="rounded-lg border border-slate-100 py-4 text-center text-sm font-medium text-slate-600 hover:bg-slate-50">
            Manage Users
          </Link>
          <Link href="/admin/departments" className="rounded-lg border border-slate-100 py-4 text-center text-sm font-medium text-slate-600 hover:bg-slate-50">
            Departments
          </Link>
          <Link href="/librarian/analytics" className="rounded-lg border border-slate-100 py-4 text-center text-sm font-medium text-slate-600 hover:bg-slate-50">
            Library Analytics
          </Link>
          <Link href="/admin/timetable" className="rounded-lg border border-slate-100 py-4 text-center text-sm font-medium text-slate-600 hover:bg-slate-50">
            Timetable
          </Link>
        </div>
      </div>
    </div>
  );
}
