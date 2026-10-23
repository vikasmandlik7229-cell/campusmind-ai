"use client";

import { useEffect, useState } from "react";
import { getTodayClasses, getClassRoster, markAttendance, type TodayClass, type RosterStudent } from "@/lib/api";
import { CheckCircle2, ChevronLeft, Users } from "lucide-react";
import Toast, { type ToastMessage } from "@/components/Toast";

/** The user's local calendar day as "YYYY-MM-DD" — attendance is always taken for "today" as the
 * faculty member sees it on their own device, not the server's timezone. */
function todayISO() {
  const d = new Date();
  const offsetMs = d.getTimezoneOffset() * 60_000;
  return new Date(d.getTime() - offsetMs).toISOString().slice(0, 10);
}

export default function FacultyAttendancePage() {
  const date = todayISO();
  const [classes, setClasses] = useState<TodayClass[] | null>(null);
  const [selected, setSelected] = useState<TodayClass | null>(null);
  const [roster, setRoster] = useState<RosterStudent[] | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [saving, setSaving] = useState(false);

  function loadClasses() {
    getTodayClasses(date)
      .then((res) => setClasses(res.classes))
      .catch((err) => setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Failed to load classes" }));
  }

  useEffect(() => {
    loadClasses();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function openClass(cls: TodayClass) {
    setSelected(cls);
    setRoster(null);
    getClassRoster(cls.id, date)
      .then((res) => setRoster(res.students))
      .catch((err) => setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Failed to load roster" }));
  }

  function toggleStatus(studentId: string) {
    setRoster((prev) =>
      prev ? prev.map((s) => (s.studentId === studentId ? { ...s, status: s.status === "PRESENT" ? "ABSENT" : "PRESENT" } : s)) : prev,
    );
  }

  function markAllPresent() {
    setRoster((prev) => (prev ? prev.map((s) => ({ ...s, status: "PRESENT" as const })) : prev));
  }

  async function saveAttendance() {
    if (!selected || !roster) return;
    setSaving(true);
    try {
      await markAttendance(
        selected.id,
        date,
        roster.map((s) => ({ studentId: s.studentId, status: s.status })),
      );
      setToast({ id: Date.now(), type: "success", title: "Attendance saved" });
      setSelected(null);
      setRoster(null);
      loadClasses();
    } catch (err) {
      setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Failed to save attendance" });
    } finally {
      setSaving(false);
    }
  }

  if (selected) {
    const presentCount = roster?.filter((s) => s.status === "PRESENT").length ?? 0;
    return (
      <div className="space-y-5">
        <button onClick={() => setSelected(null)} className="flex items-center gap-1 text-sm font-medium text-indigo-600 hover:text-indigo-800">
          <ChevronLeft size={16} /> Back to today's classes
        </button>

        <div>
          <h1 className="text-xl font-bold text-slate-900">{selected.subject}</h1>
          <p className="text-sm text-slate-500">
            {selected.startTime}-{selected.endTime} · {selected.department} Y{selected.year} S{selected.semester} {selected.section} · {selected.room}
          </p>
        </div>

        {!roster ? (
          <p className="text-sm text-slate-400">Loading roster…</p>
        ) : (
          <>
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-500">
                {presentCount} / {roster.length} present
              </p>
              <button onClick={markAllPresent} className="text-sm font-medium text-indigo-600 hover:text-indigo-800">
                Mark all present
              </button>
            </div>

            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
              {roster.map((s) => (
                <button
                  key={s.studentId}
                  onClick={() => toggleStatus(s.studentId)}
                  className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-slate-50"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-800">{s.name}</p>
                    <p className="text-xs text-slate-400">{s.rollNumber}</p>
                  </div>
                  <span
                    className={
                      "rounded-full px-3 py-1 text-xs font-semibold " +
                      (s.status === "PRESENT" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-600")
                    }
                  >
                    {s.status === "PRESENT" ? "Present" : "Absent"}
                  </span>
                </button>
              ))}
            </div>

            <button
              onClick={saveAttendance}
              disabled={saving}
              className="w-full rounded-lg bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save Attendance"}
            </button>
          </>
        )}

        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Today's Classes</h1>
        <p className="text-sm text-slate-500">Mark attendance for each scheduled class.</p>
      </div>

      {!classes ? (
        <p className="text-sm text-slate-400">Loading…</p>
      ) : classes.length === 0 ? (
        <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-500 shadow-sm">
          No classes scheduled for you today.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {classes.map((cls) => {
            const fullyMarked = cls.markedCount >= cls.totalStudents && cls.totalStudents > 0;
            return (
              <button
                key={cls.id}
                onClick={() => openClass(cls)}
                className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm hover:border-indigo-300"
              >
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-slate-800">{cls.subject}</p>
                  {fullyMarked && <CheckCircle2 size={18} className="text-emerald-500" />}
                </div>
                <p className="text-xs text-slate-400">
                  {cls.startTime}-{cls.endTime} · {cls.room}
                </p>
                <p className="text-xs text-slate-400">
                  {cls.department} Y{cls.year} S{cls.semester} {cls.section}
                </p>
                <div className="mt-1 flex items-center gap-1.5 text-xs font-medium text-slate-500">
                  <Users size={13} />
                  {cls.markedCount} / {cls.totalStudents} marked
                </div>
              </button>
            );
          })}
        </div>
      )}

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
