"use client";

import { useEffect, useState } from "react";
import { getTimetable, type TimetableEntry } from "@/lib/api";

export default function TimetablePage() {
  const [entries, setEntries] = useState<TimetableEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getTimetable()
      .then((res) => setEntries(res.entries))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load timetable"));
  }, []);

  const byDay = new Map<string, TimetableEntry[]>();
  for (const e of entries ?? []) {
    const list = byDay.get(e.dayName) ?? [];
    list.push(e);
    byDay.set(e.dayName, list);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Timetable</h1>
        <p className="text-sm text-slate-500">Your full weekly class schedule.</p>
      </div>

      {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {!entries ? (
        <p className="text-sm text-slate-400">Loading…</p>
      ) : byDay.size === 0 ? (
        <p className="text-sm text-slate-500">No timetable entries found yet.</p>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from(byDay.entries()).map(([day, classes]) => (
            <div key={day} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="mb-3 font-semibold text-slate-800">{day}</h2>
              <ul className="space-y-3">
                {classes.map((c, i) => (
                  <li key={i} className="border-l-2 border-indigo-200 pl-3 text-sm">
                    <p className="font-medium text-slate-800">{c.subject}</p>
                    <p className="text-xs text-slate-400">
                      {c.time} · {c.room} · {c.faculty}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
