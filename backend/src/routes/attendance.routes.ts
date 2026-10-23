import { Router } from "express";
import { z } from "zod";
import type { Role } from "@prisma/client";
import { requireAuth } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { prisma } from "../db/prisma";

export const attendanceRouter = Router();

attendanceRouter.use(requireAuth);

/** Treat the client-supplied "YYYY-MM-DD" as a fixed UTC midnight, so "today" means the user's
 * local calendar day regardless of which timezone the server happens to run in. */
function normalizeDate(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00.000Z`);
}

const dateQuerySchema = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });

/** A faculty member's scheduled classes for the given day, with how much of the roll call for
 * that day has already been marked — so the UI can show "Mark attendance" vs "12/30 marked". */
attendanceRouter.get("/today-classes", requireRole("FACULTY"), async (req, res) => {
  const parsed = dateQuerySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: "Invalid or missing date" });

  const profile = await prisma.facultyProfile.findUnique({ where: { userId: req.user!.sub } });
  if (!profile) return res.status(404).json({ error: "Faculty profile not found" });

  const date = normalizeDate(parsed.data.date);
  const dayOfWeek = date.getUTCDay();

  const entries = await prisma.timetableEntry.findMany({
    where: { facultyId: profile.id, dayOfWeek },
    include: { department: true },
    orderBy: { startTime: "asc" },
  });

  const classes = await Promise.all(
    entries.map(async (entry) => {
      const [totalStudents, markedCount] = await Promise.all([
        prisma.studentProfile.count({
          where: { departmentId: entry.departmentId, year: entry.year, semester: entry.semester, section: entry.section },
        }),
        prisma.attendanceRecord.count({ where: { timetableEntryId: entry.id, date } }),
      ]);
      return {
        id: entry.id,
        subject: entry.subject,
        startTime: entry.startTime,
        endTime: entry.endTime,
        room: entry.room,
        department: entry.department.name,
        year: entry.year,
        semester: entry.semester,
        section: entry.section,
        totalStudents,
        markedCount,
      };
    }),
  );

  res.json({ classes });
});

async function assertCanManageClass(entryId: string, userSub: string, role: Role) {
  const entry = await prisma.timetableEntry.findUnique({ where: { id: entryId } });
  if (!entry) return { error: 404 as const, entry: null };

  if (role === "FACULTY") {
    const profile = await prisma.facultyProfile.findUnique({ where: { userId: userSub } });
    if (!profile || entry.facultyId !== profile.id) return { error: 403 as const, entry: null };
  }

  return { error: null, entry };
}

/** The roster for a class session on a given day, pre-filled with PRESENT unless already marked
 * otherwise — faculty only need to tap the exceptions. */
attendanceRouter.get("/classes/:entryId/roster", requireRole("FACULTY", "ADMIN"), async (req, res) => {
  const parsed = dateQuerySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: "Invalid or missing date" });

  const { error, entry } = await assertCanManageClass(req.params.entryId, req.user!.sub, req.user!.role);
  if (error === 404) return res.status(404).json({ error: "Class not found" });
  if (error === 403) return res.status(403).json({ error: "This class is not assigned to you" });

  const date = normalizeDate(parsed.data.date);

  const [students, existing] = await Promise.all([
    prisma.studentProfile.findMany({
      where: { departmentId: entry!.departmentId, year: entry!.year, semester: entry!.semester, section: entry!.section },
      include: { user: true },
      orderBy: { rollNumber: "asc" },
    }),
    prisma.attendanceRecord.findMany({ where: { timetableEntryId: entry!.id, date } }),
  ]);

  const statusByStudent = new Map(existing.map((r) => [r.studentId, r.status]));

  res.json({
    entry: { id: entry!.id, subject: entry!.subject, startTime: entry!.startTime, endTime: entry!.endTime },
    students: students.map((s) => ({
      studentId: s.id,
      name: s.user.name,
      rollNumber: s.rollNumber,
      status: statusByStudent.get(s.id) ?? "PRESENT",
    })),
  });
});

const markSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  records: z.array(z.object({ studentId: z.string().min(1), status: z.enum(["PRESENT", "ABSENT"]) })).min(1),
});

attendanceRouter.post("/classes/:entryId/mark", requireRole("FACULTY", "ADMIN"), async (req, res) => {
  const parsed = markSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const { error, entry } = await assertCanManageClass(req.params.entryId, req.user!.sub, req.user!.role);
  if (error === 404) return res.status(404).json({ error: "Class not found" });
  if (error === 403) return res.status(403).json({ error: "This class is not assigned to you" });

  const date = normalizeDate(parsed.data.date);

  await Promise.all(
    parsed.data.records.map((r) =>
      prisma.attendanceRecord.upsert({
        where: { studentId_timetableEntryId_date: { studentId: r.studentId, timetableEntryId: entry!.id, date } },
        update: { status: r.status, subject: entry!.subject },
        create: { studentId: r.studentId, timetableEntryId: entry!.id, date, subject: entry!.subject, status: r.status },
      }),
    ),
  );

  res.json({ ok: true, marked: parsed.data.records.length });
});
