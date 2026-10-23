import { Router } from "express";
import PDFDocument from "pdfkit";
import { z } from "zod";
import { requireAuth } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { prisma } from "../db/prisma";
import { ATTENDANCE_THRESHOLD_PERCENT } from "../services/notifications";
import { FINE_BLOCK_THRESHOLD_RUPEES, getUnpaidFineTotal } from "../services/fines";

export const examsRouter = Router();

examsRouter.use(requireAuth);

/** Exams visible to the caller: a student's own cohort, or (for faculty/admin) everything in
 * their department / optionally filtered. */
examsRouter.get("/", async (req, res) => {
  let where: { departmentId?: string; year?: number; semester?: number } = {};

  if (req.user!.role === "STUDENT") {
    const profile = await prisma.studentProfile.findUnique({ where: { userId: req.user!.sub } });
    if (!profile) return res.status(404).json({ error: "Student profile not found" });
    where = { departmentId: profile.departmentId, year: profile.year, semester: profile.semester };
  } else if (req.user!.role === "FACULTY") {
    const profile = await prisma.facultyProfile.findUnique({ where: { userId: req.user!.sub } });
    if (profile) where = { departmentId: profile.departmentId };
  } else if (typeof req.query.departmentId === "string") {
    where = { departmentId: req.query.departmentId };
  }

  const exams = await prisma.exam.findMany({
    where,
    include: { department: true },
    orderBy: { examDate: "asc" },
  });

  res.json({
    exams: exams.map((e) => ({
      id: e.id,
      title: e.title,
      subject: e.subject,
      department: e.department.name,
      year: e.year,
      semester: e.semester,
      examDate: e.examDate.toISOString().slice(0, 10),
      startTime: e.startTime,
      room: e.room,
    })),
  });
});

const createSchema = z.object({
  title: z.string().min(1),
  subject: z.string().min(1),
  departmentId: z.string().min(1),
  year: z.number().int().min(1),
  semester: z.number().int().min(1),
  examDate: z.string().min(1),
  startTime: z.string().min(1),
  room: z.string().min(1),
});

examsRouter.post("/", requireRole("ADMIN", "FACULTY"), async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const exam = await prisma.exam.create({
    data: { ...parsed.data, examDate: new Date(parsed.data.examDate) },
  });
  res.status(201).json({ exam });
});

examsRouter.delete("/:id", requireRole("ADMIN", "FACULTY"), async (req, res) => {
  try {
    await prisma.exam.delete({ where: { id: req.params.id } });
  } catch {
    return res.status(404).json({ error: "Exam not found" });
  }
  res.json({ ok: true });
});

/** Hall ticket is a simple generated PDF, gated on the same eligibility rules the AI assistant
 * already quotes from policy (attendance >= 75%, fines <= ₹100) — this is the actual enforcement
 * of that policy, not just a document describing it. */
examsRouter.get("/:id/hall-ticket", requireRole("STUDENT"), async (req, res) => {
  const profile = await prisma.studentProfile.findUnique({ where: { userId: req.user!.sub }, include: { user: true } });
  if (!profile) return res.status(404).json({ error: "Student profile not found" });

  const exam = await prisma.exam.findUnique({ where: { id: req.params.id }, include: { department: true } });
  if (!exam) return res.status(404).json({ error: "Exam not found" });
  if (exam.departmentId !== profile.departmentId || exam.year !== profile.year || exam.semester !== profile.semester) {
    return res.status(403).json({ error: "This exam is not for your cohort" });
  }

  const [records, unpaidFines] = await Promise.all([
    prisma.attendanceRecord.findMany({ where: { studentId: profile.id } }),
    getUnpaidFineTotal(profile.id),
  ]);
  const present = records.filter((r) => r.status === "PRESENT").length;
  const attendancePercent = records.length > 0 ? Math.round((present / records.length) * 100) : 0;

  if (attendancePercent < ATTENDANCE_THRESHOLD_PERCENT) {
    return res.status(403).json({
      error: `Hall ticket unavailable — attendance is ${attendancePercent}%, below the ${ATTENDANCE_THRESHOLD_PERCENT}% minimum required`,
    });
  }
  if (unpaidFines > FINE_BLOCK_THRESHOLD_RUPEES) {
    return res.status(403).json({
      error: `Hall ticket unavailable — ₹${unpaidFines} in unpaid library fines exceeds the ₹${FINE_BLOCK_THRESHOLD_RUPEES} limit`,
    });
  }

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename="hall-ticket-${exam.subject.replace(/\s+/g, "-")}.pdf"`);

  const doc = new PDFDocument({ size: "A4", margin: 50 });
  doc.pipe(res);

  doc.fontSize(20).text("CampusMind AI — Examination Hall Ticket", { align: "center" });
  doc.moveDown(1.5);
  doc.fontSize(12);
  doc.text(`Exam: ${exam.title}`);
  doc.text(`Subject: ${exam.subject}`);
  doc.text(`Date: ${exam.examDate.toISOString().slice(0, 10)}  Time: ${exam.startTime}`);
  doc.text(`Room: ${exam.room}`);
  doc.moveDown(1);
  doc.text(`Student: ${profile.user.name}`);
  doc.text(`Roll Number: ${profile.rollNumber}`);
  doc.text(`Department: ${exam.department.name}`);
  doc.text(`Year / Semester: ${exam.year} / ${exam.semester}`);
  doc.moveDown(1);
  doc.fontSize(10).fillColor("#555").text(`Attendance on record: ${attendancePercent}% — eligibility confirmed at time of issue.`);
  doc.end();
});

/** Roster for entering grades — mirrors the attendance roster pattern. */
examsRouter.get("/:id/grades", requireRole("FACULTY", "ADMIN"), async (req, res) => {
  const exam = await prisma.exam.findUnique({ where: { id: req.params.id } });
  if (!exam) return res.status(404).json({ error: "Exam not found" });

  const [students, existing] = await Promise.all([
    prisma.studentProfile.findMany({
      where: { departmentId: exam.departmentId, year: exam.year, semester: exam.semester },
      include: { user: true },
      orderBy: { rollNumber: "asc" },
    }),
    prisma.grade.findMany({ where: { examId: exam.id } }),
  ]);

  const gradeByStudent = new Map(existing.map((g) => [g.studentId, g]));

  res.json({
    exam: { id: exam.id, title: exam.title, subject: exam.subject },
    students: students.map((s) => {
      const g = gradeByStudent.get(s.id);
      return {
        studentId: s.id,
        name: s.user.name,
        rollNumber: s.rollNumber,
        marksObtained: g?.marksObtained ?? null,
        maxMarks: g?.maxMarks ?? 100,
      };
    }),
  });
});

const gradesSchema = z.object({
  records: z
    .array(z.object({ studentId: z.string().min(1), marksObtained: z.number().min(0), maxMarks: z.number().min(1) }))
    .min(1),
});

examsRouter.post("/:id/grades", requireRole("FACULTY", "ADMIN"), async (req, res) => {
  const parsed = gradesSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const exam = await prisma.exam.findUnique({ where: { id: req.params.id } });
  if (!exam) return res.status(404).json({ error: "Exam not found" });

  await Promise.all(
    parsed.data.records.map((r) =>
      prisma.grade.upsert({
        where: { studentId_examId: { studentId: r.studentId, examId: exam.id } },
        update: { marksObtained: r.marksObtained, maxMarks: r.maxMarks },
        create: { studentId: r.studentId, examId: exam.id, marksObtained: r.marksObtained, maxMarks: r.maxMarks },
      }),
    ),
  );

  res.json({ ok: true, saved: parsed.data.records.length });
});
