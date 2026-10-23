"use client";

import { useEffect, useState } from "react";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine } from "recharts";
import { getAttendance, type AttendanceData } from "@/lib/api";

const EMERALD = "#059669";
const GRID = "#e2e8f0";
const AXIS = "#94a3b8";
const AXIS_STYLE = { fontSize: 11, fill: AXIS };

function barColor(percent: number) {
  if (percent < 75) return "bg-red-500";
  if (percent < 85) return "bg-amber-500";
  return "bg-emerald-500";
}

function shortDate(iso: string) {
  return new Date(iso + "T00:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export default function AttendancePage() {
  const [data, setData] = useState<AttendanceData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getAttendance()
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load attendance"));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Attendance</h1>
        <p className="text-sm text-slate-500">Your subject-wise attendance record.</p>
      </div>

      {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {!data ? (
        <p className="text-sm text-slate-400">Loading…</p>
      ) : (
        <>
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Overall Attendance</p>
            <p className={"mt-1 text-3xl font-bold " + (data.overallPercent !== null && data.overallPercent < 75 ? "text-red-600" : "text-emerald-600")}>
              {data.overallPercent !== null ? `${data.overallPercent}%` : "No records yet"}
            </p>
            {data.overallPercent !== null && data.overallPercent < 75 && (
              <p className="mt-1 text-xs text-red-600">Below the 75% minimum required for exam eligibility.</p>
            )}
          </div>

          {data.weeklyTrend.length > 1 && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="mb-4 font-semibold">Weekly Trend</h2>
              <ResponsiveContainer width="100%" height={200}>
                <LineChart data={data.weeklyTrend.map((w) => ({ ...w, label: shortDate(w.weekStart) }))} margin={{ left: -20, right: 10 }}>
                  <CartesianGrid vertical={false} stroke={GRID} />
                  <XAxis dataKey="label" tick={AXIS_STYLE} axisLine={{ stroke: GRID }} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={AXIS_STYLE} axisLine={false} tickLine={false} width={32} />
                  <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: GRID }} formatter={(v) => [`${v}%`, "Attendance"]} />
                  <ReferenceLine y={75} stroke="#f87171" strokeDasharray="4 4" />
                  <Line type="monotone" dataKey="percent" name="Attendance" stroke={EMERALD} strokeWidth={2} dot={{ r: 3, fill: EMERALD }} />
                </LineChart>
              </ResponsiveContainer>
              <p className="mt-1 text-xs text-slate-400">Dashed line marks the 75% exam-eligibility threshold.</p>
            </div>
          )}

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-4 font-semibold">By Subject</h2>
            <div className="space-y-4">
              {data.subjects.map((s) => (
                <div key={s.subject}>
                  <div className="mb-1 flex items-center justify-between text-sm">
                    <span className="font-medium text-slate-700">{s.subject}</span>
                    <span className="text-slate-500">
                      {s.present}/{s.total} · {s.percent}%
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100">
                    <div className={`h-2 rounded-full ${barColor(s.percent)}`} style={{ width: `${s.percent}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
