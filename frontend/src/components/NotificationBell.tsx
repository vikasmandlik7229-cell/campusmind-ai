"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Bell } from "lucide-react";
import { getNotifications, markNotificationRead, markAllNotificationsRead, type AppNotification } from "@/lib/api";

const POLL_INTERVAL_MS = 60_000;

/** Where clicking a notification should take you, per role and notification type — only pages
 * that actually exist for that role are listed; anything else just marks it read in place. */
export const ROUTE_BY_ROLE_AND_TYPE: Record<string, Partial<Record<AppNotification["type"], string>>> = {
  student: {
    NOTICE: "notices",
    TIMETABLE: "timetable",
    LIBRARY_DUE: "library",
    LIBRARY_AVAILABLE: "library",
    ATTENDANCE: "attendance",
    ASSIGNMENT: "assignments",
    EXAM: "exams",
  },
  faculty: {
    NOTICE: "notices",
    ASSIGNMENT: "assignments",
    EXAM: "exams",
  },
  librarian: {
    LIBRARY_DUE: "books",
    LIBRARY_AVAILABLE: "books",
  },
  admin: {
    NOTICE: "notices",
    TIMETABLE: "timetable",
  },
};

export default function NotificationBell() {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  async function load() {
    try {
      const res = await getNotifications();
      setNotifications(res.notifications);
      setUnreadCount(res.unreadCount);
    } catch {
      // Notifications are non-critical — fail silently rather than disrupting the page.
    }
  }

  useEffect(() => {
    load();
    const interval = setInterval(load, POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  async function handleNotificationClick(n: AppNotification) {
    if (!n.read) {
      try {
        await markNotificationRead(n.id);
        setNotifications((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
        setUnreadCount((c) => Math.max(0, c - 1));
      } catch {
        // Non-critical — leave the item as-is on failure.
      }
    }

    // Clicking is "open this" every time, read or not — only the mark-as-read step above is
    // skipped once it's already read. Previously the whole handler bailed out on a read
    // notification, so re-opening one to read it again silently did nothing.
    const roleBase = pathname.split("/")[1];
    const target = ROUTE_BY_ROLE_AND_TYPE[roleBase]?.[n.type];
    if (target) {
      setOpen(false);
      router.push(`/${roleBase}/${target}`);
    }
  }

  async function handleMarkAllRead() {
    try {
      await markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch {
      // Non-critical.
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className={
          "relative rounded-full p-2 text-slate-500 transition-all duration-200 hover:scale-110 hover:bg-indigo-50 hover:text-indigo-600 " +
          (open ? "bg-indigo-50 text-indigo-600" : "")
        }
        aria-label="Notifications"
      >
        <Bell size={19} className={unreadCount > 0 ? "animate-[wiggle_3s_ease-in-out_infinite]" : ""} />
        {unreadCount > 0 && (
          <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 animate-pulse items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold text-white shadow-sm">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-[100] mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white shadow-lg">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="text-sm font-semibold text-slate-800">Notifications</p>
            {unreadCount > 0 && (
              <button onClick={handleMarkAllRead} className="text-xs font-medium text-indigo-600 hover:underline">
                Mark all read
              </button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-slate-400">No notifications yet.</p>
            ) : (
              notifications.map((n) => (
                <button
                  key={n.id}
                  onClick={() => handleNotificationClick(n)}
                  className={
                    "block w-full border-b border-slate-50 px-4 py-3 text-left last:border-0 hover:bg-slate-50 " +
                    (!n.read ? "bg-indigo-50/40" : "")
                  }
                >
                  <div className="flex items-start gap-2">
                    {!n.read && <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-600" />}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-800">{n.title}</p>
                      <p className="mt-0.5 text-xs text-slate-500">{n.body}</p>
                      <p className="mt-1 text-[11px] text-slate-400">{new Date(n.createdAt).toLocaleString()}</p>
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
