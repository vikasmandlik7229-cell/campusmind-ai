"use client";

import { useEffect, useState } from "react";
import {
  getAdminUsers,
  registerUser,
  deleteUser,
  getDepartments,
  setUserBlocked,
  type AdminUser,
  type Department,
  type RegisterUserInput,
} from "@/lib/api";
import { Trash2, UserPlus, Ban, CheckCircle2 } from "lucide-react";
import Toast, { type ToastMessage } from "@/components/Toast";

const ROLES: RegisterUserInput["role"][] = ["STUDENT", "FACULTY", "LIBRARIAN", "ADMIN"];

const EMPTY_FORM = {
  name: "",
  email: "",
  password: "",
  role: "STUDENT" as RegisterUserInput["role"],
  departmentId: "",
  year: "1",
  semester: "1",
  section: "A",
  rollNumber: "",
  libraryCardId: "",
  designation: "",
};

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  async function load() {
    try {
      const [u, d] = await Promise.all([getAdminUsers(), getDepartments()]);
      setUsers(u.users);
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
      const payload: RegisterUserInput = {
        name: form.name,
        email: form.email,
        password: form.password,
        role: form.role,
      };
      if (form.role === "STUDENT") {
        Object.assign(payload, {
          departmentId: form.departmentId,
          year: Number(form.year),
          semester: Number(form.semester),
          section: form.section,
          rollNumber: form.rollNumber,
          libraryCardId: form.libraryCardId,
        });
      } else if (form.role === "FACULTY") {
        Object.assign(payload, { departmentId: form.departmentId, designation: form.designation });
      }

      await registerUser(payload);
      setToast({ id: Date.now(), type: "success", title: `Created ${form.role.toLowerCase()} account for ${form.name}` });
      setForm(EMPTY_FORM);
      setShowForm(false);
      load();
    } catch (err) {
      setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Failed to create account" });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(user: AdminUser) {
    try {
      await deleteUser(user.id);
      setToast({ id: Date.now(), type: "success", title: `Removed ${user.name}` });
      load();
    } catch (err) {
      setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Failed to remove user" });
    }
  }

  async function handleToggleBlock(user: AdminUser) {
    try {
      await setUserBlocked(user.id, !user.isBlocked);
      setToast({ id: Date.now(), type: "success", title: user.isBlocked ? `Unblocked ${user.name}` : `Blocked ${user.name}` });
      load();
    } catch (err) {
      setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Failed to update" });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Users</h1>
          <p className="text-sm text-slate-500">Students, faculty, librarians and admins.</p>
        </div>
        <button
          onClick={() => setShowForm((v) => !v)}
          className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          <UserPlus size={15} /> New User
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              required
              placeholder="Full name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              required
              type="email"
              placeholder="Email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              required
              type="password"
              minLength={8}
              placeholder="Password (min 8 chars)"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value as RegisterUserInput["role"] })}
              className="rounded-md border border-slate-300 px-3 py-2 text-sm"
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          {(form.role === "STUDENT" || form.role === "FACULTY") && (
            <select
              required
              value={form.departmentId}
              onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Select department</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          )}

          {form.role === "STUDENT" && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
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
                placeholder="Section"
                value={form.section}
                onChange={(e) => setForm({ ...form, section: e.target.value })}
                className="rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="Roll number"
                value={form.rollNumber}
                onChange={(e) => setForm({ ...form, rollNumber: e.target.value })}
                className="rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="Library card ID"
                value={form.libraryCardId}
                onChange={(e) => setForm({ ...form, libraryCardId: e.target.value })}
                className="rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          )}

          {form.role === "FACULTY" && (
            <input
              required
              placeholder="Designation (e.g. Assistant Professor)"
              value={form.designation}
              onChange={(e) => setForm({ ...form, designation: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          )}

          <button
            type="submit"
            disabled={submitting}
            className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {submitting ? "Creating…" : "Create Account"}
          </button>
        </form>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        {!users ? (
          <p className="p-5 text-sm text-slate-400">Loading…</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs text-slate-400">
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 font-medium">Department</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium"></th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-b border-slate-50 last:border-0">
                  <td className="px-4 py-3 font-medium text-slate-800">{u.name}</td>
                  <td className="px-4 py-3 text-slate-600">{u.email}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">{u.role}</span>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{u.department ?? "—"}</td>
                  <td className="px-4 py-3">
                    {u.isBlocked ? (
                      <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-600">Blocked</span>
                    ) : (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">Active</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      <button
                        onClick={() => handleToggleBlock(u)}
                        className={
                          "rounded-md border p-1.5 " +
                          (u.isBlocked ? "border-emerald-200 text-emerald-600 hover:bg-emerald-50" : "border-amber-200 text-amber-600 hover:bg-amber-50")
                        }
                        aria-label={u.isBlocked ? "Unblock user" : "Block user"}
                        title={u.isBlocked ? "Unblock" : "Block"}
                      >
                        {u.isBlocked ? <CheckCircle2 size={14} /> : <Ban size={14} />}
                      </button>
                      <button onClick={() => handleDelete(u)} className="rounded-md border border-red-200 p-1.5 text-red-500 hover:bg-red-50" aria-label="Remove user">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
