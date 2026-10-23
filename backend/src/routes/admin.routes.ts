import { Router } from "express";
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
      createdAt: u.createdAt.toISOString().slice(0, 10),
      department: u.studentProfile?.department.name ?? u.facultyProfile?.department.name ?? null,
      rollNumber: u.studentProfile?.rollNumber ?? null,
    })),
  });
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
