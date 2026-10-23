"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Bot,
  CalendarDays,
  ClipboardCheck,
  Bell,
  BookOpen,
  ClipboardList,
  IdCard,
  FileText,
  ScrollText,
  GraduationCap,
  ArrowRight,
  CalendarClock,
  MessageCircle,
} from "lucide-react";
import {
  getStudentDashboard,
  getNotices,
  getTimetable,
  getAssignments,
  type StudentDashboardData,
  type Notice,
  type TimetableEntry,
  type Assignment,
} from "@/lib/api";

const QUICK_ACTIONS = [
  { href: "/student/assistant", label: "Ask AI", subtitle: "Get instant answers", icon: Bot, color: "blue" },
  { href: "/student/timetable", label: "View Timetable", subtitle: "Your class schedule", icon: CalendarDays, color: "green" },
  { href: "/student/attendance", label: "Check Attendance", subtitle: "Track your attendance", icon: ClipboardCheck, color: "violet" },
  { href: "/student/library", label: "Library", subtitle: "Books, history & more", icon: BookOpen, color: "amber" },
  { href: "/student/notices", label: "Notices", subtitle: "Latest college updates", icon: Bell, color: "red" },
  { href: "/student/assignments", label: "Assignments", subtitle: "View & submit", icon: ClipboardList, color: "teal" },
] as const;

const COLOR_CLASSES: Record<string, string> = {
  blue: "bg-blue-50 text-blue-600",
  green: "bg-emerald-50 text-emerald-600",
  violet: "bg-violet-50 text-violet-600",
  amber: "bg-amber-50 text-amber-600",
  red: "bg-red-50 text-red-600",
  teal: "bg-teal-50 text-teal-600",
};

const QUICK_LINKS = [
  { href: "/student/library", label: "Library Card", icon: IdCard },
  { href: "/student/documents", label: "Student Documents", icon: FileText },
  { href: "/student/assistant?q=" + encodeURIComponent("What scholarships am I eligible for?"), label: "Scholarships", icon: GraduationCap },
  { href: "/student/assistant?q=" + encodeURIComponent("What are the college and hostel rules?"), label: "College Rules", icon: ScrollText },
];

const DAY_ABBR: Record<string, string> = {
  Sunday: "Sun",
  Monday: "Mon",
  Tuesday: "Tue",
  Wednesday: "Wed",
  Thursday: "Thu",
  Friday: "Fri",
  Saturday: "Sat",
};

function initials(name: string) {
  return name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
}

function attendanceColor(percent: number | null) {
  if (percent === null) return "text-slate-400";
  if (percent < 75) return "text-red-600";
  if (percent < 85) return "text-amber-600";
  return "text-emerald-600";
}

