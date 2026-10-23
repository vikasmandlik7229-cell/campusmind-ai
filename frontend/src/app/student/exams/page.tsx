"use client";

import { useEffect, useState } from "react";
import { getExams, downloadHallTicket, type ExamInfo } from "@/lib/api";
import { Download } from "lucide-react";
import Toast, { type ToastMessage } from "@/components/Toast";

export default function StudentExamsPage() {
  const [exams, setExams] = useState<ExamInfo[] | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  useEffect(() => {
    getExams()
      .then((res) => setExams(res.exams))
      .catch((err) => setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Failed to load exams" }));
  }, []);

  async function handleDownload(exam: ExamInfo) {
    setDownloadingId(exam.id);
    try {
      await downloadHallTicket(exam.id, exam.subject);
    } catch (err) {
      setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Could not download hall ticket" });
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Exams</h1>
        <p className="text-sm text-slate-500">Download your hall ticket for each scheduled exam.</p>
      </div>

      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
        {!exams ? (
          <p className="p-5 text-sm text-slate-400">Loading…</p>
        ) : exams.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">No exams scheduled.</p>
        ) : (
          exams.map((e) => (
            <div key={e.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div>
                <p className="text-sm font-medium text-slate-800">{e.title}</p>
                <p className="text-xs text-slate-400">
                  {e.subject} · {e.examDate} {e.startTime} · {e.room}
                </p>
              </div>
              <button
                onClick={() => handleDownload(e)}
                disabled={downloadingId === e.id}
                className="flex shrink-0 items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-50"
              >
                <Download size={13} />
                {downloadingId === e.id ? "Preparing…" : "Hall Ticket"}
              </button>
            </div>
          ))
        )}
      </div>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
