"use client";

import { useEffect, useState } from "react";
import { getDepartments, createDepartment, deleteDepartment, type Department } from "@/lib/api";
import { Plus, Trash2 } from "lucide-react";
import Toast, { type ToastMessage } from "@/components/Toast";

export default function AdminDepartmentsPage() {
  const [departments, setDepartments] = useState<Department[] | null>(null);
  const [form, setForm] = useState({ name: "", code: "" });
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  async function load() {
    try {
      const res = await getDepartments();
      setDepartments(res.departments);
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
      await createDepartment(form);
      setToast({ id: Date.now(), type: "success", title: `Added ${form.name}` });
      setForm({ name: "", code: "" });
      load();
    } catch (err) {
      setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Failed to add department" });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(d: Department) {
    try {
      await deleteDepartment(d.id);
      setToast({ id: Date.now(), type: "success", title: `Removed ${d.name}` });
      load();
    } catch (err) {
      setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Failed to remove department" });
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Departments</h1>
        <p className="text-sm text-slate-500">Departments used across students, faculty, notices and timetables.</p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <input
          required
          placeholder="Department name"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          className="flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm"
        />
        <input
          required
          placeholder="Code (e.g. CSE)"
          value={form.code}
          onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
          className="w-32 rounded-md border border-slate-300 px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={submitting}
          className="flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          <Plus size={15} /> Add
        </button>
      </form>

      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
        {!departments ? (
          <p className="p-5 text-sm text-slate-400">Loading…</p>
        ) : (
          departments.map((d) => (
            <div key={d.id} className="flex items-center justify-between px-5 py-3">
              <div>
                <p className="text-sm font-medium text-slate-800">{d.name}</p>
                <p className="text-xs text-slate-400">{d.code}</p>
              </div>
              <button onClick={() => handleDelete(d)} className="rounded-md border border-red-200 p-1.5 text-red-500 hover:bg-red-50" aria-label="Remove department">
                <Trash2 size={14} />
              </button>
            </div>
          ))
        )}
      </div>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
