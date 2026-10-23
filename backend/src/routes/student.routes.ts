import { Router } from "express";
import path from "node:path";
import { requireAuth } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { prisma } from "../db/prisma";
import { buildStudentContext } from "../services/studentContext";

export const studentRouter = Router();

studentRouter.use(requireAuth, requireRole("STUDENT"));

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

async function getStudentProfile(userId: string) {
  return prisma.studentProfile.findUnique({ where: { userId } });
}

studentRouter.get("/dashboard", async (req, res) => {
  const context = await buildStudentContext(req.user!.sub);
  if (!context) return res.status(404).json({ error: "Student profile not found" });
  res.json(context);
});

/** Profile fields for the digital library card. The QR code itself is a separate concern — see
 * GET /library/card-token — rendered client-side from a short-lived signed token, not from raw
 * student data here. */
studentRouter.get("/library-card", async (req, res) => {
  const profile = await prisma.studentProfile.findUnique({
    where: { userId: req.user!.sub },
    include: { user: true, department: true },
  });
  if (!profile) return res.status(404).json({ error: "Student profile not found" });

  res.json({
    name: profile.user.name,
    rollNumber: profile.rollNumber,
    department: profile.department.name,
    year: profile.year,
    libraryCardId: profile.libraryCardId,
    hasPhoto: profile.photoUrl !== null,
    mobileNumber: profile.mobileNumber,
    cardValidUntil: profile.cardValidUntil ? profile.cardValidUntil.toISOString().slice(0, 10) : null,
  });
});

/** Streams the student's own library-card photo (set when their card application is approved). */
studentRouter.get("/library-card/photo", async (req, res) => {
  const profile = await getStudentProfile(req.user!.sub);
  if (!profile || !profile.photoUrl) return res.status(404).json({ error: "No photo on file" });
  res.sendFile(path.resolve(profile.photoUrl));
});

studentRouter.get("/timetable", async (req, res) => {
  const profile = await getStudentProfile(req.user!.sub);
  if (!profile) return res.status(404).json({ error: "Student profile not found" });

  const entries = await prisma.timetableEntry.findMany({
    where: {
      departmentId: profile.departmentId,
      year: profile.year,
      semester: profile.semester,
      section: profile.section,
    },
    orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
  });

  res.json({
    entries: entries.map((e) => ({
      dayOfWeek: e.dayOfWeek,
      dayName: DAY_NAMES[e.dayOfWeek],
      time: `${e.startTime}-${e.endTime}`,
      subject: e.subject,
      faculty: e.facultyName,
      room: e.room,
    })),
  });
});

studentRouter.get("/attendance", async (req, res) => {
  const profile = await getStudentProfile(req.user!.sub);
  if (!profile) return res.status(404).json({ error: "Student profile not found" });

  const records = await prisma.attendanceRecord.findMany({ where: { studentId: profile.id } });

  const bySubject = new Map<string, { present: number; total: number }>();
  for (const r of records) {
    const entry = bySubject.get(r.subject) ?? { present: 0, total: 0 };
    entry.total += 1;
    if (r.status === "PRESENT") entry.present += 1;
    bySubject.set(r.subject, entry);
  }

  const subjects = Array.from(bySubject.entries()).map(([subject, { present, total }]) => ({
    subject,
    present,
    total,
    percent: Math.round((present / total) * 100),
  }));

  const totalPresent = records.filter((r) => r.status === "PRESENT").length;
  const overallPercent = records.length > 0 ? Math.round((totalPresent / records.length) * 100) : null;

  // Weekly trend (Monday-start), only weeks that actually have records — a 0%-attendance week
  // with no classes at all would be misleading to chart.
  const weekMap = new Map<string, { present: number; total: number }>();
  for (const r of records) {
    const d = new Date(r.date.getFullYear(), r.date.getMonth(), r.date.getDate());
    const dayOffset = (d.getDay() + 6) % 7; // days since Monday
    d.setDate(d.getDate() - dayOffset);
    const key = d.toISOString().slice(0, 10);
    const entry = weekMap.get(key) ?? { present: 0, total: 0 };
    entry.total += 1;
    if (r.status === "PRESENT") entry.present += 1;
    weekMap.set(key, entry);
  }
  const weeklyTrend = Array.from(weekMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([weekStart, { present, total }]) => ({ weekStart, percent: Math.round((present / total) * 100) }));

  res.json({ overallPercent, subjects, weeklyTrend });
});

studentRouter.get("/assignments", async (req, res) => {
  const profile = await getStudentProfile(req.user!.sub);
  if (!profile) return res.status(404).json({ error: "Student profile not found" });

  const assignments = await prisma.assignment.findMany({
    where: { departmentId: profile.departmentId, year: profile.year, semester: profile.semester },
    include: { faculty: { select: { name: true } } },
    orderBy: { dueDate: "asc" },
  });

  res.json({
    assignments: assignments.map((a) => ({
      id: a.id,
      title: a.title,
      description: a.description,
      dueDate: a.dueDate.toISOString().slice(0, 10),
      faculty: a.faculty.name,
      fileUrl: a.fileUrl,
    })),
  });
});

