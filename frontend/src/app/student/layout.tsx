"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getCurrentUser, logout, type AuthUser } from "@/lib/api";
import Sidebar from "@/components/Sidebar";
import Topbar from "@/components/Topbar";

export default function StudentLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    getCurrentUser().then((u) => {
      if (!u) {
        router.replace("/");
        return;
      }
      if (u.role !== "STUDENT") {
        router.replace(`/${u.role.toLowerCase()}`);
        return;
      }
      setUser(u);
    });
  }, [router]);

  async function handleLogout() {
    await logout();
    router.replace("/");
  }

  if (!user) return null;

  return (
    <div className="flex min-h-screen bg-slate-50">
      <Sidebar onLogout={handleLogout} open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="min-w-0 flex-1">
        <Topbar user={user} onLogout={handleLogout} onMenuClick={() => setSidebarOpen(true)} />
        <main className="px-4 py-6 sm:px-6">{children}</main>
      </div>
    </div>
  );
}
