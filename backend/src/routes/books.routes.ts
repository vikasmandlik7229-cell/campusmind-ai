import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { prisma } from "../db/prisma";
import { notifyReservationAvailable } from "../services/notifications";
import { FINE_PER_DAY_RUPEES, isBlockedFromBorrowing } from "../services/fines";
import { verifyLibraryCardToken } from "../utils/jwt";

export const booksRouter = Router();

booksRouter.use(requireAuth);

function bookWithAvailability(book: { copies: { status: string }[] }) {
  return {
    totalCopies: book.copies.length,
    availableCopies: book.copies.filter((c) => c.status === "AVAILABLE").length,
  };
}

/** Catalog search/listing — open to any authenticated role. Librarians/admins use this same list
 * for management (with copy-level detail); students use it to browse and check availability. */
booksRouter.get("/", async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";

  const books = await prisma.book.findMany({
    where: q
      ? {
          OR: [
            { title: { contains: q, mode: "insensitive" } },
            { author: { contains: q, mode: "insensitive" } },
            { category: { contains: q, mode: "insensitive" } },
            { isbn: { contains: q, mode: "insensitive" } },
          ],
        }
      : undefined,
    include: { copies: { orderBy: { copyNumber: "asc" } } },
    orderBy: { title: "asc" },
  });

  res.json({
    books: books.map((b) => ({
      id: b.id,
      isbn: b.isbn,
      title: b.title,
      author: b.author,
      category: b.category,
      ...bookWithAvailability(b),
      copies: b.copies.map((c) => ({ id: c.id, copyNumber: c.copyNumber, status: c.status })),
    })),
  });
});

/** All currently active (non-returned) issues across every student — for the librarian's
 * issue/return management view. Registered before /:id routes so "issues" never matches as an id. */
booksRouter.get("/issues/active", requireRole("LIBRARIAN", "ADMIN"), async (_req, res) => {
  const issues = await prisma.bookIssue.findMany({
    where: { status: { not: "RETURNED" } },
    include: { bookCopy: { include: { book: true } }, student: { include: { user: true } } },
    orderBy: { dueDate: "asc" },
  });

  const now = new Date();
  res.json({
    issues: issues.map((i) => ({
      id: i.id,
      bookTitle: i.bookCopy.book.title,
      copyNumber: i.bookCopy.copyNumber,
      studentName: i.student.user.name,
      rollNumber: i.student.rollNumber,
      issueDate: i.issueDate.toISOString().slice(0, 10),
      dueDate: i.dueDate.toISOString().slice(0, 10),
      isOverdue: i.dueDate < now,
    })),
  });
});

booksRouter.post("/issues/:issueId/return", requireRole("LIBRARIAN", "ADMIN"), async (req, res) => {
  const issue = await prisma.bookIssue.findUnique({
    where: { id: req.params.issueId },
    include: { bookCopy: { include: { book: true } } },
  });
  if (!issue) return res.status(404).json({ error: "Issue not found" });
  if (issue.status === "RETURNED") return res.status(409).json({ error: "This book was already returned" });

  const returnDate = new Date();
  const daysLate = Math.ceil((returnDate.getTime() - issue.dueDate.getTime()) / (24 * 60 * 60 * 1000));

  const [updatedIssue] = await prisma.$transaction([
    prisma.bookIssue.update({ where: { id: issue.id }, data: { status: "RETURNED", returnDate } }),
    prisma.bookCopy.update({ where: { id: issue.bookCopyId }, data: { status: "AVAILABLE" } }),
    ...(daysLate > 0
      ? [
          prisma.fine.create({
            data: {
              studentId: issue.studentId,
              bookIssueId: issue.id,
              amount: daysLate * FINE_PER_DAY_RUPEES,
              reason: `"${issue.bookCopy.book.title}" returned ${daysLate} day(s) late`,
            },
          }),
        ]
      : []),
  ]);

  await notifyReservationAvailable(issue.bookCopy.bookId, issue.bookCopy.book.title);

  res.json({ issue: updatedIssue, fineCharged: daysLate > 0 ? daysLate * FINE_PER_DAY_RUPEES : 0 });
});

/** Students can only cancel their own reservation. Registered before /:id routes for the same
 * reason as /issues/active above. */
booksRouter.post("/reservations/:id/cancel", requireRole("STUDENT"), async (req, res) => {
  const profile = await prisma.studentProfile.findUnique({ where: { userId: req.user!.sub } });
  if (!profile) return res.status(404).json({ error: "Student profile not found" });

  const reservation = await prisma.bookReservation.findUnique({ where: { id: req.params.id } });
  if (!reservation || reservation.studentId !== profile.id) {
    return res.status(404).json({ error: "Reservation not found" });
  }

  const updated = await prisma.bookReservation.update({
    where: { id: reservation.id },
    data: { status: "CANCELLED" },
  });
  res.json({ reservation: updated });
});

