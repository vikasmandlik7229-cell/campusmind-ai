"use client";

import { useEffect } from "react";
import { CheckCircle2, XCircle } from "lucide-react";

export interface ToastMessage {
  id: number;
  type: "success" | "error";
  title: string;
  description?: string;
}

/** Minimal self-contained toast — no provider/context needed since each page that wants one just
 * holds a single `ToastMessage | null` in state and renders this at the root of its JSX. */
export default function Toast({ toast, onDismiss }: { toast: ToastMessage | null; onDismiss: () => void }) {
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(onDismiss, 4000);
    return () => clearTimeout(t);
  }, [toast, onDismiss]);

  if (!toast) return null;

  const isSuccess = toast.type === "success";

  return (
    <div
      className={
        "fixed bottom-5 left-1/2 z-50 w-[calc(100%-2.5rem)] max-w-sm -translate-x-1/2 rounded-xl border p-4 shadow-lg " +
        (isSuccess ? "border-emerald-200 bg-emerald-50" : "border-red-200 bg-red-50")
      }
      role="status"
    >
      <div className="flex items-start gap-3">
        {isSuccess ? (
          <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-emerald-600" />
        ) : (
          <XCircle size={20} className="mt-0.5 shrink-0 text-red-600" />
        )}
        <div className="min-w-0">
          <p className={"text-sm font-semibold " + (isSuccess ? "text-emerald-800" : "text-red-800")}>{toast.title}</p>
          {toast.description && (
            <p className={"text-xs " + (isSuccess ? "text-emerald-600" : "text-red-600")}>{toast.description}</p>
          )}
        </div>
      </div>
    </div>
  );
}
