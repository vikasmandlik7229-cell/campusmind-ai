import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { prisma } from "../db/prisma";
import { notifyTimetableChange } from "../services/notifications";

export const timetableRouter = Router();

timetableRouter.use(requireAuth);

const cohortQuerySchema = z.object({
  departmentId: z.string().optional(),
  year: z.coerce.number().int().optional(),
  semester: z.coerce.number().int().optional(),
  section: z.string().optional(),
});

timetableRouter.get("/", async (req, res) => {
  const parsed = cohortQuerySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: "Invalid query parameters" });

  const entries = await prisma.timetableEntry.findMany({
    where: parsed.data,
    include: { department: true },
    orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
  });
  res.json({ entries });
});

/** Recent changes for a cohort — used by the assistant's student-context lookup and by the admin
 * timetable UI to show a change history. */
timetableRouter.get("/changes", async (req, res) => {
  const parsed = cohortQuerySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: "Invalid query parameters" });

  const sinceDays = Number(req.query.sinceDays ?? 14);
  const since = new Date();
  since.setDate(since.getDate() - sinceDays);

  const changes = await prisma.timetableChangeLog.findMany({
    where: { ...parsed.data, changedAt: { gte: since } },
    orderBy: { changedAt: "desc" },
    take: 20,
  });
  res.json({ changes });
});

const entrySchema = z.object({
  departmentId: z.string().min(1),
  year: z.number().int().min(1),
  semester: z.number().int().min(1),
  section: z.string().min(1),
  dayOfWeek: z.number().int().min(0).max(6),
  startTime: z.string().min(1),
  endTime: z.string().min(1),
  subject: z.string().min(1),
  facultyId: z.string().min(1),
  room: z.string().min(1),
});

timetableRouter.post("/", requireRole("ADMIN", "FACULTY"), async (req, res) => {
  const parsed = entrySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  // facultyName is derived server-side from the selected account rather than typed — a free-text
  // name couldn't be matched back to a faculty login, so "my classes today" had nothing to query.
  const faculty = await prisma.facultyProfile.findUnique({
    where: { id: parsed.data.facultyId },
    include: { user: true },
  });
  if (!faculty) return res.status(400).json({ error: "Selected faculty member not found" });

  const entry = await prisma.timetableEntry.create({
    data: { ...parsed.data, facultyName: faculty.user.name },
  });

  const summary = `New class added: ${entry.subject} on ${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][entry.dayOfWeek]} ${entry.startTime}-${entry.endTime} in ${entry.room}`;
  await prisma.timetableChangeLog.create({
    data: {
      entryId: entry.id,
      departmentId: entry.departmentId,
      year: entry.year,
      semester: entry.semester,
      section: entry.section,
      dayOfWeek: entry.dayOfWeek,
      changeType: "CREATED",
      summary,
    },
  });
  await notifyTimetableChange({
    departmentId: entry.departmentId,
    year: entry.year,
    semester: entry.semester,
    section: entry.section,
    summary,
  });

  res.status(201).json({ entry });
});

const updateSchema = z.object({
  startTime: z.string().min(1).optional(),
  endTime: z.string().min(1).optional(),
  subject: z.string().min(1).optional(),
  facultyId: z.string().min(1).optional(),
  room: z.string().min(1).optional(),
});

timetableRouter.patch("/:id", requireRole("ADMIN", "FACULTY"), async (req, res) => {
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const before = await prisma.timetableEntry.findUnique({ where: { id: req.params.id } });
  if (!before) return res.status(404).json({ error: "Timetable entry not found" });

  let facultyName: string | undefined;
  if (parsed.data.facultyId) {
    const faculty = await prisma.facultyProfile.findUnique({
      where: { id: parsed.data.facultyId },
      include: { user: true },
    });
    if (!faculty) return res.status(400).json({ error: "Selected faculty member not found" });
    facultyName = faculty.user.name;
  }

  const after = await prisma.timetableEntry.update({
    where: { id: before.id },
    data: { ...parsed.data, ...(facultyName ? { facultyName } : {}) },
  });

  const diffs: string[] = [];
  if (parsed.data.room && parsed.data.room !== before.room) diffs.push(`room changed from ${before.room} to ${after.room}`);
  if (parsed.data.startTime || parsed.data.endTime) {
    const beforeTime = `${before.startTime}-${before.endTime}`;
    const afterTime = `${after.startTime}-${after.endTime}`;
    if (beforeTime !== afterTime) diffs.push(`time changed from ${beforeTime} to ${afterTime}`);
  }
  if (parsed.data.subject && parsed.data.subject !== before.subject) {
    diffs.push(`subject changed from ${before.subject} to ${after.subject}`);
  }
  if (facultyName && facultyName !== before.facultyName) {
    diffs.push(`faculty changed from ${before.facultyName} to ${after.facultyName}`);
  }

  if (diffs.length > 0) {
    const summary = `${after.subject}: ${diffs.join(", ")}`;
    await prisma.timetableChangeLog.create({
      data: {
        entryId: after.id,
        departmentId: after.departmentId,
        year: after.year,
        semester: after.semester,
        section: after.section,
        dayOfWeek: after.dayOfWeek,
        changeType: "UPDATED",
        summary,
      },
    });
    await notifyTimetableChange({
      departmentId: after.departmentId,
      year: after.year,
      semester: after.semester,
      section: after.section,
      summary,
    });
  }

  res.json({ entry: after });
});

timetableRouter.delete("/:id", requireRole("ADMIN", "FACULTY"), async (req, res) => {
  const entry = await prisma.timetableEntry.findUnique({ where: { id: req.params.id } });
  if (!entry) return res.status(404).json({ error: "Timetable entry not found" });

  await prisma.timetableEntry.delete({ where: { id: entry.id } });

  const summary = `Class removed: ${entry.subject} on ${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][entry.dayOfWeek]} ${entry.startTime}-${entry.endTime}`;
  await prisma.timetableChangeLog.create({
    data: {
      departmentId: entry.departmentId,
      year: entry.year,
      semester: entry.semester,
      section: entry.section,
      dayOfWeek: entry.dayOfWeek,
      changeType: "DELETED",
      summary,
    },
  });
  await notifyTimetableChange({
    departmentId: entry.departmentId,
    year: entry.year,
    semester: entry.semester,
    section: entry.section,
    summary,
  });

  res.json({ ok: true });
});
