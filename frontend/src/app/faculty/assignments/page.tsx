"use client";

import { useEffect, useState } from "react";
import {
  getManagedAssignments,
  createAssignment,
  deleteAssignment,
  getDepartments,
  type ManagedAssignment,
  type Department,
} from "@/lib/api";
import { Paperclip, Trash2 } from "lucide-react";
import Toast, { type ToastMessage } from "@/components/Toast";

export default function FacultyAssignmentsPage() {
  const [assignments, setAssignments] = useState<ManagedAssignment[] | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({ title: "", description: "", departmentId: "", year: "1", semester: "1", dueDate: "" });
  const [file, setFile] = useState<File | null>(null);

  async function load() {
    try {
      const [a, d] = await Promise.all([getManagedAssignments(), getDepartments()]);
      setAssignments(a.assignments);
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
      data.set("description", form.description);
      data.set("departmentId", form.departmentId);
      data.set("year", form.year);
      data.set("semester", form.semester);
      data.set("dueDate", form.dueDate);
      if (file) data.set("file", file);

      await createAssignment(data);
      setToast({ id: Date.now(), type: "success", title: "Assignment posted" });
      setForm({ title: "", description: "", departmentId: "", year: "1", semester: "1", dueDate: "" });
      setFile(null);
      load();
    } catch (err) {
      setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Failed to post assignment" });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      await deleteAssignment(id);
      setToast({ id: Date.now(), type: "success", title: "Assignment removed" });
      load();
    } catch (err) {
      setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Failed to remove" });
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Assignments</h1>
        <p className="text-sm text-slate-500">Post an assignment for a specific department, year and semester.</p>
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
          placeholder="Description"
          rows={3}
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
        />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <select
            required
            value={form.departmentId}
            onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
            className="col-span-2 rounded-md border border-slate-300 px-3 py-2 text-sm sm:col-span-1"
          >
            <option value="">Department</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <input
            required
            type="number"
            min={1}
            placeholder="Year"
            value={form.year}
            onChange={(e) => setForm({ ...form, year: e.target.value })}
            className="rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            required
            type="number"
            min={1}
            placeholder="Semester"
            value={form.semester}
            onChange={(e) => setForm({ ...form, semester: e.target.value })}
            className="rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            required
            type="date"
            value={form.dueDate}
            onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
            className="rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <label className="flex items-center gap-2 text-xs text-slate-500">
          <Paperclip size={14} />
          <input type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="text-xs" />
        </label>
        <button
          type="submit"
          disabled={submitting}
          className="rounded-md bg-orange-600 px-4 py-2 text-sm font-medium text-white hover:bg-orange-700 disabled:opacity-50"
        >
          {submitting ? "Posting…" : "Post Assignment"}
        </button>
      </form>

      <div className="space-y-3">
        {!assignments ? (
          <p className="text-sm text-slate-400">Loading…</p>
        ) : assignments.length === 0 ? (
          <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-500 shadow-sm">No assignments yet.</p>
        ) : (
          assignments.map((a) => (
            <div key={a.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-800">{a.title}</p>
                  <p className="mt-1 text-sm text-slate-500">{a.description}</p>
                  <p className="mt-2 text-xs text-slate-400">
                    {a.department} Y{a.year} S{a.semester} · Due {a.dueDate} · {a.faculty}
                  </p>
                </div>
                <button onClick={() => handleDelete(a.id)} className="shrink-0 rounded-md border border-red-200 p-1.5 text-red-500 hover:bg-red-50" aria-label="Delete">
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
