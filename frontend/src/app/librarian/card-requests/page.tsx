"use client";

import { useEffect, useState } from "react";
import { getCardApplications, approveCardApplication, rejectCardApplication, getCardApplicationPhotoUrl, type CardApplication } from "@/lib/api";
import { Check, X } from "lucide-react";
import Toast, { type ToastMessage } from "@/components/Toast";

export default function CardRequestsPage() {
  const [applications, setApplications] = useState<CardApplication[] | null>(null);
  const [years, setYears] = useState<Record<string, number>>({});
  const [toast, setToast] = useState<ToastMessage | null>(null);

  function load() {
    getCardApplications()
      .then((res) => setApplications(res.applications))
      .catch((err) => setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Failed to load applications" }));
  }

  useEffect(load, []);

  async function handleApprove(id: string) {
    try {
      await approveCardApplication(id, years[id] ?? 1);
      setToast({ id: Date.now(), type: "success", title: "Card approved" });
      load();
    } catch (err) {
      setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Failed to approve" });
    }
  }

  async function handleReject(id: string) {
    try {
      await rejectCardApplication(id);
      setToast({ id: Date.now(), type: "success", title: "Application rejected" });
      load();
    } catch (err) {
      setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Failed to reject" });
    }
  }

  const pending = applications?.filter((a) => a.status === "PENDING") ?? [];
  const reviewed = applications?.filter((a) => a.status !== "PENDING") ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Card Requests</h1>
        <p className="text-sm text-slate-500">Approve to collect payment and set the card's validity period.</p>
      </div>

      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
        {!applications ? (
          <p className="p-5 text-sm text-slate-400">Loading…</p>
        ) : pending.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">No pending requests.</p>
        ) : (
          pending.map((a) => (
            <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="flex items-center gap-3">
                {a.photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- authenticated same-origin image, not optimizable by next/image
                  <img src={getCardApplicationPhotoUrl(a.id)} alt={a.studentName} className="h-10 w-10 rounded-full object-cover" />
                ) : (
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-cyan-50 text-sm font-semibold text-cyan-700">
                    {a.studentName.charAt(0)}
                  </div>
                )}
                <div>
                  <p className="text-sm font-medium text-slate-800">{a.studentName}</p>
                  <p className="text-xs text-slate-400">
                    {a.rollNumber} · {a.department} Y{a.year} · {a.mobileNumber} · Fee ₹{a.feeAmount}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={years[a.id] ?? 1}
                  onChange={(e) => setYears({ ...years, [a.id]: Number(e.target.value) })}
                  className="rounded-md border border-slate-300 px-2 py-1.5 text-xs"
                >
                  {[1, 2, 3, 4].map((y) => (
                    <option key={y} value={y}>
                      {y} year{y > 1 ? "s" : ""}
                    </option>
                  ))}
                </select>
                <button
                  onClick={() => handleApprove(a.id)}
                  className="flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                >
                  <Check size={12} /> Approve (Paid)
                </button>
                <button
                  onClick={() => handleReject(a.id)}
                  className="flex items-center gap-1 rounded-md border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                >
                  <X size={12} /> Reject
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {reviewed.length > 0 && (
        <div>
          <h2 className="mb-2 text-sm font-semibold text-slate-600">History</h2>
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
            {reviewed.map((a) => (
              <div key={a.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="text-slate-700">
                  {a.studentName} <span className="text-xs text-slate-400">· {a.rollNumber}</span>
                </span>
                <span
                  className={
                    "rounded-full px-2.5 py-0.5 text-xs font-medium " +
                    (a.status === "APPROVED" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-600")
                  }
                >
                  {a.status === "APPROVED" ? `Approved, valid until ${a.validUntil}` : "Rejected"}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