studentRouter.get("/grades", async (req, res) => {
  const profile = await getStudentProfile(req.user!.sub);
  if (!profile) return res.status(404).json({ error: "Student profile not found" });

  const grades = await prisma.grade.findMany({
    where: { studentId: profile.id },
    include: { exam: true },
    orderBy: { exam: { examDate: "desc" } },
  });

  res.json({
    grades: grades.map((g) => ({
      id: g.id,
      examTitle: g.exam.title,
      subject: g.exam.subject,
      examDate: g.exam.examDate.toISOString().slice(0, 10),
      marksObtained: g.marksObtained,
      maxMarks: g.maxMarks,
      percent: Math.round((g.marksObtained / g.maxMarks) * 100),
    })),
  });
});

/** Streams an assignment's attachment, scoped to the same cohort check as the listing above. */
studentRouter.get("/assignments/:id/file", async (req, res) => {
  const profile = await getStudentProfile(req.user!.sub);
  if (!profile) return res.status(404).json({ error: "Student profile not found" });

  const assignment = await prisma.assignment.findUnique({ where: { id: req.params.id } });
  if (!assignment || !assignment.fileUrl) return res.status(404).json({ error: "No file for this assignment" });
  if (
    assignment.departmentId !== profile.departmentId ||
    assignment.year !== profile.year ||
    assignment.semester !== profile.semester
  ) {
    return res.status(403).json({ error: "You don't have access to this assignment" });
  }

  res.sendFile(path.resolve(assignment.fileUrl));
});

studentRouter.get("/library-overview", async (req, res) => {
  const profile = await getStudentProfile(req.user!.sub);
  if (!profile) return res.status(404).json({ error: "Student profile not found" });

  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const [issues, reservations, visitsThisMonth, recentVisits, unpaidFines] = await Promise.all([
    prisma.bookIssue.findMany({
      where: { studentId: profile.id },
      include: { bookCopy: { include: { book: true } } },
      orderBy: { issueDate: "desc" },
    }),
    prisma.bookReservation.findMany({
      where: { studentId: profile.id, status: "PENDING" },
      include: { book: true },
      orderBy: { reservedAt: "desc" },
    }),
    prisma.libraryVisit.findMany({ where: { studentId: profile.id, entryTime: { gte: startOfMonth } } }),
    prisma.libraryVisit.findMany({
      where: { studentId: profile.id },
      orderBy: { entryTime: "desc" },
      take: 5,
    }),
    prisma.fine.findMany({ where: { studentId: profile.id, paid: false }, orderBy: { createdAt: "desc" } }),
  ]);

  const totalUnpaidFines = unpaidFines.reduce((sum, f) => sum + f.amount, 0);

  const activeIssues = issues.filter((i) => i.status !== "RETURNED");
  const returnedIssues = issues.filter((i) => i.status === "RETURNED");
  const overdueBooks = activeIssues.filter((i) => i.dueDate < now).length;
  const totalMinutesThisMonth = visitsThisMonth.reduce((sum, v) => sum + (v.durationMinutes ?? 0), 0);

  res.json({
    booksIssued: activeIssues.length,
    overdueBooks,
    visitsThisMonth: visitsThisMonth.length,
    totalHoursThisMonth: formatDuration(totalMinutesThisMonth),
    currentReservations: reservations.length,
    totalUnpaidFines,
    fines: unpaidFines.map((f) => ({
      id: f.id,
      amount: f.amount,
      reason: f.reason,
      createdAt: f.createdAt.toISOString().slice(0, 10),
    })),
    issuedBooks: activeIssues.map((i) => ({
      issueId: i.id,
      title: i.bookCopy.book.title,
      dueDate: i.dueDate.toISOString().slice(0, 10),
      status: i.status,
      isOverdue: i.dueDate < now,
    })),
    reservations: reservations.map((r) => ({
      id: r.id,
      title: r.book.title,
      reservedAt: r.reservedAt.toISOString().slice(0, 10),
      status: r.status,
    })),
    borrowingHistory: returnedIssues.map((i) => ({
      title: i.bookCopy.book.title,
      issueDate: i.issueDate.toISOString().slice(0, 10),
      returnDate: i.returnDate ? i.returnDate.toISOString().slice(0, 10) : null,
    })),
    recentActivity: recentVisits.map((v) => ({
      date: v.entryTime.toISOString().slice(0, 10),
      type: "Visit",
      duration: v.durationMinutes !== null ? formatDuration(v.durationMinutes) : "Ongoing",
    })),
  });
});
