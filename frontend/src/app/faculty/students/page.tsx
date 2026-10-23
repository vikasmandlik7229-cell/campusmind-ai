"use client";

import { useEffect, useState } from "react";
import { getFacultyStudents, type FacultyStudent } from "@/lib/api";

function attendanceColor(percent: number | null) {
  if (percent === null) return "text-slate-400";
  if (percent < 75) return "text-red-600";
  if (percent < 85) return "text-amber-600";
  return "text-emerald-600";
}

export default function FacultyStudentsPage() {
  const [students, setStudents] = useState<FacultyStudent[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getFacultyStudents()
      .then((res) => setStudents(res.students))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load students"));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">My Students</h1>
        <p className="text-sm text-slate-500">Students in your department and their current attendance.</p>
      </div>

      {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        {!students ? (
          <p className="p-5 text-sm text-slate-400">Loading…</p>
        ) : students.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">No students found.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs text-slate-400">
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Roll Number</th>
                <th className="px-4 py-3 font-medium">Year/Sem/Sec</th>
                <th className="px-4 py-3 font-medium">Attendance</th>
              </tr>
            </thead>
            <tbody>
              {students.map((s) => (
                <tr key={s.rollNumber} className="border-b border-slate-50 last:border-0">
                  <td className="px-4 py-3 font-medium text-slate-800">{s.name}</td>
                  <td className="px-4 py-3 text-slate-600">{s.rollNumber}</td>
                  <td className="px-4 py-3 text-slate-600">
                    Y{s.year} / S{s.semester} / {s.section}
                  </td>
                  <td className={`px-4 py-3 font-semibold ${attendanceColor(s.attendancePercent)}`}>
                    {s.attendancePercent !== null ? `${s.attendancePercent}%` : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
