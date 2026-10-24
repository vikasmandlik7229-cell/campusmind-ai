"use client";

import { useEffect, useState } from "react";
import {
  getRollNumberRoster,
  bulkAddRollNumbers,
  deleteRollNumberEntry,
  type RollNumberEntry,
  type BulkRollNumberResult,
} from "@/lib/api";
import { Trash2, Upload } from "lucide-react";
import Toast, { type ToastMessage } from "@/components/Toast";

export default function RollNumbersPage() {
  const [entries, setEntries] = useState<RollNumberEntry[] | null>(null);
  const [lines, setLines] = useState("");
  const [lastResult, setLastResult] = useState<BulkRollNumberResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  function load() {
    getRollNumberRoster()
      .then((res) => setEntries(res.entries))
      .catch((err) => setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Failed to load roster" }));
  }

  useEffect(load, []);

  async function handleBulkAdd(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const result = await bulkAddRollNumbers(lines);
      setLastResult(result);
      setToast({ id: Date.now(), type: "success", title: `Added ${result.added} roll number(s)` });
      setLines("");
      load();
    } catch (err) {
      setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Failed to add roll numbers" });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      await deleteRollNumberEntry(id);
      setToast({ id: Date.now(), type: "success", title: "Removed" });
      load();
    } catch (err) {
      setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Failed to remove" });
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Roll Number Roster</h1>
        <p className="text-sm text-slate-500">
          Students can only self-register if their roll number is listed here — this is the actual verification check, not
          just a formality.
        </p>
      </div>

      <form onSubmit={handleBulkAdd} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <label className="block text-sm font-semibold text-slate-700">Bulk add roll numbers</label>
        <p className="text-xs text-slate-500">
          One per line: <code className="rounded bg-slate-100 px-1 py-0.5">rollNumber,deptCode,year,semester,section</code>
          <br />
          Example: <code className="rounded bg-slate-100 px-1 py-0.5">CSE2026010,CSE,2,3,B</code>
        </p>
        <textarea
          required
          rows={6}
          value={lines}
          onChange={(e) => setLines(e.target.value)}
          placeholder="CSE2026010,CSE,2,3,B&#10;ECE2026011,ECE,1,1,A"
          className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm"
        />
        <button
          type="submit"
          disabled={submitting}
          className="flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          <Upload size={14} /> {submitting ? "Adding…" : "Add to Roster"}
        </button>

        {lastResult && lastResult.results.some((r) => r.status === "skipped") && (
          <div className="rounded-md bg-amber-50 p-3 text-xs text-amber-800">
            <p className="font-semibold">Some lines were skipped:</p>
            <ul className="mt-1 list-disc pl-4">
              {lastResult.results
                .filter((r) => r.status === "skipped")
                .map((r, i) => (
                  <li key={i}>
                    {r.line} — {r.reason}
                  </li>
                ))}
            </ul>
          </div>
        )}
      </form>

      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
        {!entries ? (
          <p className="p-5 text-sm text-slate-400">Loading…</p>
        ) : entries.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">No roll numbers added yet.</p>
        ) : (
          entries.map((e) => (
            <div key={e.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div>
                <p className="text-sm font-medium text-slate-800">{e.rollNumber}</p>
                <p className="text-xs text-slate-400">
                  {e.department} Y{e.year} S{e.semester} {e.section} · Added {e.createdAt}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={
                    "rounded-full px-2.5 py-0.5 text-xs font-medium " +
                    (e.used ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500")
                  }
                >
                  {e.used ? "Registered" : "Not yet used"}
                </span>
                {!e.used && (
                  <button onClick={() => handleDelete(e.id)} className="rounded-md border border-red-200 p-1.5 text-red-500 hover:bg-red-50" aria-label="Delete">
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
