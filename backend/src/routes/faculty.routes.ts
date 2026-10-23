import { Router } from "express";
import { requireAuth } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { prisma } from "../db/prisma";

export const facultyRouter = Router();

facultyRouter.use(requireAuth, requireRole("FACULTY"));

/** Students in the faculty member's own department, each with their current attendance %. */
facultyRouter.get("/students", async (req, res) => {
  const facultyProfile = await prisma.facultyProfile.findUnique({ where: { userId: req.user!.sub } });
  if (!facultyProfile) return res.status(404).json({ error: "Faculty profile not found" });

  const profiles = await prisma.studentProfile.findMany({
    where: { departmentId: facultyProfile.departmentId },
    include: { user: true, attendanceRecords: true },
    orderBy: { rollNumber: "asc" },
  });

  res.json({
    students: profiles.map((p) => {
      const present = p.attendanceRecords.filter((r) => r.status === "PRESENT").length;
      const percent = p.attendanceRecords.length > 0 ? Math.round((present / p.attendanceRecords.length) * 100) : null;
      return {
        name: p.user.name,
        rollNumber: p.rollNumber,
        year: p.year,
        semester: p.semester,
        section: p.section,
        attendancePercent: percent,
      };
    }),
  });
});
