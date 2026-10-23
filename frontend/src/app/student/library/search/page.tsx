"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Search } from "lucide-react";
import { searchBooks, reserveBook, type BookSummary } from "@/lib/api";
import Toast, { type ToastMessage } from "@/components/Toast";

export default function BrowseBooksPage() {
  const [books, setBooks] = useState<BookSummary[] | null>(null);
  const [query, setQuery] = useState("");
  const [toast, setToast] = useState<ToastMessage | null>(null);

  async function load(q = query) {
    try {
      const res = await searchBooks(q);
      setBooks(res.books);
    } catch (err) {
      setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Failed to load books" });
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    await load(query);
  }

  async function handleReserve(book: BookSummary) {
    try {
      await reserveBook(book.id);
      setToast({ id: Date.now(), type: "success", title: `Reserved "${book.title}"` });
    } catch (err) {
      setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Could not reserve this book" });
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <Link href="/student/library" className="flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:underline">
          <ArrowLeft size={13} /> Back to My Library
        </Link>
        <h1 className="mt-2 text-xl font-bold text-slate-900">Browse Books</h1>
        <p className="text-sm text-slate-500">Search the catalog and check availability. Fully-issued books can be reserved.</p>
      </div>

      <form onSubmit={handleSearch} className="flex gap-2">
        <div className="flex flex-1 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by title, author or category..."
            className="w-full bg-transparent text-sm focus:outline-none"
          />
        </div>
        <button type="submit" className="rounded-md border border-slate-300 px-4 py-2 text-sm hover:bg-slate-50">
          Search
        </button>
      </form>

      <div className="space-y-3">
        {!books ? (
          <p className="text-sm text-slate-400">Loading…</p>
        ) : books.length === 0 ? (
          <p className="text-sm text-slate-500">No books found.</p>
        ) : (
          books.map((book) => (
            <div key={book.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="min-w-0">
                <p className="truncate font-semibold text-slate-800">{book.title}</p>
                <p className="truncate text-xs text-slate-400">
                  {book.author} · {book.category}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <span
                  className={
                    "rounded-full px-2.5 py-1 text-xs font-medium " +
                    (book.availableCopies > 0 ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700")
                  }
                >
                  {book.availableCopies > 0 ? `${book.availableCopies} available` : "Fully issued"}
                </span>
                {book.availableCopies === 0 && (
                  <button
                    onClick={() => handleReserve(book)}
                    className="rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                  >
                    Reserve
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
