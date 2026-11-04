import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { prisma } from "../db/prisma";

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole("ADMIN"));

/** For the timetable form's faculty picker — lets admins assign a real faculty account to a
 * class instead of typing a name that might not match anyone, which used to make it impossible
 * for faculty to find "their" classes. */
adminRouter.get("/faculty-list", async (_req, res) => {
  const faculty = await prisma.facultyProfile.findMany({
    include: { user: true, department: true },
    orderBy: { user: { name: "asc" } },
  });

  res.json({
    faculty: faculty.map((f) => ({
      id: f.id,
      name: f.user.name,
      department: f.department.name,
    })),
  });
});

adminRouter.get("/users", async (_req, res) => {
  const users = await prisma.user.findMany({
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isBlocked: true,
      createdAt: true,
      studentProfile: { include: { department: true } },
      facultyProfile: { include: { department: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  res.json({
    users: users.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      isBlocked: u.isBlocked,
      createdAt: u.createdAt.toISOString().slice(0, 10),
      department: u.studentProfile?.department.name ?? u.facultyProfile?.department.name ?? null,
      rollNumber: u.studentProfile?.rollNumber ?? null,
    })),
  });
});

adminRouter.patch("/users/:id/block", async (req, res) => {
  if (req.params.id === req.user!.sub) {
    return res.status(400).json({ error: "You can't block your own account" });
  }
  const blocked = req.body?.blocked;
  if (typeof blocked !== "boolean") {
    return res.status(400).json({ error: "`blocked` (boolean) is required" });
  }

  const user = await prisma.user.update({ where: { id: req.params.id }, data: { isBlocked: blocked } }).catch(() => null);
  if (!user) return res.status(404).json({ error: "User not found" });

  res.json({ user: { id: user.id, isBlocked: user.isBlocked } });
});

/** Students in every department, each with their current attendance % — the admin-wide
 * equivalent of the faculty "my students" view (which is scoped to one department). */
adminRouter.get("/students", async (_req, res) => {
  const profiles = await prisma.studentProfile.findMany({
    include: { user: true, department: true, attendanceRecords: true },
    orderBy: { rollNumber: "asc" },
  });

  res.json({
    students: profiles.map((p) => {
      const present = p.attendanceRecords.filter((r) => r.status === "PRESENT").length;
      const percent = p.attendanceRecords.length > 0 ? Math.round((present / p.attendanceRecords.length) * 100) : null;
      return {
        userId: p.userId,
        name: p.user.name,
        email: p.user.email,
        rollNumber: p.rollNumber,
        department: p.department.name,
        year: p.year,
        semester: p.semester,
        section: p.section,
        attendancePercent: percent,
      };
    }),
  });
});

adminRouter.delete("/users/:id", async (req, res) => {
  if (req.params.id === req.user!.sub) {
    return res.status(400).json({ error: "You can't delete your own account" });
  }

  const studentProfile = await prisma.studentProfile.findUnique({ where: { userId: req.params.id } });

  if (studentProfile) {
    // BookIssue/BookReservation/LibraryVisit aren't cascade-deleted by the schema (unlike
    // attendance/fines/grades/card applications), since they're normally kept as an audit trail —
    // which previously meant a student who'd EVER borrowed or visited the library could never be
    // deleted at all, with an error message that didn't even mention why. Block only on records
    // that are still active (deleting those would orphan a book copy mid-loan or a live
    // reservation); clear out pure history before deleting the account.
    const [activeIssue, pendingReservation] = await Promise.all([
      prisma.bookIssue.findFirst({ where: { studentId: studentProfile.id, status: { not: "RETURNED" } } }),
      prisma.bookReservation.findFirst({ where: { studentId: studentProfile.id, status: "PENDING" } }),
    ]);
    if (activeIssue) {
      return res.status(409).json({ error: "Can't delete a student with a book currently checked out — return it first" });
    }
    if (pendingReservation) {
      return res.status(409).json({ error: "Can't delete a student with a pending book reservation — cancel it first" });
    }

    await prisma.$transaction([
      prisma.bookIssue.deleteMany({ where: { studentId: studentProfile.id } }),
      prisma.bookReservation.deleteMany({ where: { studentId: studentProfile.id } }),
      prisma.libraryVisit.deleteMany({ where: { studentId: studentProfile.id } }),
    ]);
  }

  try {
    await prisma.user.delete({ where: { id: req.params.id } });
  } catch {
    // Most commonly: this user authored notices/documents/assignments, which aren't set up to
    // cascade-delete (unlike their role profile, which is). Report it instead of claiming success.
    return res.status(409).json({
      error: "Couldn't delete this user — they likely authored notices, documents or assignments that reference them",
    });
  }

  res.json({ ok: true });
});

// --- Roll-number roster (what self-registration checks against) ---

adminRouter.get("/roll-numbers", async (_req, res) => {
  const entries = await prisma.allowedRollNumber.findMany({
    include: { department: true },
    orderBy: { createdAt: "desc" },
  });

  res.json({
    entries: entries.map((e) => ({
      id: e.id,
      rollNumber: e.rollNumber,
      department: e.department.name,
      year: e.year,
      semester: e.semester,
      section: e.section,
      used: e.used,
      createdAt: e.createdAt.toISOString().slice(0, 10),
    })),
  });
});

const bulkRollNumberSchema = z.object({
  // One entry per line: rollNumber,departmentCode,year,semester,section
  lines: z.string().min(1),
});

adminRouter.post("/roll-numbers/bulk", async (req, res) => {
  const parsed = bulkRollNumberSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "`lines` is required" });

  const departments = await prisma.department.findMany();
  const deptByCode = new Map(departments.map((d) => [d.code.toUpperCase(), d]));

  const results: { line: string; status: "added" | "skipped"; reason?: string }[] = [];

  for (const rawLine of parsed.data.lines.split("\n")) {
    const line = rawLine.trim();
    if (!line) continue;

    const parts = line.split(",").map((p) => p.trim());
    if (parts.length !== 5) {
      results.push({ line, status: "skipped", reason: "Expected rollNumber,deptCode,year,semester,section" });
      continue;
    }
    const [rollNumber, deptCode, yearStr, semesterStr, section] = parts;
    const department = deptByCode.get(deptCode.toUpperCase());
    if (!department) {
      results.push({ line, status: "skipped", reason: `Unknown department code "${deptCode}"` });
      continue;
    }
    const year = Number(yearStr);
    const semester = Number(semesterStr);
    if (!Number.isInteger(year) || !Number.isInteger(semester)) {
      results.push({ line, status: "skipped", reason: "Year/semester must be numbers" });
      continue;
    }

    const existing = await prisma.allowedRollNumber.findUnique({ where: { rollNumber } });
    if (existing) {
      results.push({ line, status: "skipped", reason: "Roll number already on the roster" });
      continue;
    }

    await prisma.allowedRollNumber.create({
      data: { rollNumber, departmentId: department.id, year, semester, section, addedById: req.user!.sub },
    });
    results.push({ line, status: "added" });
  }

  res.status(201).json({ results, added: results.filter((r) => r.status === "added").length });
});

