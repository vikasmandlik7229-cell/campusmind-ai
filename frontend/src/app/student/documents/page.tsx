"use client";

import { useEffect, useState } from "react";
import { FileText, ExternalLink } from "lucide-react";
import { getDocuments, openDocument, type DocumentSummary } from "@/lib/api";

export default function DocumentsPage() {
  const [documents, setDocuments] = useState<DocumentSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getDocuments()
      .then((res) => setDocuments(res.documents))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load documents"));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Documents</h1>
        <p className="text-sm text-slate-500">College policies and circulars available to you. The AI assistant can also answer questions about these.</p>
      </div>

      {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
        {!documents ? (
          <p className="p-5 text-sm text-slate-400">Loading…</p>
        ) : documents.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">No documents available yet.</p>
        ) : (
          documents.map((d) => (
            <button
              key={d.id}
              onClick={() => openDocument(d.id, d.title)}
              className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left hover:bg-slate-50"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                  <FileText size={16} />
                </div>
                <div>
                  <p className="text-sm font-medium text-slate-800">{d.title}</p>
                  <p className="text-xs text-slate-400">
                    {d.category} · {new Date(d.createdAt).toLocaleDateString()}
                  </p>
                </div>
              </div>
              <ExternalLink size={15} className="text-slate-400" />
            </button>
          ))
        )}
      </div>
    </div>
  );
}