/** Fine management for librarians — every fine across every student, newest first. */
booksRouter.get("/fines", requireRole("LIBRARIAN", "ADMIN"), async (_req, res) => {
  const fines = await prisma.fine.findMany({
    include: { student: { include: { user: true } } },
    orderBy: { createdAt: "desc" },
  });

  res.json({
    fines: fines.map((f) => ({
      id: f.id,
      studentName: f.student.user.name,
      rollNumber: f.student.rollNumber,
      amount: f.amount,
      reason: f.reason,
      paid: f.paid,
      createdAt: f.createdAt.toISOString().slice(0, 10),
    })),
  });
});

booksRouter.patch("/fines/:id/pay", requireRole("LIBRARIAN", "ADMIN"), async (req, res) => {
  const fine = await prisma.fine.findUnique({ where: { id: req.params.id } });
  if (!fine) return res.status(404).json({ error: "Fine not found" });
  if (fine.paid) return res.status(409).json({ error: "This fine is already marked paid" });

  const updated = await prisma.fine.update({ where: { id: fine.id }, data: { paid: true, paidAt: new Date() } });
  res.json({ fine: updated });
});

const createBookSchema = z.object({
  isbn: z.string().min(1),
  title: z.string().min(1),
  author: z.string().min(1),
  category: z.string().min(1),
  copyCount: z.number().int().min(0).max(50).default(1),
});

booksRouter.post("/", requireRole("LIBRARIAN", "ADMIN"), async (req, res) => {
  const parsed = createBookSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const existing = await prisma.book.findUnique({ where: { isbn: parsed.data.isbn } });
  if (existing) return res.status(409).json({ error: "A book with that ISBN already exists" });

  const book = await prisma.book.create({
    data: {
      isbn: parsed.data.isbn,
      title: parsed.data.title,
      author: parsed.data.author,
      category: parsed.data.category,
      copies: {
        create: Array.from({ length: parsed.data.copyCount }, (_, i) => ({
          copyNumber: `C-${String(i + 1).padStart(3, "0")}`,
        })),
      },
    },
    include: { copies: true },
  });

  res.status(201).json({ book });
});

const updateBookSchema = z.object({
  title: z.string().min(1).optional(),
  author: z.string().min(1).optional(),
  category: z.string().min(1).optional(),
});

booksRouter.patch("/:id", requireRole("LIBRARIAN", "ADMIN"), async (req, res) => {
  const parsed = updateBookSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const book = await prisma.book
    .update({ where: { id: req.params.id }, data: parsed.data })
    .catch(() => null);
  if (!book) return res.status(404).json({ error: "Book not found" });

  res.json({ book });
});

booksRouter.delete("/:id", requireRole("LIBRARIAN", "ADMIN"), async (req, res) => {
  const [activeIssue, pendingReservation] = await Promise.all([
    prisma.bookIssue.findFirst({ where: { bookCopy: { bookId: req.params.id }, status: { not: "RETURNED" } } }),
    prisma.bookReservation.findFirst({ where: { bookId: req.params.id, status: "PENDING" } }),
  ]);
  if (activeIssue) {
    return res.status(409).json({ error: "Can't delete a book with copies currently issued" });
  }
  if (pendingReservation) {
    return res.status(409).json({ error: "Can't delete a book with a pending reservation on it" });
  }

  try {
    await prisma.book.delete({ where: { id: req.params.id } });
  } catch {
    return res.status(404).json({ error: "Book not found or could not be deleted" });
  }

  res.json({ ok: true });
});

booksRouter.post("/:id/copies", requireRole("LIBRARIAN", "ADMIN"), async (req, res) => {
  const book = await prisma.book.findUnique({ where: { id: req.params.id }, include: { copies: true } });
  if (!book) return res.status(404).json({ error: "Book not found" });

  const nextNumber = book.copies.length + 1;
  const copy = await prisma.bookCopy.create({
    data: { bookId: book.id, copyNumber: `C-${String(nextNumber).padStart(3, "0")}` },
  });
  res.status(201).json({ copy });
});

const updateCopySchema = z.object({ status: z.enum(["AVAILABLE", "LOST", "DAMAGED"]) });

