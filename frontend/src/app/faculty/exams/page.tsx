"use client";

import { useEffect, useState } from "react";
import {
  getExams,
  createExam,
  deleteExam,
  getDepartments,
  getGradeRoster,
  saveGrades,
  type ExamInfo,
  type Department,
  type GradeRosterStudent,
} from "@/lib/api";
import { Trash2, ChevronLeft } from "lucide-react";
import Toast, { type ToastMessage } from "@/components/Toast";

const EMPTY_FORM = { title: "", subject: "", departmentId: "", year: "1", semester: "1", examDate: "", startTime: "09:00", room: "" };

export default function FacultyExamsPage() {
  const [exams, setExams] = useState<ExamInfo[] | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [showForm, setShowForm] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [selected, setSelected] = useState<ExamInfo | null>(null);
  const [roster, setRoster] = useState<GradeRosterStudent[] | null>(null);
  const [saving, setSaving] = useState(false);

  async function load() {
    try {
      const [e, d] = await Promise.all([getExams(), getDepartments()]);
      setExams(e.exams);
      setDepartments(d.departments);
    } catch (err) {
      setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Failed to load" });
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await createExam({
        title: form.title,
        subject: form.subject,
        departmentId: form.departmentId,
        year: Number(form.year),
        semester: Number(form.semester),
        examDate: form.examDate,
        startTime: form.startTime,
        room: form.room,
      });
      setToast({ id: Date.now(), type: "success", title: "Exam scheduled" });
      setForm(EMPTY_FORM);
      setShowForm(false);
      load();
    } catch (err) {
      setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Failed to schedule exam" });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      await deleteExam(id);
      setToast({ id: Date.now(), type: "success", title: "Exam removed" });
      load();
    } catch (err) {
      setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Failed to remove" });
    }
  }

  function openGrades(exam: ExamInfo) {
    setSelected(exam);
    setRoster(null);
    getGradeRoster(exam.id)
      .then((res) => setRoster(res.students))
      .catch((err) => setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Failed to load roster" }));
  }

  function updateMarks(studentId: string, marksObtained: number) {
    setRoster((prev) => (prev ? prev.map((s) => (s.studentId === studentId ? { ...s, marksObtained } : s)) : prev));
  }

  async function handleSaveGrades() {
    if (!selected || !roster) return;
    setSaving(true);
    try {
      await saveGrades(
        selected.id,
        roster.map((s) => ({ studentId: s.studentId, marksObtained: s.marksObtained ?? 0, maxMarks: s.maxMarks })),
      );
      setToast({ id: Date.now(), type: "success", title: "Grades saved" });
      setSelected(null);
      setRoster(null);
    } catch (err) {
      setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Failed to save grades" });
    } finally {
      setSaving(false);
    }
  }

  if (selected) {
    return (
      <div className="space-y-5">
        <button onClick={() => setSelected(null)} className="flex items-center gap-1 text-sm font-medium text-indigo-600 hover:text-indigo-800">
          <ChevronLeft size={16} /> Back to exams
        </button>
        <div>
          <h1 className="text-xl font-bold text-slate-900">{selected.title}</h1>
          <p className="text-sm text-slate-500">{selected.subject} · Enter marks for each student</p>
        </div>

        {!roster ? (
          <p className="text-sm text-slate-400">Loading roster…</p>
        ) : (
          <>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
              {roster.map((s) => (
                <div key={s.studentId} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div>
                    <p className="text-sm font-medium text-slate-800">{s.name}</p>
                    <p className="text-xs text-slate-400">{s.rollNumber}</p>
                  </div>
                  <div className="flex items-center gap-1.5 text-sm">
                    <input
                      type="number"
                      min={0}
                      max={s.maxMarks}
                      value={s.marksObtained ?? ""}
                      onChange={(e) => updateMarks(s.studentId, Number(e.target.value))}
                      className="w-20 rounded-md border border-slate-300 px-2 py-1 text-right"
                    />
                    <span className="text-slate-400">/ {s.maxMarks}</span>
                  </div>
                </div>
              ))}
            </div>
            <button
              onClick={handleSaveGrades}
              disabled={saving}
              className="w-full rounded-lg bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save Grades"}
            </button>
          </>
        )}
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Exams</h1>
          <p className="text-sm text-slate-500">Schedule exams and enter grades.</p>
        </div>
        <button onClick={() => setShowForm((v) => !v)} className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700">
          Schedule Exam
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleCreate} className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-3">
          <input required placeholder="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
          <input required placeholder="Subject" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
          <select required value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })} className="rounded-md border border-slate-300 px-3 py-2 text-sm">
            <option value="">Department</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <input required type="number" min={1} placeholder="Year" value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
          <input required type="number" min={1} placeholder="Semester" value={form.semester} onChange={(e) => setForm({ ...form, semester: e.target.value })} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
          <input required type="date" value={form.examDate} onChange={(e) => setForm({ ...form, examDate: e.target.value })} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
          <input required type="time" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
          <input required placeholder="Room" value={form.room} onChange={(e) => setForm({ ...form, room: e.target.value })} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
          <button type="submit" disabled={submitting} className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50">
            Save Exam
          </button>
        </form>
      )}

      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
        {!exams ? (
          <p className="p-5 text-sm text-slate-400">Loading…</p>
        ) : exams.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">No exams scheduled.</p>
        ) : (
          exams.map((e) => (
            <div key={e.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <button onClick={() => openGrades(e)} className="text-left hover:text-indigo-700">
                <p className="text-sm font-medium text-slate-800">
                  {e.title} <span className="text-xs font-normal text-slate-400">· {e.subject}</span>
                </p>
                <p className="text-xs text-slate-400">
                  {e.department} Y{e.year} S{e.semester} · {e.examDate} {e.startTime} · {e.room}
                </p>
              </button>
              <button onClick={() => handleDelete(e.id)} className="shrink-0 rounded-md border border-red-200 p-1.5 text-red-500 hover:bg-red-50" aria-label="Delete">
                <Trash2 size={13} />
              </button>
            </div>
          ))
        )}
      </div>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
