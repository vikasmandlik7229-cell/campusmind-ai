import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { prisma } from "../db/prisma";

export const departmentsRouter = Router();

departmentsRouter.use(requireAuth);

/** Open to any authenticated role — used by registration forms, notice/timetable scoping, etc. */
departmentsRouter.get("/", async (_req, res) => {
  const departments = await prisma.department.findMany({ orderBy: { name: "asc" } });
  res.json({ departments });
});

const createSchema = z.object({ name: z.string().min(1), code: z.string().min(1).max(10) });

departmentsRouter.post("/", requireRole("ADMIN"), async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const existing = await prisma.department.findFirst({
    where: { OR: [{ name: parsed.data.name }, { code: parsed.data.code }] },
  });
  if (existing) return res.status(409).json({ error: "A department with that name or code already exists" });

  const department = await prisma.department.create({ data: parsed.data });
  res.status(201).json({ department });
});

const updateSchema = z.object({ name: z.string().min(1).optional(), code: z.string().min(1).max(10).optional() });

departmentsRouter.patch("/:id", requireRole("ADMIN"), async (req, res) => {
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const department = await prisma.department.update({ where: { id: req.params.id }, data: parsed.data }).catch(() => null);
  if (!department) return res.status(404).json({ error: "Department not found" });
  res.json({ department });
});

departmentsRouter.delete("/:id", requireRole("ADMIN"), async (req, res) => {
  const [studentInUse, facultyInUse] = await Promise.all([
    prisma.studentProfile.findFirst({ where: { departmentId: req.params.id } }),
    prisma.facultyProfile.findFirst({ where: { departmentId: req.params.id } }),
  ]);
  if (studentInUse) return res.status(409).json({ error: "Can't delete a department with students assigned to it" });
  if (facultyInUse) return res.status(409).json({ error: "Can't delete a department with faculty assigned to it" });

  try {
    await prisma.department.delete({ where: { id: req.params.id } });
  } catch {
    // Catches both "not found" and any other FK constraint we didn't anticipate above — either
    // way, the delete genuinely did not happen, so don't claim success.
    return res.status(404).json({ error: "Department not found or could not be deleted" });
  }

  res.json({ ok: true });
});
