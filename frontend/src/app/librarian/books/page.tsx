"use client";

import { useEffect, useState } from "react";
import {
  searchBooks,
  createBook,
  deleteBook,
  addBookCopy,
  updateBookCopyStatus,
  deleteBookCopy,
  getActiveIssues,
  issueBook,
  returnBook,
  type BookSummary,
  type ActiveIssue,
} from "@/lib/api";
import { Plus, Trash2, Search, BookMarked, CalendarClock } from "lucide-react";
import Toast, { type ToastMessage } from "@/components/Toast";

const COPY_STATUS_CLASSES: Record<string, string> = {
  AVAILABLE: "bg-emerald-50 text-emerald-700",
  ISSUED: "bg-blue-50 text-blue-700",
  LOST: "bg-red-50 text-red-700",
  DAMAGED: "bg-amber-50 text-amber-700",
};

export default function LibrarianBooksPage() {
  const [books, setBooks] = useState<BookSummary[] | null>(null);
  const [issues, setIssues] = useState<ActiveIssue[] | null>(null);
  const [query, setQuery] = useState("");
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [issueFormFor, setIssueFormFor] = useState<string | null>(null);
  const [rollNumberInput, setRollNumberInput] = useState("");

  const [newBook, setNewBook] = useState({ isbn: "", title: "", author: "", category: "", copyCount: 1 });

  async function loadBooks(q = query) {
    try {
      const res = await searchBooks(q);
      setBooks(res.books);
    } catch (err) {
      notifyError(err);
    }
  }

  async function loadIssues() {
    try {
      const res = await getActiveIssues();
      setIssues(res.issues);
    } catch (err) {
      notifyError(err);
    }
  }

  useEffect(() => {
    loadBooks();
    loadIssues();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function notifyError(err: unknown) {
    setToast({ id: Date.now(), type: "error", title: err instanceof Error ? err.message : "Something went wrong" });
  }

  function notifySuccess(title: string) {
    setToast({ id: Date.now(), type: "success", title });
  }

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    await loadBooks(query);
  }

  async function handleAddBook(e: React.FormEvent) {
    e.preventDefault();
    try {
      await createBook(newBook);
      notifySuccess(`Added "${newBook.title}" with ${newBook.copyCount} cop${newBook.copyCount === 1 ? "y" : "ies"}`);
      setNewBook({ isbn: "", title: "", author: "", category: "", copyCount: 1 });
      setShowAddForm(false);
      loadBooks();
    } catch (err) {
      notifyError(err);
    }
  }

  async function handleDeleteBook(book: BookSummary) {
    try {
      await deleteBook(book.id);
      notifySuccess(`Removed "${book.title}"`);
      loadBooks();
    } catch (err) {
      notifyError(err);
    }
  }

  async function handleAddCopy(book: BookSummary) {
    try {
      await addBookCopy(book.id);
      loadBooks();
    } catch (err) {
      notifyError(err);
    }
  }

  async function handleCycleCopyStatus(book: BookSummary, copyId: string, currentStatus: string) {
    if (currentStatus === "ISSUED") return; // must be returned first
    const next = currentStatus === "AVAILABLE" ? "LOST" : currentStatus === "LOST" ? "DAMAGED" : "AVAILABLE";
    try {
      await updateBookCopyStatus(book.id, copyId, next as "AVAILABLE" | "LOST" | "DAMAGED");
      loadBooks();
    } catch (err) {
      notifyError(err);
    }
  }

  async function handleDeleteCopy(book: BookSummary, copyId: string) {
    try {
      await deleteBookCopy(book.id, copyId);
      loadBooks();
    } catch (err) {
      notifyError(err);
    }
  }

  async function handleIssue(book: BookSummary) {
    if (!rollNumberInput.trim()) return;
    try {
      const { issue } = await issueBook(book.id, { rollNumber: rollNumberInput.trim() });
      notifySuccess(`Issued "${issue.bookTitle}" (copy ${issue.copyNumber}) to ${issue.studentName}, due ${issue.dueDate}`);
      setRollNumberInput("");
      setIssueFormFor(null);
      loadBooks();
      loadIssues();
    } catch (err) {
      notifyError(err);
    }
  }

  async function handleReturn(issue: ActiveIssue) {
    try {
      await returnBook(issue.id);
      notifySuccess(`${issue.studentName} returned "${issue.bookTitle}"`);
      loadBooks();
      loadIssues();
    } catch (err) {
      notifyError(err);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Manage Books</h1>
          <p className="text-sm text-slate-500">Add books and copies, issue and return loans.</p>
        </div>
        <button
          onClick={() => setShowAddForm((v) => !v)}
          className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          <Plus size={15} /> Add Book
        </button>
      </div>

      {showAddForm && (
        <form onSubmit={handleAddBook} className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2">
          <input
            required
            placeholder="ISBN"
            value={newBook.isbn}
            onChange={(e) => setNewBook({ ...newBook, isbn: e.target.value })}
            className="rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            required
            placeholder="Title"
            value={newBook.title}
            onChange={(e) => setNewBook({ ...newBook, title: e.target.value })}
            className="rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            required
            placeholder="Author"
            value={newBook.author}
            onChange={(e) => setNewBook({ ...newBook, author: e.target.value })}
            className="rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            required
            placeholder="Category"
            value={newBook.category}
            onChange={(e) => setNewBook({ ...newBook, category: e.target.value })}
            className="rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="number"
            min={0}
            max={50}
            placeholder="Copies"
            value={newBook.copyCount}
            onChange={(e) => setNewBook({ ...newBook, copyCount: Number(e.target.value) })}
            className="rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
          <button type="submit" className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">
            Save Book
          </button>
        </form>
      )}

      <form onSubmit={handleSearch} className="flex gap-2">
        <div className="flex flex-1 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by title, author, category or ISBN..."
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
            <div key={book.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-800">{book.title}</p>
                  <p className="text-xs text-slate-400">
                    {book.author} · {book.category} · ISBN {book.isbn}
                  </p>
                  <p className="mt-1 text-xs font-medium text-slate-600">
                    {book.availableCopies}/{book.totalCopies} available
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setIssueFormFor(issueFormFor === book.id ? null : book.id)}
                    disabled={book.availableCopies === 0}
                    className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 disabled:opacity-40"
                  >
                    Issue
                  </button>
                  <button
                    onClick={() => handleDeleteBook(book)}
                    className="rounded-md border border-red-200 p-1.5 text-red-500 hover:bg-red-50"
                    aria-label="Delete book"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>

              {issueFormFor === book.id && (
                <div className="mt-3 flex gap-2 border-t border-slate-100 pt-3">
                  <input
                    value={rollNumberInput}
                    onChange={(e) => setRollNumberInput(e.target.value)}
                    placeholder="Student roll number"
                    className="flex-1 rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                  <button
                    onClick={() => handleIssue(book)}
                    className="rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                  >
                    Confirm Issue
                  </button>
                </div>
              )}

              <div className="mt-3 flex flex-wrap gap-2">
                {book.copies.map((copy) => (
                  <button
                    key={copy.id}
                    onClick={() => handleCycleCopyStatus(book, copy.id, copy.status)}
                    onDoubleClick={() => handleDeleteCopy(book, copy.id)}
                    title={copy.status === "ISSUED" ? "Currently issued" : "Click to cycle status, double-click to remove"}
                    className={`rounded-full px-2.5 py-1 text-xs font-medium ${COPY_STATUS_CLASSES[copy.status]}`}
                  >
                    {copy.copyNumber} · {copy.status}
                  </button>
                ))}
                <button
                  onClick={() => handleAddCopy(book)}
                  className="flex items-center gap-1 rounded-full border border-dashed border-slate-300 px-2.5 py-1 text-xs text-slate-500 hover:bg-slate-50"
                >
                  <Plus size={12} /> Add Copy
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 flex items-center gap-2 font-semibold">
          <BookMarked size={16} /> Active Issues
        </h2>
        {!issues ? (
          <p className="text-sm text-slate-400">Loading…</p>
        ) : issues.length === 0 ? (
          <p className="text-sm text-slate-500">No books currently issued.</p>
        ) : (
          <ul className="space-y-2">
            {issues.map((issue) => (
              <li key={issue.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-50 py-2 text-sm last:border-0">
                <div>
                  <p className="font-medium text-slate-800">
                    {issue.bookTitle} <span className="text-xs text-slate-400">({issue.copyNumber})</span>
                  </p>
                  <p className="text-xs text-slate-400">
                    {issue.studentName} · {issue.rollNumber}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={
                      "flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium " +
                      (issue.isOverdue ? "bg-red-50 text-red-700" : "bg-slate-100 text-slate-500")
                    }
                  >
                    <CalendarClock size={11} /> Due {issue.dueDate}
                  </span>
                  <button
                    onClick={() => handleReturn(issue)}
                    className="rounded-md bg-indigo-600 px-3 py-1 text-xs font-medium text-white hover:bg-indigo-700"
                  >
                    Return
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
