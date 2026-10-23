"use client";

import { useEffect, useState } from "react";
import { getCurrentUser, getStudentDashboard, type AuthUser, type StudentDashboardData } from "@/lib/api";

function initials(name: string) {
  return name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
}

export default function ProfilePage() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [data, setData] = useState<StudentDashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getCurrentUser().then(setUser);
    getStudentDashboard()
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load profile"));
  }, []);

  if (!user) return null;

  const rows: [string, string | number][] = data
    ? [
        ["Email", user.email],
        ["Role", user.role],
        ["Roll Number", data.rollNumber],
        ["Department", data.department],
        ["Year", data.year],
        ["Semester", data.semester],
        ["Section", data.section],
      ]
    : [
        ["Email", user.email],
        ["Role", user.role],
      ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Profile</h1>
        <p className="text-sm text-slate-500">Your account and academic details.</p>
      </div>

      {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-indigo-600 text-xl font-semibold text-white">
            {initials(user.name)}
          </div>
          <div>
            <p className="text-lg font-semibold text-slate-900">{user.name}</p>
            <p className="text-sm text-slate-500">{data ? `${data.department} · Year ${data.year}` : user.role}</p>
          </div>
        </div>

        <dl className="mt-6 grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2">
          {rows.map(([label, value]) => (
            <div key={label} className="flex items-center justify-between border-b border-slate-50 py-2 text-sm">
              <dt className="text-slate-500">{label}</dt>
              <dd className="font-medium text-slate-800">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
