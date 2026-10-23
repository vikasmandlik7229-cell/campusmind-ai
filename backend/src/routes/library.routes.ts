import { Router } from "express";
import multer from "multer";
import path from "node:path";
import { z } from "zod";
import { requireAuth } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { prisma } from "../db/prisma";
import { signLibraryCardToken, verifyLibraryCardToken } from "../utils/jwt";

export const libraryRouter = Router();

const upload = multer({ dest: path.join(__dirname, "../../uploads") });

/** The flat fee for the optional time-bound card — collected in person, see CARD_PAYMENT_NOTE. */
const CARD_APPLICATION_FEE_RUPEES = 200;

libraryRouter.use(requireAuth);

/** Issues a short-lived signed token (studentId + issuedAt) for the authenticated student's
 * digital library card QR code — the QR encodes this token, not raw student data, and a scan is
 * only valid for a couple of minutes. The frontend renders the QR client-side from this token and
 * re-fetches it before it expires. */
libraryRouter.get("/card-token", requireRole("STUDENT"), async (req, res) => {
  const profile = await prisma.studentProfile.findUnique({ where: { userId: req.user!.sub } });
  if (!profile) return res.status(404).json({ error: "Student profile not found" });

  const token = signLibraryCardToken(profile.id);
  res.json({ token, expiresInSeconds: 120 });
});

const scanSchema = z.object({ token: z.string().min(1) });

/** Scanning a digital card toggles entry/exit: first scan of the day logs entry, next logs exit.
 * Verifies the signed card token (not a raw library card ID) before trusting it. */
libraryRouter.post("/checkin", requireRole("LIBRARIAN", "ADMIN"), async (req, res) => {
  const parsed = scanSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "`token` is required" });

  let studentId: string;
  try {
    studentId = verifyLibraryCardToken(parsed.data.token).studentId;
  } catch {
    return res.status(401).json({ error: "This QR code is invalid or has expired — ask the student to refresh it" });
  }

  const profile = await prisma.studentProfile.findUnique({ where: { id: studentId }, include: { user: true, department: true } });
  if (!profile) return res.status(404).json({ error: "No student found for this card" });
  if (profile.cardValidUntil && profile.cardValidUntil < new Date()) {
    return res.status(403).json({ error: `This card expired on ${profile.cardValidUntil.toISOString().slice(0, 10)} — the student needs to renew it` });
  }

  const studentInfo = {
    studentId: profile.id,
    name: profile.user.name,
    rollNumber: profile.rollNumber,
    department: profile.department.name,
    year: profile.year,
    section: profile.section,
    hasPhoto: profile.photoUrl !== null,
    cardValidUntil: profile.cardValidUntil ? profile.cardValidUntil.toISOString().slice(0, 10) : null,
  };

  const openVisit = await prisma.libraryVisit.findFirst({
    where: { studentId: profile.id, exitTime: null },
    orderBy: { entryTime: "desc" },
  });

  if (openVisit) {
    const exitTime = new Date();
    const durationMinutes = Math.round((exitTime.getTime() - openVisit.entryTime.getTime()) / 60000);
    const visit = await prisma.libraryVisit.update({
      where: { id: openVisit.id },
      data: { exitTime, durationMinutes },
    });
    return res.json({ action: "EXIT", student: profile.user.name, studentInfo, visit });
  }

  const visit = await prisma.libraryVisit.create({ data: { studentId: profile.id } });
  res.json({ action: "ENTRY", student: profile.user.name, studentInfo, visit });
});

/** Resolves a scanned card to the student's identity and current loans, for the librarian's
 * issue/return screen — unlike /checkin, this doesn't log a visit or toggle entry/exit. */
