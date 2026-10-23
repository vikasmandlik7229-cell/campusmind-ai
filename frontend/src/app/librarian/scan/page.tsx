"use client";

import { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import {
  checkinLibraryCard,
  resolveLibraryCard,
  searchBooks,
  issueBook,
  returnBook,
  getTodayVisits,
  getStudentPhotoUrl,
  type ResolvedCard,
  type BookSummary,
  type TodayVisit,
  type CheckinResult,
} from "@/lib/api";
import Toast, { type ToastMessage } from "@/components/Toast";
import { KeyRound, RefreshCw, LogIn, LogOut, BookOpenCheck, Search, Undo2 } from "lucide-react";

const READER_ELEMENT_ID = "library-qr-reader";
// Ignore repeat decodes of the same QR within this window, so holding the card in frame doesn't
// spam the API with duplicate requests across consecutive camera frames.
const RESCAN_COOLDOWN_MS = 5000;

type Mode = "entry-exit" | "issue-return";

export default function LibrarianScanPage() {
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastScanRef = useRef<{ text: string; time: number } | null>(null);
  const [mode, setMode] = useState<Mode>("entry-exit");
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [cameraStatus, setCameraStatus] = useState<"starting" | "running" | "error">("starting");
  const [manualToken, setManualToken] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [visitors, setVisitors] = useState<TodayVisit[] | null>(null);
  const [lastCheckin, setLastCheckin] = useState<CheckinResult | null>(null);

  const [resolvedCard, setResolvedCard] = useState<ResolvedCard | null>(null);
  const [bookQuery, setBookQuery] = useState("");
  const [bookResults, setBookResults] = useState<BookSummary[]>([]);
  const [issuingId, setIssuingId] = useState<string | null>(null);

  function loadVisitors() {
    getTodayVisits()
      .then((res) => setVisitors(res.visits))
      .catch(() => {});
  }

  useEffect(loadVisitors, []);

  async function handleEntryExitScan(token: string) {
    try {
      const result = await checkinLibraryCard(token);
      setLastCheckin(result);
      setToast({ id: Date.now(), type: "success", title: `${result.student} — ${result.action === "ENTRY" ? "Entry" : "Exit"} logged` });
      loadVisitors();
    } catch (err) {
      setToast({ id: Date.now(), type: "error", title: "Scan failed", description: err instanceof Error ? err.message : "Unknown error" });
    }
  }

  async function handleIssueReturnScan(token: string) {
    try {
      const card = await resolveLibraryCard(token);
      setResolvedCard(card);
      setBookQuery("");
      setBookResults([]);
      if (card.cardExpired) {
        setToast({ id: Date.now(), type: "error", title: `${card.name}'s card has expired` });
      }
    } catch (err) {
      setToast({ id: Date.now(), type: "error", title: "Scan failed", description: err instanceof Error ? err.message : "Unknown error" });
    }
  }

  async function handleDecoded(token: string) {
    const now = Date.now();
    if (lastScanRef.current && lastScanRef.current.text === token && now - lastScanRef.current.time < RESCAN_COOLDOWN_MS) {
      return;
    }
    lastScanRef.current = { text: token, time: now };
    if (mode === "entry-exit") await handleEntryExitScan(token);
    else await handleIssueReturnScan(token);
  }

  useEffect(() => {
    let cancelled = false;
    const scanner = new Html5Qrcode(READER_ELEMENT_ID);
    scannerRef.current = scanner;

    scanner
      .start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 250, height: 250 } },
        (decodedText) => {
          void handleDecoded(decodedText);
        },
        () => {
          // Fires on every frame with no QR in view — expected noise, not a real error.
        },
      )
      .then(() => {
        if (!cancelled) setCameraStatus("running");
      })
      .catch(() => {
        if (!cancelled) setCameraStatus("error");
      });

    return () => {
      cancelled = true;
      scanner
        .stop()
        .then(() => scanner.clear())
        .catch(() => {
          // Scanner may never have fully started (e.g. permission denied) — safe to ignore.
        });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    const token = manualToken.trim();
    if (!token || submitting) return;
    setSubmitting(true);
    await handleDecoded(token);
    setManualToken("");
    setSubmitting(false);
  }

  async function handleSearchBooks(q: string) {
    setBookQuery(q);
    if (q.trim().length < 2) {
      setBookResults([]);
      return;
    }
    try {
      const res = await searchBooks(q);
      setBookResults(res.books.filter((b) => b.availableCopies > 0));
    } catch {
      // Non-critical — leave previous results on screen.
    }
  }

  async function handleIssueToResolved(book: BookSummary) {
    if (!resolvedCard) return;
    setIssuingId(book.id);
    try {
      const { issue } = await issueBook(book.id, { rollNumber: resolvedCard.rollNumber });
      setToast({ id: Date.now(), type: "success", title: `Issued "${issue.bookTitle}" to ${issue.studentName}, due ${issue.dueDate}` });
      setResolvedCard({
        ...resolvedCard,
        activeIssues: [
          ...resolvedCard.activeIssues,
          { issueId: issue.id, title: issue.bookTitle, copyNumber: issue.copyNumber, dueDate: issue.dueDate, isOverdue: false },
        ],
      });
      setBookQuery("");
      setBookResults([]);
    } catch (err) {
      setToast({ id: Date.now(), type: "error", title: "Could not issue book", description: err instanceof Error ? err.message : "Unknown error" });
    } finally {
      setIssuingId(null);
    }
  }

  async function handleReturn(issueId: string) {
    if (!resolvedCard) return;
    try {
      const { fineCharged } = await returnBook(issueId);
      setToast({
        id: Date.now(),
        type: "success",
        title: fineCharged ? `Returned — ₹${fineCharged} late fine applied` : "Book returned",
      });
      setResolvedCard({ ...resolvedCard, activeIssues: resolvedCard.activeIssues.filter((i) => i.issueId !== issueId) });
    } catch (err) {
      setToast({ id: Date.now(), type: "error", title: "Could not return book", description: err instanceof Error ? err.message : "Unknown error" });
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Scan Library Card</h1>
        <p className="text-sm text-slate-500">Point the camera at a student&apos;s digital library card QR code.</p>
      </div>

      <div className="mx-auto flex max-w-sm gap-2 rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
        <button
          onClick={() => {
            setMode("entry-exit");
            setResolvedCard(null);
          }}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-2 text-xs font-medium ${mode === "entry-exit" ? "bg-indigo-600 text-white" : "text-slate-500 hover:bg-slate-50"}`}
        >
          <LogIn size={13} /> Entry / Exit
        </button>
        <button
          onClick={() => {
            setMode("issue-return");
            setLastCheckin(null);
          }}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-2 text-xs font-medium ${mode === "issue-return" ? "bg-indigo-600 text-white" : "text-slate-500 hover:bg-slate-50"}`}
        >
          <BookOpenCheck size={13} /> Issue / Return Book
        </button>
      </div>

      <div className="mx-auto max-w-sm rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div id={READER_ELEMENT_ID} className="overflow-hidden rounded-lg" />
        {cameraStatus === "starting" && (
          <p className="mt-3 flex items-center justify-center gap-2 text-sm text-slate-400">
            <RefreshCw size={14} className="animate-spin" /> Starting camera…
          </p>
        )}
        {cameraStatus === "error" && (
          <p className="mt-3 text-sm text-red-600">
            Couldn&apos;t access the camera. Check browser permissions, or use manual entry below.
          </p>
        )}
      </div>

      <div className="mx-auto max-w-sm rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-700">
          <KeyRound size={15} /> Manual entry
        </h2>
        <p className="mb-3 text-xs text-slate-400">No camera available? Paste the card token directly.</p>
        <form onSubmit={handleManualSubmit} className="flex gap-2">
          <input
            value={manualToken}
            onChange={(e) => setManualToken(e.target.value)}
            placeholder="Card token"
            className="min-w-0 flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={submitting}
            className="shrink-0 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            Submit
          </button>
        </form>
      </div>

      {mode === "entry-exit" && lastCheckin && (
        <div
          className={
            "mx-auto flex max-w-sm items-center gap-3 rounded-xl border p-4 shadow-sm " +
            (lastCheckin.action === "ENTRY" ? "border-emerald-200 bg-emerald-50" : "border-slate-200 bg-slate-50")
          }
        >
          {lastCheckin.studentInfo.hasPhoto ? (
            // eslint-disable-next-line @next/next/no-img-element -- authenticated same-origin image
            <img src={getStudentPhotoUrl(lastCheckin.studentInfo.studentId)} alt={lastCheckin.studentInfo.name} className="h-14 w-14 rounded-full object-cover" />
          ) : (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white text-lg font-semibold text-slate-600">
              {lastCheckin.studentInfo.name.charAt(0)}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-slate-800">{lastCheckin.studentInfo.name}</p>
            <p className="text-xs text-slate-500">
              {lastCheckin.studentInfo.rollNumber} · {lastCheckin.studentInfo.department} Y{lastCheckin.studentInfo.year} {lastCheckin.studentInfo.section}
            </p>
          </div>
          <span
            className={
              "flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold " +
              (lastCheckin.action === "ENTRY" ? "bg-emerald-600 text-white" : "bg-slate-600 text-white")
            }
          >
            {lastCheckin.action === "ENTRY" ? <LogIn size={12} /> : <LogOut size={12} />}
            {lastCheckin.action}
          </span>
        </div>
      )}

      {mode === "issue-return" && resolvedCard && (
        <div className="mx-auto max-w-sm space-y-3 rounded-xl border border-cyan-200 bg-cyan-50 p-4 shadow-sm">
          <div className="flex items-center gap-3">
            {resolvedCard.hasPhoto ? (
              // eslint-disable-next-line @next/next/no-img-element -- authenticated same-origin image
              <img src={getStudentPhotoUrl(resolvedCard.studentId)} alt={resolvedCard.name} className="h-12 w-12 rounded-full object-cover" />
            ) : (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-base font-semibold text-slate-600">
                {resolvedCard.name.charAt(0)}
              </div>
            )}
            <div className="min-w-0">
              <p className="font-semibold text-slate-800">{resolvedCard.name}</p>
              <p className="text-xs text-slate-500">
                {resolvedCard.rollNumber} · {resolvedCard.department} Y{resolvedCard.year} {resolvedCard.section}
              </p>
              {resolvedCard.cardExpired && <p className="mt-1 text-xs font-medium text-red-600">Card expired — renewal needed</p>}
            </div>
          </div>

          {resolvedCard.activeIssues.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-slate-500">Currently borrowed</p>
              {resolvedCard.activeIssues.map((i) => (
                <div key={i.issueId} className="flex items-center justify-between gap-2 rounded-md bg-white px-2.5 py-1.5 text-xs">
                  <span className={i.isOverdue ? "text-red-600" : "text-slate-700"}>
                    {i.title} · due {i.dueDate}
                  </span>
                  <button onClick={() => handleReturn(i.issueId)} className="flex items-center gap-1 rounded bg-slate-700 px-2 py-1 text-white hover:bg-slate-800">
                    <Undo2 size={11} /> Return
                  </button>
                </div>
              ))}
            </div>
          )}

          <div>
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-2.5 text-slate-400" />
              <input
                value={bookQuery}
                onChange={(e) => handleSearchBooks(e.target.value)}
                placeholder="Search a book to issue…"
                className="w-full rounded-md border border-slate-300 py-2 pl-8 pr-3 text-sm"
              />
            </div>
            {bookResults.length > 0 && (
              <div className="mt-1.5 divide-y divide-slate-100 rounded-md border border-slate-200 bg-white">
                {bookResults.map((b) => (
                  <button
                    key={b.id}
                    onClick={() => handleIssueToResolved(b)}
                    disabled={issuingId === b.id}
                    className="flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-xs hover:bg-slate-50 disabled:opacity-50"
                  >
                    <span>
                      {b.title} <span className="text-slate-400">· {b.author}</span>
                    </span>
                    <span className="shrink-0 text-emerald-600">{issuingId === b.id ? "Issuing…" : "Issue"}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <div className="mx-auto max-w-sm rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-2 text-sm font-semibold text-slate-700">Today&apos;s Visitors</h2>
        {!visitors ? (
          <p className="text-xs text-slate-400">Loading…</p>
        ) : visitors.length === 0 ? (
          <p className="text-xs text-slate-400">No visits logged yet today.</p>
        ) : (
          <div className="max-h-56 space-y-1.5 overflow-y-auto">
            {visitors.map((v) => (
              <div key={v.id} className="flex items-center justify-between text-xs">
                <span className="text-slate-700">
                  {v.name} <span className="text-slate-400">· {v.rollNumber}</span>
                </span>
                <span className="text-slate-400">
                  {new Date(v.entryTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  {v.exitTime ? ` → ${new Date(v.exitTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : " (in library)"}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
