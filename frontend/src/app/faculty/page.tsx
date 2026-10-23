"use client";

import Link from "next/link";
import { Bell, FileText, Users, Bot } from "lucide-react";

const ACTIONS = [
  { href: "/faculty/notices", label: "Post a Notice", description: "Share an announcement or notice with your department.", icon: Bell, color: "bg-red-50 text-red-600" },
  { href: "/faculty/documents", label: "Upload Study Material", description: "Add documents to the knowledge base for your students.", icon: FileText, color: "bg-blue-50 text-blue-600" },
  { href: "/faculty/students", label: "My Students", description: "View attendance for students in your department.", icon: Users, color: "bg-emerald-50 text-emerald-600" },
  { href: "/faculty/assistant", label: "AI Assistant", description: "Ask questions about college policies or student data.", icon: Bot, color: "bg-violet-50 text-violet-600" },
];

export default function FacultyDashboardPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Faculty Dashboard</h1>
        <p className="text-sm text-slate-500">Post notices, share study material, and track your students.</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {ACTIONS.map(({ href, label, description, icon: Icon, color }) => (
          <Link key={href} href={href} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md">
            <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${color}`}>
              <Icon size={19} />
            </div>
            <p className="mt-3 text-sm font-semibold text-slate-800">{label}</p>
            <p className="mt-1 text-xs text-slate-400">{description}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
