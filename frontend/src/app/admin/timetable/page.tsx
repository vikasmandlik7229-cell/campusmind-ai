"use client";

import { useEffect, useState } from "react";
import {
  getDepartments,
  getTimetableEntries,
  createTimetableEntry,
  updateTimetableEntry,
  deleteTimetableEntry,
  getFacultyList,
  type Department,
  type TimetableEntryFull,
  type FacultyOption,
} from "@/lib/api";
import { Plus, Trash2, Pencil } from "lucide-react";
import Toast, { type ToastMessage } from "@/components/Toast";

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const EMPTY_NEW_ENTRY = {
  departmentId: "",
  year: "1",
  semester: "1",
  section: "A",
  dayOfWeek: "1",
  startTime: "09:00",
  endTime: "10:00",
  subject: "",
  facultyId: "",
  room: "",
};

export default function AdminTimetablePage() {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [faculty, setFaculty] = useState<FacultyOption[]>([]);
  const [filter, setFilter] = useState({ departmentId: "", year: "", semester: "", section: "" });
  const [entries, setEntries] = useState<TimetableEntryFull[] | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [newEntry, setNewEntry] = useState(EMPTY_NEW_ENTRY);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValues, setEditValues] = useState({ startTime: "", endTime: "", subject: "", facultyId: "", room: "" });
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    getDepartments().then((res) => setDepartments(res.departments));
    getFacultyList().then((res) => setFaculty(res.faculty));
  }, []);

  async function loadEntries() {
    try {
      const query: Record<string, string | number> = {};
      if (filter.departmentId) query.departmentId = filter.departmentId;
      if (filter.year) query.year = Number(filter.year);
      if (filter.semester) query.semester = Number(filter.semester);
      if (filter.section) query.section = filter.section;
      const res = await getTimetableEntries(query);
      setEntries(res.entries);
    } catch (err) {
      setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Failed to load timetable" });
    }
  }

  useEffect(() => {
    loadEntries();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await createTimetableEntry({
        departmentId: newEntry.departmentId,
        year: Number(newEntry.year),
        semester: Number(newEntry.semester),
        section: newEntry.section,
        dayOfWeek: Number(newEntry.dayOfWeek),
        startTime: newEntry.startTime,
        endTime: newEntry.endTime,
        subject: newEntry.subject,
        facultyId: newEntry.facultyId,
        room: newEntry.room,
      });
      setToast({ id: Date.now(), type: "success", title: "Timetable entry added — affected students notified" });
      setNewEntry(EMPTY_NEW_ENTRY);
      setShowForm(false);
      loadEntries();
    } catch (err) {
      setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Failed to add entry" });
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(entry: TimetableEntryFull) {
    setEditingId(entry.id);
    setEditValues({ startTime: entry.startTime, endTime: entry.endTime, subject: entry.subject, facultyId: entry.facultyId ?? "", room: entry.room });
  }

  async function saveEdit(id: string) {
    try {
      // An entry with no real faculty account linked yet (demo data) has facultyId "" here —
      // leave it untouched rather than send an empty string, which the backend rejects.
      const { facultyId, ...rest } = editValues;
      await updateTimetableEntry(id, facultyId ? { ...rest, facultyId } : rest);
      setToast({ id: Date.now(), type: "success", title: "Entry updated — affected students notified" });
      setEditingId(null);
      loadEntries();
    } catch (err) {
      setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Failed to update entry" });
    }
  }

  async function handleDelete(entry: TimetableEntryFull) {
    try {
      await deleteTimetableEntry(entry.id);
      setToast({ id: Date.now(), type: "success", title: "Entry removed — affected students notified" });
      loadEntries();
    } catch (err) {
      setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Failed to remove entry" });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Timetable</h1>
          <p className="text-sm text-slate-500">Editing an entry notifies every student in that cohort.</p>
        </div>
        <button
          onClick={() => setShowForm((v) => !v)}
          className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          <Plus size={15} /> Add Entry
        </button>
      </div>

      <div className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <select value={filter.departmentId} onChange={(e) => setFilter({ ...filter, departmentId: e.target.value })} className="rounded-md border border-slate-300 px-3 py-2 text-sm">
          <option value="">All Departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
        <input placeholder="Year" value={filter.year} onChange={(e) => setFilter({ ...filter, year: e.target.value })} className="w-24 rounded-md border border-slate-300 px-3 py-2 text-sm" />
        <input placeholder="Semester" value={filter.semester} onChange={(e) => setFilter({ ...filter, semester: e.target.value })} className="w-28 rounded-md border border-slate-300 px-3 py-2 text-sm" />
        <input placeholder="Section" value={filter.section} onChange={(e) => setFilter({ ...filter, section: e.target.value })} className="w-24 rounded-md border border-slate-300 px-3 py-2 text-sm" />
      </div>

      {showForm && (
        <form onSubmit={handleCreate} className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-3">
          <select required value={newEntry.departmentId} onChange={(e) => setNewEntry({ ...newEntry, departmentId: e.target.value })} className="rounded-md border border-slate-300 px-3 py-2 text-sm">
            <option value="">Department</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <input required type="number" min={1} placeholder="Year" value={newEntry.year} onChange={(e) => setNewEntry({ ...newEntry, year: e.target.value })} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
          <input required type="number" min={1} placeholder="Semester" value={newEntry.semester} onChange={(e) => setNewEntry({ ...newEntry, semester: e.target.value })} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
          <input required placeholder="Section" value={newEntry.section} onChange={(e) => setNewEntry({ ...newEntry, section: e.target.value })} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
          <select value={newEntry.dayOfWeek} onChange={(e) => setNewEntry({ ...newEntry, dayOfWeek: e.target.value })} className="rounded-md border border-slate-300 px-3 py-2 text-sm">
            {DAY_NAMES.map((d, i) => (
              <option key={d} value={i}>
                {d}
              </option>
            ))}
          </select>
          <input required type="time" value={newEntry.startTime} onChange={(e) => setNewEntry({ ...newEntry, startTime: e.target.value })} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
          <input required type="time" value={newEntry.endTime} onChange={(e) => setNewEntry({ ...newEntry, endTime: e.target.value })} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
          <input required placeholder="Subject" value={newEntry.subject} onChange={(e) => setNewEntry({ ...newEntry, subject: e.target.value })} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
          <select required value={newEntry.facultyId} onChange={(e) => setNewEntry({ ...newEntry, facultyId: e.target.value })} className="rounded-md border border-slate-300 px-3 py-2 text-sm">
            <option value="">Faculty</option>
            {faculty.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} ({f.department})
              </option>
            ))}
          </select>
          <input required placeholder="Room" value={newEntry.room} onChange={(e) => setNewEntry({ ...newEntry, room: e.target.value })} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
          <button type="submit" disabled={submitting} className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50">
            Save Entry
          </button>
        </form>
      )}

      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
        {!entries ? (
          <p className="p-5 text-sm text-slate-400">Loading…</p>
        ) : entries.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">No timetable entries match this filter.</p>
        ) : (
          entries.map((entry) => (
            <div key={entry.id} className="px-4 py-3">
              {editingId === entry.id ? (
                <div className="flex flex-wrap items-center gap-2">
                  <input type="time" value={editValues.startTime} onChange={(e) => setEditValues({ ...editValues, startTime: e.target.value })} className="rounded-md border border-slate-300 px-2 py-1 text-sm" />
                  <input type="time" value={editValues.endTime} onChange={(e) => setEditValues({ ...editValues, endTime: e.target.value })} className="rounded-md border border-slate-300 px-2 py-1 text-sm" />
                  <input value={editValues.subject} onChange={(e) => setEditValues({ ...editValues, subject: e.target.value })} className="rounded-md border border-slate-300 px-2 py-1 text-sm" />
                  <select value={editValues.facultyId} onChange={(e) => setEditValues({ ...editValues, facultyId: e.target.value })} className="rounded-md border border-slate-300 px-2 py-1 text-sm">
                    <option value="">Faculty</option>
                    {faculty.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name} ({f.department})
                      </option>
                    ))}
                  </select>
                  <input value={editValues.room} onChange={(e) => setEditValues({ ...editValues, room: e.target.value })} className="w-24 rounded-md border border-slate-300 px-2 py-1 text-sm" />
                  <button onClick={() => saveEdit(entry.id)} className="rounded-md bg-indigo-600 px-3 py-1 text-xs font-medium text-white hover:bg-indigo-700">
                    Save
                  </button>
                  <button onClick={() => setEditingId(null)} className="rounded-md border border-slate-300 px-3 py-1 text-xs hover:bg-slate-50">
                    Cancel
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <div>
                    <p className="font-medium text-slate-800">
                      {entry.subject} <span className="text-xs font-normal text-slate-400">· {entry.department.name} Y{entry.year} S{entry.semester} {entry.section}</span>
                    </p>
                    <p className="text-xs text-slate-400">
                      {DAY_NAMES[entry.dayOfWeek]} {entry.startTime}-{entry.endTime} · {entry.facultyName} · {entry.room}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => startEdit(entry)} className="rounded-md border border-slate-300 p-1.5 text-slate-500 hover:bg-slate-50" aria-label="Edit">
                      <Pencil size={13} />
                    </button>
                    <button onClick={() => handleDelete(entry)} className="rounded-md border border-red-200 p-1.5 text-red-500 hover:bg-red-50" aria-label="Delete">
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