adminRouter.delete("/roll-numbers/:id", async (req, res) => {
  const entry = await prisma.allowedRollNumber.findUnique({ where: { id: req.params.id } });
  if (!entry) return res.status(404).json({ error: "Entry not found" });
  if (entry.used) return res.status(409).json({ error: "This roll number has already been used to register — can't remove it" });

  await prisma.allowedRollNumber.delete({ where: { id: entry.id } });
  res.json({ ok: true });
});

/** System-wide counts for the admin landing page. Library-specific breakdowns (peak hours, most
 * borrowed books, etc.) already live at GET /library/analytics — this is the broader rollup. */
adminRouter.get("/reports", async (_req, res) => {
  const [
    studentCount,
    facultyCount,
    librarianCount,
    departmentCount,
    documentCount,
    noticeCount,
    bookCount,
    bookCopyCount,
    activeIssueCount,
    overdueIssueCount,
    totalLibraryVisits,
    pendingReservationCount,
  ] = await Promise.all([
    prisma.user.count({ where: { role: "STUDENT" } }),
    prisma.user.count({ where: { role: "FACULTY" } }),
    prisma.user.count({ where: { role: "LIBRARIAN" } }),
    prisma.department.count(),
    prisma.document.count(),
    prisma.notice.count(),
    prisma.book.count(),
    prisma.bookCopy.count(),
    prisma.bookIssue.count({ where: { status: { not: "RETURNED" } } }),
    prisma.bookIssue.count({ where: { status: { not: "RETURNED" }, dueDate: { lt: new Date() } } }),
    prisma.libraryVisit.count(),
    prisma.bookReservation.count({ where: { status: "PENDING" } }),
  ]);

  res.json({
    studentCount,
    facultyCount,
    librarianCount,
    departmentCount,
    documentCount,
    noticeCount,
    bookCount,
    bookCopyCount,
    activeIssueCount,
    overdueIssueCount,
    totalLibraryVisits,
    pendingReservationCount,
  });
});
