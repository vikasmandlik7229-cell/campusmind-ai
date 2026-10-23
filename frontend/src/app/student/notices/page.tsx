"use client";

import { useEffect, useMemo, useState } from "react";
import { getNotices, type Notice } from "@/lib/api";

const CATEGORY_COLORS: Record<string, string> = {
  EXAM: "bg-red-50 text-red-600",
  ACADEMIC: "bg-blue-50 text-blue-600",
  EVENTS: "bg-violet-50 text-violet-600",
  PLACEMENT: "bg-emerald-50 text-emerald-600",
  SCHOLARSHIP: "bg-amber-50 text-amber-600",
  DEPARTMENT: "bg-teal-50 text-teal-600",
  LIBRARY: "bg-indigo-50 text-indigo-600",
  GENERAL: "bg-slate-100 text-slate-600",
};

export default function NoticesPage() {
  const [notices, setNotices] = useState<Notice[] | null>(null);
  const [filter, setFilter] = useState<string>("ALL");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getNotices()
      .then((res) => setNotices(res.notices))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load notices"));
  }, []);

  const categories = useMemo(() => ["ALL", ...Array.from(new Set((notices ?? []).map((n) => n.category)))], [notices]);
  const filtered = (notices ?? []).filter((n) => filter === "ALL" || n.category === filter);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Notices</h1>
        <p className="text-sm text-slate-500">Announcements relevant to you and your department.</p>
      </div>

      {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <div className="flex flex-wrap gap-2">
        {categories.map((c) => (
          <button
            key={c}
            onClick={() => setFilter(c)}
            className={
              "rounded-full border px-3 py-1 text-xs font-medium " +
              (filter === c ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-200 text-slate-600 hover:bg-slate-50")
            }
          >
            {c}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {!notices ? (
          <p className="text-sm text-slate-400">Loading…</p>
        ) : filtered.length === 0 ? (
          <p className="text-sm text-slate-500">No notices in this category.</p>
        ) : (
          filtered.map((n) => (
            <div key={n.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="font-semibold text-slate-800">{n.title}</h2>
                  <p className="mt-1 text-sm text-slate-500">{n.body}</p>
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${CATEGORY_COLORS[n.category] ?? "bg-slate-100 text-slate-600"}`}>
                  {n.category}
                </span>
              </div>
              <p className="mt-3 text-xs text-slate-400">{new Date(n.createdAt).toLocaleDateString()}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
