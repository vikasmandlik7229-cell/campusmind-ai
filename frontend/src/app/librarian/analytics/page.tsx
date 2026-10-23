"use client";

import { useEffect, useState } from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { Users, Calendar, Clock3, Timer, BookMarked, AlertTriangle } from "lucide-react";
import { getLibraryAnalytics, type LibraryAnalytics } from "@/lib/api";

const INDIGO = "#4f46e5";
const GRID = "#e2e8f0";
const AXIS = "#94a3b8";
const AXIS_STYLE = { fontSize: 11, fill: AXIS };

function shortDate(iso: string) {
  return new Date(iso + "T00:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function shortMonth(iso: string) {
  return new Date(iso + "-01T00:00:00").toLocaleDateString(undefined, { month: "short", year: "2-digit" });
}

function hourLabel(hour: number) {
  if (hour === 0) return "12am";
  if (hour === 12) return "12pm";
  return hour < 12 ? `${hour}am` : `${hour - 12}pm`;
}

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="mb-4 font-semibold text-slate-800">{title}</h2>
      {children}
    </div>
  );
}

function StatTile({
  label,
  value,
  icon: Icon,
  tone = "default",
}: {
  label: string;
  value: string | number;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  tone?: "default" | "warning";
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2 text-slate-400">
        <Icon size={14} />
        <span className="text-xs font-medium">{label}</span>
      </div>
      <p className={"mt-1.5 text-2xl font-bold " + (tone === "warning" && Number(value) > 0 ? "text-red-600" : "text-slate-900")}>
        {value}
      </p>
    </div>
  );
}

export default function LibraryAnalyticsPage() {
  const [data, setData] = useState<LibraryAnalytics | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getLibraryAnalytics()
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load analytics"));
  }, []);

  if (error) return <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>;
  if (!data) return <p className="text-sm text-slate-400">Loading…</p>;

  const daily = data.dailyVisits.map((d) => ({ ...d, label: shortDate(d.date) }));
  const weekly = data.weeklyVisits.map((w) => ({ ...w, label: shortDate(w.weekStart) }));
  const monthly = data.monthlyVisits.map((m) => ({ ...m, label: shortMonth(m.month) }));
  const hours = data.peakHours.map((h) => ({ ...h, label: hourLabel(h.hour) }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Library Analytics</h1>
        <p className="text-sm text-slate-500">Visitor trends, peak hours, and borrowing statistics.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <StatTile label="Total Visits" value={data.totals.totalVisits} icon={Users} />
        <StatTile label="Visits Today" value={data.totals.visitsToday} icon={Calendar} />
        <StatTile label="Visits This Month" value={data.totals.visitsThisMonth} icon={Calendar} />
        <StatTile label="Avg Duration" value={`${data.totals.avgDurationMinutes}m`} icon={Timer} />
        <StatTile label="Active Issues" value={data.totals.activeIssues} icon={BookMarked} />
        <StatTile label="Overdue Books" value={data.totals.overdueIssues} icon={AlertTriangle} tone="warning" />
      </div>

      <ChartCard title="Daily Visitors (last 14 days)">
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={daily} margin={{ left: -20, right: 10 }}>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="label" tick={AXIS_STYLE} axisLine={{ stroke: GRID }} tickLine={false} interval={1} />
            <YAxis allowDecimals={false} tick={AXIS_STYLE} axisLine={false} tickLine={false} width={28} />
            <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: GRID }} />
            <Line type="monotone" dataKey="count" name="Visits" stroke={INDIGO} strokeWidth={2} dot={{ r: 3, fill: INDIGO }} />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ChartCard title="Weekly Visitors (last 8 weeks)">
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={weekly} margin={{ left: -20, right: 10 }}>
              <CartesianGrid vertical={false} stroke={GRID} />
              <XAxis dataKey="label" tick={AXIS_STYLE} axisLine={{ stroke: GRID }} tickLine={false} />
              <YAxis allowDecimals={false} tick={AXIS_STYLE} axisLine={false} tickLine={false} width={28} />
              <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: GRID }} />
              <Bar dataKey="count" name="Visits" fill={INDIGO} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Monthly Visitors (last 6 months)">
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={monthly} margin={{ left: -20, right: 10 }}>
              <CartesianGrid vertical={false} stroke={GRID} />
              <XAxis dataKey="label" tick={AXIS_STYLE} axisLine={{ stroke: GRID }} tickLine={false} />
              <YAxis allowDecimals={false} tick={AXIS_STYLE} axisLine={false} tickLine={false} width={28} />
              <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: GRID }} />
              <Bar dataKey="count" name="Visits" fill={INDIGO} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <ChartCard title="Peak Library Hours">
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={hours} margin={{ left: -20, right: 10 }}>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="label" tick={AXIS_STYLE} axisLine={{ stroke: GRID }} tickLine={false} interval={1} />
            <YAxis allowDecimals={false} tick={AXIS_STYLE} axisLine={false} tickLine={false} width={28} />
            <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: GRID }} />
            <Bar dataKey="count" name="Visits" fill={INDIGO} radius={[3, 3, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <ChartCard title="Most Active Students">
          {data.mostActiveStudents.length === 0 ? (
            <p className="text-sm text-slate-400">No visit data yet.</p>
          ) : (
            <ResponsiveContainer width="100%" height={Math.max(data.mostActiveStudents.length * 36, 100)}>
              <BarChart data={data.mostActiveStudents} layout="vertical" margin={{ left: 10, right: 20 }}>
                <CartesianGrid horizontal={false} stroke={GRID} />
                <XAxis type="number" allowDecimals={false} tick={AXIS_STYLE} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="name" tick={AXIS_STYLE} axisLine={false} tickLine={false} width={90} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: GRID }} />
                <Bar dataKey="count" name="Visits" fill={INDIGO} radius={[0, 4, 4, 0]} barSize={16} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard title="Most Borrowed Books">
          {data.mostBorrowedBooks.length === 0 ? (
            <p className="text-sm text-slate-400">No borrowing data yet.</p>
          ) : (
            <ResponsiveContainer width="100%" height={Math.max(data.mostBorrowedBooks.length * 36, 100)}>
              <BarChart data={data.mostBorrowedBooks} layout="vertical" margin={{ left: 10, right: 20 }}>
                <CartesianGrid horizontal={false} stroke={GRID} />
                <XAxis type="number" allowDecimals={false} tick={AXIS_STYLE} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="title" tick={AXIS_STYLE} axisLine={false} tickLine={false} width={90} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: GRID }} />
                <Bar dataKey="count" name="Issues" fill={INDIGO} radius={[0, 4, 4, 0]} barSize={16} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard title="Most Borrowed Categories">
          {data.mostBorrowedCategories.length === 0 ? (
            <p className="text-sm text-slate-400">No borrowing data yet.</p>
          ) : (
            <ResponsiveContainer width="100%" height={Math.max(data.mostBorrowedCategories.length * 36, 100)}>
              <BarChart data={data.mostBorrowedCategories} layout="vertical" margin={{ left: 10, right: 20 }}>
                <CartesianGrid horizontal={false} stroke={GRID} />
                <XAxis type="number" allowDecimals={false} tick={AXIS_STYLE} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="category" tick={AXIS_STYLE} axisLine={false} tickLine={false} width={90} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: GRID }} />
                <Bar dataKey="count" name="Issues" fill={INDIGO} radius={[0, 4, 4, 0]} barSize={16} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
      </div>
    </div>
  );
}
