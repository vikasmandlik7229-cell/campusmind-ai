import { Router } from "express";
import multer from "multer";
import path from "node:path";
import { z } from "zod";
import { requireAuth } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { prisma } from "../db/prisma";
import { notifyNewAssignment } from "../services/notifications";

export const assignmentsRouter = Router();

const upload = multer({ dest: path.join(__dirname, "../../uploads") });

assignmentsRouter.use(requireAuth, requireRole("ADMIN", "FACULTY"));

/** Management listing for faculty/admin — scoped to the faculty member's own department;
 * admin sees everything (optionally filtered). This is separate from GET /student/assignments,
 * which is the read-only student-facing view. */
assignmentsRouter.get("/", async (req, res) => {
  let departmentId: string | undefined;
  if (req.user!.role === "FACULTY") {
    const profile = await prisma.facultyProfile.findUnique({ where: { userId: req.user!.sub } });
    departmentId = profile?.departmentId;
  } else if (typeof req.query.departmentId === "string") {
    departmentId = req.query.departmentId;
  }

  const assignments = await prisma.assignment.findMany({
    where: departmentId ? { departmentId } : undefined,
    include: { department: true, faculty: { select: { name: true } } },
    orderBy: { dueDate: "desc" },
  });

  res.json({
    assignments: assignments.map((a) => ({
      id: a.id,
      title: a.title,
      description: a.description,
      department: a.department.name,
      year: a.year,
      semester: a.semester,
      dueDate: a.dueDate.toISOString().slice(0, 10),
      faculty: a.faculty.name,
      fileUrl: a.fileUrl,
    })),
  });
});

const createSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1),
  departmentId: z.string().min(1),
  year: z.coerce.number().int().min(1),
  semester: z.coerce.number().int().min(1),
  dueDate: z.string().min(1),
});

assignmentsRouter.post("/", upload.single("file"), async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const assignment = await prisma.assignment.create({
    data: {
      title: parsed.data.title,
      description: parsed.data.description,
      departmentId: parsed.data.departmentId,
      year: parsed.data.year,
      semester: parsed.data.semester,
      dueDate: new Date(parsed.data.dueDate),
      facultyId: req.user!.sub,
      fileUrl: req.file ? req.file.path : null,
    },
  });

  await notifyNewAssignment(assignment);

  res.status(201).json({ assignment });
});

assignmentsRouter.delete("/:id", async (req, res) => {
  const assignment = await prisma.assignment.findUnique({ where: { id: req.params.id } });
  if (!assignment) return res.status(404).json({ error: "Assignment not found" });

  if (req.user!.role === "FACULTY" && assignment.facultyId !== req.user!.sub) {
    return res.status(403).json({ error: "You can only delete your own assignments" });
  }

  await prisma.assignment.delete({ where: { id: assignment.id } });
  res.json({ ok: true });
});
