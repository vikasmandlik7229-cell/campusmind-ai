"use client";

import { useEffect, useState } from "react";
import { getNotices, createNotice, deleteNotice, getDepartments, type Notice, type Department } from "@/lib/api";
import { Paperclip, Trash2 } from "lucide-react";
import Toast, { type ToastMessage } from "@/components/Toast";

const CATEGORIES = ["ACADEMIC", "EXAM", "EVENTS", "PLACEMENT", "SCHOLARSHIP", "DEPARTMENT", "LIBRARY", "GENERAL"];

export default function AdminNoticesPage() {
  const [notices, setNotices] = useState<Notice[] | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({ title: "", body: "", category: "GENERAL", departmentId: "" });
  const [file, setFile] = useState<File | null>(null);

  async function load() {
    try {
      const [n, d] = await Promise.all([getNotices(), getDepartments()]);
      setNotices(n.notices);
      setDepartments(d.departments);
    } catch (err) {
      setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Failed to load" });
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const data = new FormData();
      data.set("title", form.title);
      data.set("body", form.body);
      data.set("category", form.category);
      if (form.departmentId) data.set("departmentId", form.departmentId);
      if (file) data.set("file", file);

      await createNotice(data);
      setToast({ id: Date.now(), type: "success", title: "Notice posted" });
      setForm({ title: "", body: "", category: "GENERAL", departmentId: "" });
      setFile(null);
      load();
    } catch (err) {
      setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Failed to post notice" });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(n: Notice) {
    try {
      await deleteNotice(n.id);
      setToast({ id: Date.now(), type: "success", title: "Notice removed" });
      load();
    } catch (err) {
      setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Failed to remove notice" });
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Notices</h1>
        <p className="text-sm text-slate-500">College-wide and department notices.</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <input
          required
          placeholder="Title"
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
        />
        <textarea
          required
          placeholder="Body"
          rows={3}
          value={form.body}
          onChange={(e) => setForm({ ...form, body: e.target.value })}
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <select
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
            className="rounded-md border border-slate-300 px-3 py-2 text-sm"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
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
        <label className="flex items-center gap-2 text-xs text-slate-500">
          <Paperclip size={14} />
          <input type="file" accept=".pdf,.txt,.md" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="text-xs" />
        </label>
        <button
          type="submit"
          disabled={submitting}
          className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {submitting ? "Posting…" : "Post Notice"}
        </button>
      </form>

      <div className="space-y-3">
        {!notices ? (
          <p className="text-sm text-slate-400">Loading…</p>
        ) : (
          notices.map((n) => (
            <div key={n.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-800">{n.title}</p>
                  <p className="mt-1 text-sm text-slate-500">{n.body}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">{n.category}</span>
                  <button onClick={() => handleDelete(n)} className="rounded-md border border-red-200 p-1.5 text-red-500 hover:bg-red-50" aria-label="Delete notice">
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
              <p className="mt-2 text-xs text-slate-400">{new Date(n.createdAt).toLocaleDateString()}</p>
            </div>
          ))
        )}
      </div>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
