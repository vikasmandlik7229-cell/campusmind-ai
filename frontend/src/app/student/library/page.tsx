"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import QRCode from "qrcode";
import { BookCopy, AlertCircle, Clock3, Timer, BookMarked, Download, RefreshCw, Search, X, History, IndianRupee, IdCard, Camera } from "lucide-react";
import {
  getLibraryCard,
  getLibraryCardToken,
  getLibraryOverview,
  cancelReservation,
  getMyCardApplication,
  submitCardApplication,
  getLibraryCardPhotoUrl,
  type LibraryCardData,
  type LibraryOverviewData,
  type MyCardApplicationStatus,
} from "@/lib/api";
import { openOrShareBlob } from "@/lib/fileOpen";

// Refresh a little before the token actually expires, so the QR on screen never goes stale
// while the student is looking at it.
const REFRESH_BUFFER_SECONDS = 15;

function isExpired(dateStr: string) {
  return new Date(dateStr + "T23:59:59") < new Date();
}

export default function LibraryPage() {
  const [card, setCard] = useState<LibraryCardData | null>(null);
  const [overview, setOverview] = useState<LibraryOverviewData | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [cardApp, setCardApp] = useState<MyCardApplicationStatus | null>(null);
  const [showApplyForm, setShowApplyForm] = useState(false);
  const [mobileNumber, setMobileNumber] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function loadCardApplication() {
    getMyCardApplication()
      .then(setCardApp)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load card status"));
  }

  async function handleApply(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const data = new FormData();
      data.set("mobileNumber", mobileNumber);
      if (photo) data.set("photo", photo);
      await submitCardApplication(data);
      setShowApplyForm(false);
      setMobileNumber("");
      setPhoto(null);
      loadCardApplication();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit application");
    } finally {
      setSubmitting(false);
    }
  }

  async function refreshQrToken() {
    try {
      const { token, expiresInSeconds } = await getLibraryCardToken();
      const dataUrl = await QRCode.toDataURL(token, { width: 220, margin: 1 });
      setQrDataUrl(dataUrl);

      const nextRefreshMs = Math.max(expiresInSeconds - REFRESH_BUFFER_SECONDS, 5) * 1000;
      refreshTimer.current = setTimeout(refreshQrToken, nextRefreshMs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate library card QR code");
    }
  }

  useEffect(() => {
    Promise.all([getLibraryCard(), getLibraryOverview()])
      .then(([c, o]) => {
        setCard(c);
        setOverview(o);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load library data"));

    refreshQrToken();
    loadCardApplication();
    return () => {
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function downloadCard() {
    if (!qrDataUrl || !card) return;
    const blob = await (await fetch(qrDataUrl)).blob();
    await openOrShareBlob(blob, `${card.libraryCardId}-qr.png`);
  }

  async function handleCancelReservation(id: string) {
    try {
      await cancelReservation(id);
      const o = await getLibraryOverview();
      setOverview(o);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to cancel reservation");
    }
  }

  const stats = overview
    ? [
        { label: "Books Issued", value: overview.booksIssued, icon: BookCopy, color: "text-blue-600" },
        { label: "Overdue Books", value: overview.overdueBooks, icon: AlertCircle, color: "text-red-600" },
        { label: "Visits This Month", value: overview.visitsThisMonth, icon: Clock3, color: "text-emerald-600" },
        { label: "Total Hours (This Month)", value: overview.totalHoursThisMonth, icon: Timer, color: "text-violet-600" },
        { label: "Current Reservations", value: overview.currentReservations, icon: BookMarked, color: "text-amber-600" },
        { label: "Unpaid Fines", value: `₹${overview.totalUnpaidFines}`, icon: IndianRupee, color: overview.totalUnpaidFines > 0 ? "text-red-600" : "text-slate-400" },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Digital Library Card</h1>
          <p className="text-sm text-slate-500">Your digital library card and library details.</p>
        </div>
        <Link
          href="/student/library/search"
          className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          <Search size={15} /> Browse & Search Books
        </Link>
      </div>

      {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {card && (
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-700 via-indigo-600 to-violet-700 p-6 text-white shadow-md">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-indigo-200">CampusMind</p>
                  <p className="text-lg font-semibold">Digital Library Card</p>
                </div>
              </div>

              <div className="mt-6 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
                <div className="flex items-center gap-4">
                  {card.hasPhoto ? (
                    <Image
                      src={getLibraryCardPhotoUrl()}
                      alt={card.name}
                      width={64}
                      height={64}
                      className="h-16 w-16 rounded-full object-cover"
                      unoptimized
                    />
                  ) : (
                    <div className="flex h-16 w-16 items-center justify-center rounded-full bg-white/15 text-2xl font-semibold">
                      {card.name.charAt(0)}
                    </div>
                  )}
                  <div>
                    <p className="text-lg font-semibold">{card.name}</p>
                    <p className="text-sm text-indigo-100">{card.rollNumber}</p>
                    <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-0.5 text-xs text-indigo-100">
                      <span>Department</span>
                      <span className="text-right font-medium text-white">{card.department}</span>
                      <span>Year</span>
                      <span className="text-right font-medium text-white">{card.year}</span>
                      <span>Library ID</span>
                      <span className="text-right font-medium text-white">{card.libraryCardId}</span>
                      {card.cardValidUntil && (
                        <>
                          <span>Valid Until</span>
                          <span className={`text-right font-medium ${isExpired(card.cardValidUntil) ? "text-red-200" : "text-white"}`}>
                            {card.cardValidUntil}
                            {isExpired(card.cardValidUntil) ? " (Expired)" : ""}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="shrink-0 self-start rounded-lg bg-white p-2 sm:self-auto">
                  {qrDataUrl ? (
                    <Image src={qrDataUrl} alt="Library card QR code" width={88} height={88} unoptimized />
                  ) : (
                    <div className="flex h-[88px] w-[88px] items-center justify-center">
                      <RefreshCw size={20} className="animate-spin text-indigo-400" />
                    </div>
                  )}
                </div>
              </div>

              <p className="mt-4 text-right text-xs text-indigo-200">
                Scan at library for entry — refreshes automatically every 2 minutes
              </p>
            </div>
          )}

          <button
            onClick={downloadCard}
            disabled={!qrDataUrl || !card}
            className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            <Download size={15} /> Download Card
          </button>

          {cardApp && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="mb-2 flex items-center gap-2 font-semibold">
                <IdCard size={16} className="text-cyan-600" /> Time-Bound Card Membership
              </h2>
              <p className="mb-3 text-xs text-slate-500">
                Your card above works regardless, but you can optionally apply for a confirmed-identity card on file
                (photo + mobile number) valid for a librarian-set period.
              </p>

              {cardApp.application?.status === "PENDING" ? (
                <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-700">
                  Application submitted {cardApp.application.createdAt} — awaiting librarian approval.
                </p>
              ) : cardApp.cardValidUntil && !isExpired(cardApp.cardValidUntil) ? (
                <p className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                  Active — valid until {cardApp.cardValidUntil}.
                </p>
              ) : showApplyForm ? (
                <form onSubmit={handleApply} className="space-y-2">
                  <input
                    required
                    type="tel"
                    pattern="\d{10}"
                    placeholder="10-digit mobile number"
                    value={mobileNumber}
                    onChange={(e) => setMobileNumber(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                  <label className="flex items-center gap-2 text-xs text-slate-500">
                    <Camera size={14} />
                    <input type="file" accept="image/*" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} className="text-xs" />
                  </label>
                  <p className="text-xs text-slate-400">Fee: ₹{cardApp.feeAmount}, payable at the library desk.</p>
                  <div className="flex gap-2">
                    <button type="submit" disabled={submitting} className="rounded-md bg-cyan-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-cyan-700 disabled:opacity-50">
                      {submitting ? "Submitting…" : "Submit Application"}
                    </button>
                    <button type="button" onClick={() => setShowApplyForm(false)} className="rounded-md border border-slate-300 px-3 py-1.5 text-xs hover:bg-slate-50">
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  onClick={() => setShowApplyForm(true)}
                  className="rounded-md bg-cyan-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-cyan-700"
                >
                  {cardApp.cardValidUntil ? "Renew Card" : "Apply for Card"}
                </button>
              )}
            </div>
          )}
        </div>

        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-3 font-semibold">Library Overview</h2>
            <ul className="space-y-3">
              {stats.map((s) => (
                <li key={s.label} className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2 text-slate-500">
                    <s.icon size={15} className={s.color} />
                    {s.label}
                  </span>
                  <span className="font-semibold text-slate-800">{s.value}</span>
                </li>
              ))}
            </ul>
          </div>

          {overview && overview.issuedBooks.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="mb-3 font-semibold">Issued Books</h2>
              <ul className="space-y-2">
                {overview.issuedBooks.map((b) => (
                  <li key={b.issueId} className="flex items-center justify-between gap-2 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-800">{b.title}</p>
                      <p className="text-xs text-slate-400">Due {b.dueDate}</p>
                    </div>
                    {b.isOverdue && (
                      <span className="shrink-0 rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700">Overdue</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {overview && overview.reservations.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="mb-3 font-semibold">Reservations</h2>
              <ul className="space-y-2">
                {overview.reservations.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-2 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-800">{r.title}</p>
                      <p className="text-xs text-slate-400">Reserved {r.reservedAt}</p>
                    </div>
                    <button
                      onClick={() => handleCancelReservation(r.id)}
                      className="flex shrink-0 items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-500 hover:bg-slate-50"
                    >
                      <X size={11} /> Cancel
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {overview && overview.fines.length > 0 && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-5 shadow-sm">
              <h2 className="mb-3 flex items-center gap-2 font-semibold text-red-800">
                <IndianRupee size={15} /> Unpaid Fines
              </h2>
              <ul className="space-y-2">
                {overview.fines.map((f) => (
                  <li key={f.id} className="flex items-center justify-between gap-2 text-sm">
                    <div className="min-w-0">
                      <p className="truncate text-red-900">{f.reason}</p>
                      <p className="text-xs text-red-500">{f.createdAt}</p>
                    </div>
                    <span className="shrink-0 font-semibold text-red-700">₹{f.amount}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-red-600">Pay at the library desk to clear your account — a librarian will mark it paid.</p>
            </div>
          )}

          {overview && overview.borrowingHistory.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="mb-3 flex items-center gap-2 font-semibold">
                <History size={15} /> Borrowing History
              </h2>
              <ul className="space-y-2">
                {overview.borrowingHistory.map((h, i) => (
                  <li key={i} className="text-sm">
                    <p className="font-medium text-slate-800">{h.title}</p>
                    <p className="text-xs text-slate-400">
                      {h.issueDate} → {h.returnDate ?? "—"}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">Recent Activity</h2>
        </div>
        {!overview || overview.recentActivity.length === 0 ? (
          <p className="text-sm text-slate-500">No library visits recorded yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs text-slate-400">
                <th className="pb-2 font-medium">Date</th>
                <th className="pb-2 font-medium">Type</th>
                <th className="pb-2 font-medium">Duration</th>
              </tr>
            </thead>
            <tbody>
              {overview.recentActivity.map((a, i) => (
                <tr key={i} className="border-b border-slate-50 last:border-0">
                  <td className="py-2 text-slate-700">{a.date}</td>
                  <td className="py-2 text-slate-700">{a.type}</td>
                  <td className="py-2 text-slate-700">{a.duration}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