libraryRouter.post("/resolve-card", requireRole("LIBRARIAN", "ADMIN"), async (req, res) => {
  const parsed = scanSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "`token` is required" });

  let studentId: string;
  try {
    studentId = verifyLibraryCardToken(parsed.data.token).studentId;
  } catch {
    return res.status(401).json({ error: "This QR code is invalid or has expired — ask the student to refresh it" });
  }

  const profile = await prisma.studentProfile.findUnique({
    where: { id: studentId },
    include: {
      user: true,
      department: true,
      bookIssues: { where: { status: { not: "RETURNED" } }, include: { bookCopy: { include: { book: true } } } },
    },
  });
  if (!profile) return res.status(404).json({ error: "No student found for this card" });

  const cardExpired = profile.cardValidUntil !== null && profile.cardValidUntil < new Date();

  res.json({
    studentId: profile.id,
    name: profile.user.name,
    rollNumber: profile.rollNumber,
    department: profile.department.name,
    year: profile.year,
    section: profile.section,
    hasPhoto: profile.photoUrl !== null,
    cardExpired,
    activeIssues: profile.bookIssues.map((i) => ({
      issueId: i.id,
      title: i.bookCopy.book.title,
      copyNumber: i.bookCopy.copyNumber,
      dueDate: i.dueDate.toISOString().slice(0, 10),
      isOverdue: i.dueDate < new Date(),
    })),
  });
});

/** Today's visitor log — who's checked in/out, in order, for the librarian's scan screen. */
libraryRouter.get("/visits/today", requireRole("LIBRARIAN", "ADMIN"), async (_req, res) => {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const visits = await prisma.libraryVisit.findMany({
    where: { entryTime: { gte: startOfDay } },
    include: { student: { include: { user: true } } },
    orderBy: { entryTime: "desc" },
  });

  res.json({
    visits: visits.map((v) => ({
      id: v.id,
      name: v.student.user.name,
      rollNumber: v.student.rollNumber,
      entryTime: v.entryTime.toISOString(),
      exitTime: v.exitTime ? v.exitTime.toISOString() : null,
      durationMinutes: v.durationMinutes,
    })),
  });
});

// --- Library card applications (optional time-bound card, see schema comment) ---

libraryRouter.get("/card-application/mine", requireRole("STUDENT"), async (req, res) => {
  const profile = await prisma.studentProfile.findUnique({ where: { userId: req.user!.sub } });
  if (!profile) return res.status(404).json({ error: "Student profile not found" });

  const latest = await prisma.libraryCardApplication.findFirst({
    where: { studentId: profile.id },
    orderBy: { createdAt: "desc" },
  });

  res.json({
    cardValidUntil: profile.cardValidUntil ? profile.cardValidUntil.toISOString().slice(0, 10) : null,
    feeAmount: CARD_APPLICATION_FEE_RUPEES,
    application: latest && {
      id: latest.id,
      status: latest.status,
      paid: latest.paid,
      validUntil: latest.validUntil ? latest.validUntil.toISOString().slice(0, 10) : null,
      createdAt: latest.createdAt.toISOString().slice(0, 10),
    },
  });
});

libraryRouter.post("/card-application", requireRole("STUDENT"), upload.single("photo"), async (req, res) => {
  const mobileNumber = typeof req.body.mobileNumber === "string" ? req.body.mobileNumber.trim() : "";
  if (!/^\d{10}$/.test(mobileNumber)) {
    return res.status(400).json({ error: "A valid 10-digit mobile number is required" });
  }

  const profile = await prisma.studentProfile.findUnique({ where: { userId: req.user!.sub } });
  if (!profile) return res.status(404).json({ error: "Student profile not found" });

  const pending = await prisma.libraryCardApplication.findFirst({ where: { studentId: profile.id, status: "PENDING" } });
  if (pending) return res.status(409).json({ error: "You already have a pending application" });

  const application = await prisma.libraryCardApplication.create({
    data: {
      studentId: profile.id,
      mobileNumber,
      photoUrl: req.file ? req.file.path : null,
      feeAmount: CARD_APPLICATION_FEE_RUPEES,
    },
  });

  res.status(201).json({ application });
});

/** Pending-first so the librarian sees what needs action before history. */
/** Streams an application's photo. Scoped to the application id (not a raw client-supplied path)
 * so there's no path-traversal surface here. */
libraryRouter.get("/card-applications/:id/photo", requireRole("LIBRARIAN", "ADMIN"), async (req, res) => {
  const application = await prisma.libraryCardApplication.findUnique({ where: { id: req.params.id } });
  if (!application || !application.photoUrl) return res.status(404).json({ error: "No photo for this application" });
  res.sendFile(path.resolve(application.photoUrl));
});

