"use client";

import { useEffect, useState } from "react";
import { getDocuments, uploadDocument, openDocument, getDepartments, type DocumentSummary, type Department } from "@/lib/api";
import { FileText, Upload } from "lucide-react";
import Toast, { type ToastMessage } from "@/components/Toast";

export default function FacultyDocumentsPage() {
  const [documents, setDocuments] = useState<DocumentSummary[] | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({ title: "", category: "", departmentId: "" });
  const [file, setFile] = useState<File | null>(null);

  async function load() {
    try {
      const [d, dept] = await Promise.all([getDocuments(), getDepartments()]);
      setDocuments(d.documents);
      setDepartments(dept.departments);
    } catch (err) {
      setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Failed to load" });
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setSubmitting(true);
    try {
      const data = new FormData();
      data.set("title", form.title);
      data.set("category", form.category);
      if (form.departmentId) data.set("departmentId", form.departmentId);
      data.set("file", file);

      const result = await uploadDocument(data);
      setToast({ id: Date.now(), type: "success", title: `Uploaded — ${result.chunkCount} chunk(s) indexed` });
      setForm({ title: "", category: "", departmentId: "" });
      setFile(null);
      load();
    } catch (err) {
      setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Upload failed" });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Study Material</h1>
        <p className="text-sm text-slate-500">
          Uploaded PDFs/text files are chunked and embedded so the AI assistant can answer questions from them.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <input
          required
          placeholder="Title"
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input
            required
            placeholder="Category (e.g. Syllabus, Reference)"
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
            className="rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={form.departmentId}
            onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
            className="rounded-md border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
        <input required type="file" accept=".pdf,.txt,.md" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="text-sm" />
        <button
          type="submit"
          disabled={submitting}
          className="flex items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          <Upload size={15} /> {submitting ? "Uploading…" : "Upload"}
        </button>
      </form>

      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
        {!documents ? (
          <p className="p-5 text-sm text-slate-400">Loading…</p>
        ) : documents.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">No documents yet.</p>
        ) : (
          documents.map((d) => (
            <button
              key={d.id}
              onClick={() => openDocument(d.id, d.title)}
              className="flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-slate-50"
            >
              <FileText size={16} className="text-indigo-600" />
              <div>
                <p className="text-sm font-medium text-slate-800">{d.title}</p>
                <p className="text-xs text-slate-400">
                  {d.category} · {new Date(d.createdAt).toLocaleDateString()}
                </p>
              </div>
            </button>
          ))
        )}
      </div>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