booksRouter.patch("/:bookId/copies/:copyId", requireRole("LIBRARIAN", "ADMIN"), async (req, res) => {
  const parsed = updateCopySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "`status` must be AVAILABLE, LOST or DAMAGED" });

  const copy = await prisma.bookCopy.findUnique({ where: { id: req.params.copyId } });
  if (!copy || copy.bookId !== req.params.bookId) return res.status(404).json({ error: "Copy not found" });
  if (copy.status === "ISSUED") {
    return res.status(409).json({ error: "This copy is currently issued — return it first" });
  }

  const updated = await prisma.bookCopy.update({ where: { id: copy.id }, data: { status: parsed.data.status } });
  res.json({ copy: updated });
});

booksRouter.delete("/:bookId/copies/:copyId", requireRole("LIBRARIAN", "ADMIN"), async (req, res) => {
  const copy = await prisma.bookCopy.findUnique({ where: { id: req.params.copyId } });
  if (!copy || copy.bookId !== req.params.bookId) return res.status(404).json({ error: "Copy not found" });
  if (copy.status === "ISSUED") {
    return res.status(409).json({ error: "This copy is currently issued — return it before removing it" });
  }

  await prisma.bookCopy.delete({ where: { id: copy.id } });
  res.json({ ok: true });
});

// Either `rollNumber` (manual entry) or `token` (scanning the student's digital card QR) may be
// used to identify the borrower — the scan flow is just a faster way to fill in the same thing.
const issueSchema = z
  .object({
    rollNumber: z.string().min(1).optional(),
    token: z.string().min(1).optional(),
    dueInDays: z.number().int().min(1).max(90).default(14),
  })
  .refine((v) => v.rollNumber || v.token, { message: "Either `rollNumber` or `token` is required" });

booksRouter.post("/:id/issue", requireRole("LIBRARIAN", "ADMIN"), async (req, res) => {
  const parsed = issueSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Either `rollNumber` or `token` is required" });

  let student;
  if (parsed.data.token) {
    let studentId: string;
    try {
      studentId = verifyLibraryCardToken(parsed.data.token).studentId;
    } catch {
      return res.status(401).json({ error: "This QR code is invalid or has expired — ask the student to refresh it" });
    }
    student = await prisma.studentProfile.findUnique({ where: { id: studentId } });
  } else {
    student = await prisma.studentProfile.findUnique({ where: { rollNumber: parsed.data.rollNumber! } });
  }
  if (!student) return res.status(404).json({ error: "No student found for this card" });
  if (student.cardValidUntil && student.cardValidUntil < new Date()) {
    return res.status(403).json({ error: `This card expired on ${student.cardValidUntil.toISOString().slice(0, 10)} — the student needs to renew it` });
  }

  const block = await isBlockedFromBorrowing(student.id);
  if (block.blocked) return res.status(409).json({ error: block.reason });

  const availableCopy = await prisma.bookCopy.findFirst({
    where: { bookId: req.params.id, status: "AVAILABLE" },
  });
  if (!availableCopy) {
    return res.status(409).json({ error: "No available copies — the student can place a reservation instead" });
  }

  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate() + parsed.data.dueInDays);

  const [, issue] = await prisma.$transaction([
    prisma.bookCopy.update({ where: { id: availableCopy.id }, data: { status: "ISSUED" } }),
    prisma.bookIssue.create({
      data: { bookCopyId: availableCopy.id, studentId: student.id, dueDate },
      include: { bookCopy: { include: { book: true } }, student: { include: { user: true } } },
    }),
  ]);

  res.status(201).json({
    issue: {
      id: issue.id,
      bookTitle: issue.bookCopy.book.title,
      copyNumber: issue.bookCopy.copyNumber,
      studentName: issue.student.user.name,
      dueDate: issue.dueDate.toISOString().slice(0, 10),
    },
  });
});

booksRouter.post("/:id/reserve", requireRole("STUDENT"), async (req, res) => {
  const profile = await prisma.studentProfile.findUnique({ where: { userId: req.user!.sub } });
  if (!profile) return res.status(404).json({ error: "Student profile not found" });

  const block = await isBlockedFromBorrowing(profile.id);
  if (block.blocked) return res.status(409).json({ error: block.reason });

  const book = await prisma.book.findUnique({ where: { id: req.params.id }, include: { copies: true } });
  if (!book) return res.status(404).json({ error: "Book not found" });

  const hasAvailableCopy = book.copies.some((c) => c.status === "AVAILABLE");
  if (hasAvailableCopy) {
    return res.status(409).json({ error: "A copy is available right now — ask a librarian to issue it instead" });
  }

  const existing = await prisma.bookReservation.findFirst({
    where: { bookId: book.id, studentId: profile.id, status: "PENDING" },
  });
  if (existing) return res.status(409).json({ error: "You already have a pending reservation for this book" });

  const reservation = await prisma.bookReservation.create({ data: { bookId: book.id, studentId: profile.id } });
  res.status(201).json({ reservation });
});