/** Streams a student's own on-file photo for the librarian's scan screen — same scoped-by-id
 * pattern as the application photo above. */
libraryRouter.get("/students/:id/photo", requireRole("LIBRARIAN", "ADMIN"), async (req, res) => {
  const profile = await prisma.studentProfile.findUnique({ where: { id: req.params.id } });
  if (!profile || !profile.photoUrl) return res.status(404).json({ error: "No photo on file" });
  res.sendFile(path.resolve(profile.photoUrl));
});

libraryRouter.get("/card-applications", requireRole("LIBRARIAN", "ADMIN"), async (_req, res) => {
  const applications = await prisma.libraryCardApplication.findMany({
    include: { student: { include: { user: true, department: true } } },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
  });

  res.json({
    applications: applications.map((a) => ({
      id: a.id,
      studentName: a.student.user.name,
      rollNumber: a.student.rollNumber,
      department: a.student.department.name,
      year: a.student.year,
      mobileNumber: a.mobileNumber,
      photoUrl: a.photoUrl,
      feeAmount: a.feeAmount,
      paid: a.paid,
      status: a.status,
      validUntil: a.validUntil ? a.validUntil.toISOString().slice(0, 10) : null,
      createdAt: a.createdAt.toISOString().slice(0, 10),
    })),
  });
});

const approveSchema = z.object({ years: z.number().int().min(1).max(5), markPaid: z.boolean() });

libraryRouter.post("/card-applications/:id/approve", requireRole("LIBRARIAN", "ADMIN"), async (req, res) => {
  const parsed = approveSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "`years` (1-5) and `markPaid` are required" });

  const application = await prisma.libraryCardApplication.findUnique({ where: { id: req.params.id } });
  if (!application) return res.status(404).json({ error: "Application not found" });
  if (application.status !== "PENDING") return res.status(409).json({ error: "This application was already reviewed" });
  if (!parsed.data.markPaid) {
    return res.status(400).json({ error: "Payment must be collected and marked before approving" });
  }

  const validUntil = new Date();
  validUntil.setFullYear(validUntil.getFullYear() + parsed.data.years);

  const [updatedApplication] = await prisma.$transaction([
    prisma.libraryCardApplication.update({
      where: { id: application.id },
      data: {
        status: "APPROVED",
        paid: true,
        validYears: parsed.data.years,
        validUntil,
        reviewedById: req.user!.sub,
        reviewedAt: new Date(),
      },
    }),
    prisma.studentProfile.update({
      where: { id: application.studentId },
      data: {
        mobileNumber: application.mobileNumber,
        photoUrl: application.photoUrl ?? undefined,
        cardValidUntil: validUntil,
      },
    }),
  ]);

  res.json({ application: updatedApplication });
});

libraryRouter.post("/card-applications/:id/reject", requireRole("LIBRARIAN", "ADMIN"), async (req, res) => {
  const application = await prisma.libraryCardApplication.findUnique({ where: { id: req.params.id } });
  if (!application) return res.status(404).json({ error: "Application not found" });
  if (application.status !== "PENDING") return res.status(409).json({ error: "This application was already reviewed" });

  const updated = await prisma.libraryCardApplication.update({
    where: { id: application.id },
    data: { status: "REJECTED", reviewedById: req.user!.sub, reviewedAt: new Date() },
  });
  res.json({ application: updated });
});

const DAY_MS = 24 * 60 * 60 * 1000;

function dateKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}
function monthKey(d: Date): string {
  return d.toISOString().slice(0, 7);
}
/** Monday-start of the week containing `d`. */
function startOfWeek(d: Date): Date {
  const date = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = date.getDay();
  const diff = (day + 6) % 7; // days since Monday
  date.setDate(date.getDate() - diff);
  return date;
}

/** Aggregated library analytics — visitor trends, peak hours, most active students, and
 * borrowing stats. Computed in JS over the full visit/issue history rather than SQL GROUP BY,
 * which is simpler and entirely adequate at this prototype's data volume. */
