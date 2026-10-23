import { Router } from "express";
import multer from "multer";
import path from "node:path";
import fs from "node:fs/promises";
import { z } from "zod";
import { requireAuth } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { prisma } from "../db/prisma";
import { ingestDocument } from "../services/rag/ingestDocument";
import { detectSourceType } from "../services/rag/extractText";
import { notifyNewNotice } from "../services/notifications";

export const noticesRouter = Router();

const upload = multer({
  dest: path.join(__dirname, "../../uploads"),
  fileFilter: (_req, file, cb) => {
    const isPdf = file.mimetype === "application/pdf" || file.originalname.toLowerCase().endsWith(".pdf");
    const isText =
      file.mimetype.startsWith("text/") ||
      [".txt", ".md"].some((ext) => file.originalname.toLowerCase().endsWith(ext));
    cb(null, isPdf || isText);
  },
});

noticesRouter.use(requireAuth);

noticesRouter.get("/", async (req, res) => {
  let departmentId: string | null = null;
  if (req.user!.role === "STUDENT") {
    const profile = await prisma.studentProfile.findUnique({ where: { userId: req.user!.sub } });
    departmentId = profile?.departmentId ?? null;
  }

  const notices = await prisma.notice.findMany({
    where: departmentId ? { OR: [{ departmentId }, { departmentId: null }] } : undefined,
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  res.json({ notices });
});

const createSchema = z.object({
  title: z.string().min(1),
  body: z.string().min(1),
  category: z.enum(["EXAM", "ACADEMIC", "EVENTS", "PLACEMENT", "SCHOLARSHIP", "DEPARTMENT", "LIBRARY", "GENERAL"]),
  departmentId: z.string().min(1).optional(),
});

/** Creates a notice (optionally with a PDF/text attachment) and, best-effort, chunks + embeds its
 * content into the RAG knowledge base so the AI assistant can find it via semantic search — not
 * just the last-5-recent-notices list already in student context. Also notifies every student in
 * the notice's department (or everyone, if it's college-wide). */
noticesRouter.post("/", requireRole("FACULTY", "ADMIN"), upload.single("file"), async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const departmentId = parsed.data.departmentId || null;

  const notice = await prisma.notice.create({
    data: {
      title: parsed.data.title,
      body: parsed.data.body,
      category: parsed.data.category,
      departmentId,
      authorId: req.user!.sub,
      fileUrl: req.file ? req.file.path : null,
    },
  });

  try {
    const noticeText = `${notice.title}\n\n${notice.body}`;
    if (req.file) {
      const sourceType = detectSourceType(req.file.originalname, req.file.mimetype);
      await ingestDocument({
        title: notice.title,
        category: notice.category,
        filePath: req.file.path,
        sourceType,
        uploadedById: req.user!.sub,
        departmentId,
        accessRole: null,
        extraPages: [{ pageNumber: null, text: noticeText }],
      });
    } else {
      const textFilePath = path.join(__dirname, "../../uploads", `notice-${notice.id}.txt`);
      await fs.writeFile(textFilePath, noticeText, "utf-8");
      await ingestDocument({
        title: notice.title,
        category: notice.category,
        filePath: textFilePath,
        sourceType: "text",
        uploadedById: req.user!.sub,
        departmentId,
        accessRole: null,
      });
    }
  } catch (err) {
    // A notice is still useful even if RAG ingestion fails (e.g. Voyage rate limit) — don't fail
    // the whole request over it.
    console.warn(`Notice ${notice.id} created but RAG ingestion failed:`, err instanceof Error ? err.message : err);
  }

  await notifyNewNotice({ title: notice.title, category: notice.category, departmentId });

  res.status(201).json({ notice });
});

noticesRouter.delete("/:id", requireRole("ADMIN"), async (req, res) => {
  try {
    await prisma.notice.delete({ where: { id: req.params.id } });
  } catch {
    return res.status(404).json({ error: "Notice not found" });
  }
  res.json({ ok: true });
});
