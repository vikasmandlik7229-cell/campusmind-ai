"use client";

import { useEffect, useState } from "react";
import { getAllDocuments, uploadDocument, openDocument, getDepartments, type Department } from "@/lib/api";
import { FileText, Upload } from "lucide-react";
import Toast, { type ToastMessage } from "@/components/Toast";

interface AdminDocument {
  id: string;
  title: string;
  category: string;
  departmentId: string | null;
  accessRole: string | null;
  createdAt: string;
}

export default function AdminDocumentsPage() {
  const [documents, setDocuments] = useState<AdminDocument[] | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({ title: "", category: "", departmentId: "", accessRole: "" });
  const [file, setFile] = useState<File | null>(null);

  async function load() {
    try {
      const [d, dept] = await Promise.all([getAllDocuments(), getDepartments()]);
      setDocuments(d.documents);
      setDepartments(dept.departments);
    } catch (err) {
      setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Failed to load" });
    }
  }

  useEffect(() => {
    load();
  }, []);

  function departmentName(id: string | null) {
    if (!id) return "All Departments";
    return departments.find((d) => d.id === id)?.name ?? id;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setSubmitting(true);
    try {
      const data = new FormData();
      data.set("title", form.title);
      data.set("category", form.category);
      if (form.departmentId) data.set("departmentId", form.departmentId);
      if (form.accessRole) data.set("accessRole", form.accessRole);
      data.set("file", file);

      const result = await uploadDocument(data);
      setToast({ id: Date.now(), type: "success", title: `Uploaded — ${result.chunkCount} chunk(s) indexed` });
      setForm({ title: "", category: "", departmentId: "", accessRole: "" });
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
        <h1 className="text-xl font-bold text-slate-900">Knowledge Base Documents</h1>
        <p className="text-sm text-slate-500">All documents indexed for the AI assistant, across every department and role.</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input
            required
            placeholder="Title"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            className="rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            required
            placeholder="Category"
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
          <select
            value={form.accessRole}
            onChange={(e) => setForm({ ...form, accessRole: e.target.value })}
            className="rounded-md border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">All Roles</option>
            <option value="STUDENT">Students Only</option>
            <option value="FACULTY">Faculty Only</option>
            <option value="LIBRARIAN">Librarians Only</option>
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
            <button key={d.id} onClick={() => openDocument(d.id, d.title)} className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left hover:bg-slate-50">
              <div className="flex items-center gap-3">
                <FileText size={16} className="text-indigo-600" />
                <div>
                  <p className="text-sm font-medium text-slate-800">{d.title}</p>
                  <p className="text-xs text-slate-400">
                    {d.category} · {departmentName(d.departmentId)} · {d.accessRole ?? "All Roles"}
                  </p>
                </div>
              </div>
              <span className="shrink-0 text-xs text-slate-400">{new Date(d.createdAt).toLocaleDateString()}</span>
            </button>
          ))
        )}
      </div>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
