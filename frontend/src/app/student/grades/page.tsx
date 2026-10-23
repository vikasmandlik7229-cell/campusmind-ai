"use client";

import { useEffect, useState } from "react";
import { getMyGrades, type StudentGrade } from "@/lib/api";

function gradeColor(percent: number) {
  if (percent < 40) return "text-red-600";
  if (percent < 60) return "text-amber-600";
  return "text-emerald-600";
}

export default function StudentGradesPage() {
  const [grades, setGrades] = useState<StudentGrade[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getMyGrades()
      .then((res) => setGrades(res.grades))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load grades"));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Grades</h1>
        <p className="text-sm text-slate-500">Your marks for each exam.</p>
      </div>

      {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
        {!grades ? (
          <p className="p-5 text-sm text-slate-400">Loading…</p>
        ) : grades.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">No grades recorded yet.</p>
        ) : (
          grades.map((g) => (
            <div key={g.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div>
                <p className="text-sm font-medium text-slate-800">{g.subject}</p>
                <p className="text-xs text-slate-400">
                  {g.examTitle} · {g.examDate}
                </p>
              </div>
              <div className="text-right">
                <p className={`text-sm font-semibold ${gradeColor(g.percent)}`}>
                  {g.marksObtained} / {g.maxMarks}
                </p>
                <p className="text-xs text-slate-400">{g.percent}%</p>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