export default function StudentOverviewPage() {
  const [data, setData] = useState<StudentDashboardData | null>(null);
  const [examNotices, setExamNotices] = useState<Notice[]>([]);
  const [weekEntries, setWeekEntries] = useState<TimetableEntry[] | null>(null);
  const [assignments, setAssignments] = useState<Assignment[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getStudentDashboard()
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load dashboard"));

    getNotices()
      .then((res) => setExamNotices(res.notices.filter((n) => n.category === "EXAM").slice(0, 3)))
      .catch(() => undefined);

    getTimetable()
      .then((res) => setWeekEntries(res.entries))
      .catch(() => undefined);

    getAssignments()
      .then((res) => setAssignments(res.assignments.slice(0, 3)))
      .catch(() => undefined);
  }, []);

  const firstName = data?.name.split(" ")[0] ?? "";
  const greeting = (() => {
    const h = new Date().getHours();
    if (h < 12) return "Good Morning";
    if (h < 17) return "Good Afternoon";
    return "Good Evening";
  })();

  const todayName = new Date().toLocaleDateString(undefined, { weekday: "long" });
  const weekByDay = new Map<string, TimetableEntry[]>();
  for (const e of weekEntries ?? []) {
    const list = weekByDay.get(e.dayName) ?? [];
    list.push(e);
    weekByDay.set(e.dayName, list);
  }
  const weekOrder = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const weekDays = weekOrder.filter((d) => weekByDay.has(d));

  return (
    <div className="relative space-y-6 pb-16">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
            {greeting}{firstName ? `, ${firstName}!` : "!"}
          </h1>
          <p className="mt-1 text-sm text-slate-500">Here&apos;s what&apos;s happening at your college today.</p>
        </div>
        <span className="self-start rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-500 sm:self-auto">
          {new Date().toLocaleDateString(undefined, { weekday: "short", day: "2-digit", month: "short", year: "numeric" })}
        </span>
      </div>

      {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {/* Profile card */}
      {data && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-lg font-semibold text-white">
              {initials(data.name)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-semibold text-slate-900">{data.name}</p>
              <p className="truncate text-sm text-slate-500">
                {data.department} · Year {data.year}, Sem {data.semester}, Sec {data.section} · Roll {data.rollNumber}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-400">Attendance</p>
              <p className={`text-xl font-bold ${attendanceColor(data.attendancePercent)}`}>
                {data.attendancePercent !== null ? `${data.attendancePercent}%` : "—"}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Quick actions */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3">
        {QUICK_ACTIONS.map(({ href, label, subtitle, icon: Icon, color }) => (
          <Link
            key={href}
            href={href}
            className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md"
          >
            <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${COLOR_CLASSES[color]}`}>
              <Icon size={19} />
            </div>
            <p className="mt-3 text-sm font-semibold text-slate-800">{label}</p>
            <p className="text-xs text-slate-400">{subtitle}</p>
          </Link>
        ))}
      </div>

      {/* This week's timetable */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">This Week&apos;s Timetable</h2>
          <Link href="/student/timetable" className="text-xs font-medium text-indigo-600 hover:underline">
            View Full Timetable
          </Link>
        </div>

        {!weekEntries ? (
          <p className="text-sm text-slate-400">Loading…</p>
        ) : weekDays.length === 0 ? (
          <p className="text-sm text-slate-500">No timetable entries found yet.</p>
        ) : (
          <div className="-mx-1 mb-4 flex gap-2 overflow-x-auto px-1 pb-1">
            {weekDays.map((day) => {
              const count = weekByDay.get(day)?.length ?? 0;
              const isToday = day === todayName;
              return (
                <div
                  key={day}
                  className={
                    "flex shrink-0 flex-col items-center rounded-lg border px-3 py-2 text-center " +
                    (isToday ? "border-indigo-200 bg-indigo-50" : "border-slate-100")
                  }
                >
                  <span className={"text-xs font-semibold " + (isToday ? "text-indigo-700" : "text-slate-600")}>
                    {DAY_ABBR[day] ?? day.slice(0, 3)}
                  </span>
                  <span className="mt-1 text-[11px] text-slate-400">{count} class{count === 1 ? "" : "es"}</span>
                </div>
              );
            })}
          </div>
        )}

        {!data ? (
          <p className="text-sm text-slate-400">Loading today&apos;s classes…</p>
        ) : data.todaysClasses.length === 0 ? (
          <p className="text-sm text-slate-500">No classes scheduled today.</p>
        ) : (
          <ul className="space-y-3">
            {data.todaysClasses.map((c, i) => (
              <li key={i} className="flex items-center justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium text-slate-800">{c.subject}</p>
                  <p className="text-xs text-slate-400">{c.room}</p>
                </div>
                <span className="shrink-0 text-xs text-slate-500">{c.time}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">Recent Notices</h2>
            <Link href="/student/notices" className="text-xs font-medium text-indigo-600 hover:underline">
              View All
            </Link>
          </div>
          {!data ? (
            <p className="text-sm text-slate-400">Loading…</p>
          ) : (
            <ul className="space-y-3">
              {data.recentNotices.map((n, i) => (
                <li key={i} className="flex items-center justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate font-medium text-slate-800">{n.title}</span>
                  <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-500">{n.category}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">Upcoming Assignments</h2>
            <Link href="/student/assignments" className="text-xs font-medium text-indigo-600 hover:underline">
              View All
            </Link>
          </div>
          {!assignments ? (
            <p className="text-sm text-slate-400">Loading…</p>
          ) : assignments.length === 0 ? (
            <p className="text-sm text-slate-500">No assignments posted yet.</p>
          ) : (
            <ul className="space-y-3">
              {assignments.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate font-medium text-slate-800">{a.title}</span>
                  <span className="flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
                    <CalendarClock size={11} />
                    {a.dueDate}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {examNotices.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 font-semibold">Upcoming Exam Notices</h2>
          <ul className="space-y-2">
            {examNotices.map((n) => (
              <li key={n.id} className="flex items-center justify-between gap-3 text-sm">
                <span className="min-w-0 truncate text-slate-700">{n.title}</span>
                <span className="shrink-0 text-xs text-slate-400">{new Date(n.createdAt).toLocaleDateString()}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 font-semibold">Quick Access</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {QUICK_LINKS.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className="flex flex-col items-center gap-2 rounded-lg border border-slate-100 py-4 text-center hover:bg-slate-50"
            >
              <Icon size={20} className="text-indigo-600" />
              <span className="text-xs font-medium text-slate-600">{label}</span>
            </Link>
          ))}
        </div>
      </div>

      <div className="flex flex-col items-start gap-4 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 p-6 text-white shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold">Your College, All in One Place</h2>
          <p className="mt-1 max-w-md text-sm text-indigo-100">
            Get answers, manage your academic life, and stay connected — all with CampusMind.
          </p>
        </div>
        <Link
          href="/student/assistant"
          className="flex shrink-0 items-center gap-1.5 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50"
        >
          Explore More <ArrowRight size={15} />
        </Link>
      </div>

      {/* Floating entry point into the AI assistant — always reachable while scrolling, since
          most students use this on a phone. */}
      <Link
        href="/student/assistant"
        className="fixed bottom-5 right-5 z-30 flex items-center gap-2 rounded-full bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-lg transition-transform hover:scale-105 hover:bg-indigo-700"
      >
        <MessageCircle size={18} />
        <span className="hidden sm:inline">Ask AI</span>
      </Link>
    </div>
  );
}
