"use client";

import { useEffect, useState } from "react";
import { getFines, markFinePaid, type Fine } from "@/lib/api";
import { Check } from "lucide-react";
import Toast, { type ToastMessage } from "@/components/Toast";

export default function LibrarianFinesPage() {
  const [fines, setFines] = useState<Fine[] | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [showPaid, setShowPaid] = useState(false);

  function load() {
    getFines()
      .then((res) => setFines(res.fines))
      .catch((err) => setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Failed to load fines" }));
  }

  useEffect(load, []);

  async function handleMarkPaid(id: string) {
    try {
      await markFinePaid(id);
      setToast({ id: Date.now(), type: "success", title: "Fine marked paid" });
      load();
    } catch (err) {
      setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Failed to update" });
    }
  }

  const visible = fines?.filter((f) => showPaid || !f.paid) ?? null;
  const totalUnpaid = fines?.filter((f) => !f.paid).reduce((sum, f) => sum + f.amount, 0) ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Fines</h1>
          <p className="text-sm text-slate-500">₹{totalUnpaid} currently unpaid across all students.</p>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-500">
          <input type="checkbox" checked={showPaid} onChange={(e) => setShowPaid(e.target.checked)} />
          Show paid fines
        </label>
      </div>

      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
        {!visible ? (
          <p className="p-5 text-sm text-slate-400">Loading…</p>
        ) : visible.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">No fines to show.</p>
        ) : (
          visible.map((f) => (
            <div key={f.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div>
                <p className="text-sm font-medium text-slate-800">
                  {f.studentName} <span className="text-xs font-normal text-slate-400">· {f.rollNumber}</span>
                </p>
                <p className="text-xs text-slate-400">
                  {f.reason} · {f.createdAt}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <span className={`font-semibold ${f.paid ? "text-slate-400 line-through" : "text-red-600"}`}>₹{f.amount}</span>
                {!f.paid && (
                  <button
                    onClick={() => handleMarkPaid(f.id)}
                    className="flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                  >
                    <Check size={12} /> Mark Paid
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