libraryRouter.get("/analytics", requireRole("LIBRARIAN", "ADMIN"), async (_req, res) => {
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const [visits, issues] = await Promise.all([
    prisma.libraryVisit.findMany({ include: { student: { include: { user: true } } } }),
    prisma.bookIssue.findMany({ include: { bookCopy: { include: { book: true } } } }),
  ]);

  const visitsToday = visits.filter((v) => v.entryTime >= startOfDay).length;
  const visitsThisMonth = visits.filter((v) => v.entryTime >= startOfMonth).length;
  const totalVisits = visits.length;
  const activeIssues = issues.filter((i) => i.status !== "RETURNED").length;
  const overdueIssues = issues.filter((i) => i.status !== "RETURNED" && i.dueDate < now).length;

  const completedVisits = visits.filter((v) => v.durationMinutes !== null);
  const avgDurationMinutes =
    completedVisits.length > 0
      ? Math.round(completedVisits.reduce((sum, v) => sum + (v.durationMinutes ?? 0), 0) / completedVisits.length)
      : 0;

  // Daily visits, last 14 days.
  const dailyMap = new Map<string, number>();
  for (let i = 13; i >= 0; i--) {
    dailyMap.set(dateKey(new Date(now.getTime() - i * DAY_MS)), 0);
  }
  for (const v of visits) {
    const key = dateKey(v.entryTime);
    if (dailyMap.has(key)) dailyMap.set(key, (dailyMap.get(key) ?? 0) + 1);
  }
  const dailyVisits = Array.from(dailyMap.entries()).map(([date, count]) => ({ date, count }));

  // Weekly visits, last 8 weeks (Monday-start).
  const weeklyMap = new Map<string, number>();
  for (let i = 7; i >= 0; i--) {
    const weekStart = startOfWeek(new Date(now.getTime() - i * 7 * DAY_MS));
    weeklyMap.set(dateKey(weekStart), 0);
  }
  for (const v of visits) {
    const key = dateKey(startOfWeek(v.entryTime));
    if (weeklyMap.has(key)) weeklyMap.set(key, (weeklyMap.get(key) ?? 0) + 1);
  }
  const weeklyVisits = Array.from(weeklyMap.entries()).map(([weekStart, count]) => ({ weekStart, count }));

  // Monthly visits, last 6 months.
  const monthlyMap = new Map<string, number>();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    monthlyMap.set(monthKey(d), 0);
  }
  for (const v of visits) {
    const key = monthKey(v.entryTime);
    if (monthlyMap.has(key)) monthlyMap.set(key, (monthlyMap.get(key) ?? 0) + 1);
  }
  const monthlyVisits = Array.from(monthlyMap.entries()).map(([month, count]) => ({ month, count }));

  // Peak hours, 0–23.
  const hourCounts = new Array(24).fill(0);
  for (const v of visits) hourCounts[v.entryTime.getHours()] += 1;
  const peakHours = hourCounts.map((count, hour) => ({ hour, count }));

  // Most active students by visit count.
  const studentVisitCounts = new Map<string, { name: string; rollNumber: string; count: number }>();
  for (const v of visits) {
    const key = v.studentId;
    const entry = studentVisitCounts.get(key) ?? { name: v.student.user.name, rollNumber: v.student.rollNumber, count: 0 };
    entry.count += 1;
    studentVisitCounts.set(key, entry);
  }
  const mostActiveStudents = Array.from(studentVisitCounts.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  // Most borrowed books and categories (all issues, not just active ones).
  const bookCounts = new Map<string, number>();
  const categoryCounts = new Map<string, number>();
  for (const i of issues) {
    const title = i.bookCopy.book.title;
    const category = i.bookCopy.book.category;
    bookCounts.set(title, (bookCounts.get(title) ?? 0) + 1);
    categoryCounts.set(category, (categoryCounts.get(category) ?? 0) + 1);
  }
  const mostBorrowedBooks = Array.from(bookCounts.entries())
    .map(([title, count]) => ({ title, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);
  const mostBorrowedCategories = Array.from(categoryCounts.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  res.json({
    totals: { visitsToday, visitsThisMonth, totalVisits, avgDurationMinutes, activeIssues, overdueIssues },
    dailyVisits,
    weeklyVisits,
    monthlyVisits,
    peakHours,
    mostActiveStudents,
    mostBorrowedBooks,
    mostBorrowedCategories,
  });
});
