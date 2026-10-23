"use client";

import { useEffect, useState } from "react";
import { CalendarClock, Paperclip } from "lucide-react";
import { getAssignments, downloadAssignmentFile, type Assignment } from "@/lib/api";

export default function AssignmentsPage() {
  const [assignments, setAssignments] = useState<Assignment[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getAssignments()
      .then((res) => setAssignments(res.assignments))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load assignments"));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Assignments</h1>
        <p className="text-sm text-slate-500">Assignments for your department, year and semester.</p>
      </div>

      {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <div className="space-y-3">
        {!assignments ? (
          <p className="text-sm text-slate-400">Loading…</p>
        ) : assignments.length === 0 ? (
          <p className="text-sm text-slate-500">No assignments posted yet.</p>
        ) : (
          assignments.map((a) => (
            <div key={a.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="font-semibold text-slate-800">{a.title}</h2>
                  <p className="mt-1 text-sm text-slate-500">{a.description}</p>
                  <p className="mt-2 text-xs text-slate-400">Assigned by {a.faculty}</p>
                  {a.fileUrl && (
                    <button
                      onClick={() => downloadAssignmentFile(a.id, a.title)}
                      className="mt-2 flex items-center gap-1 text-xs font-medium text-orange-600 hover:text-orange-800"
                    >
                      <Paperclip size={12} /> Download attachment
                    </button>
                  )}
                </div>
                <span className="flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">
                  <CalendarClock size={12} />
                  Due {a.dueDate}
                </span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
