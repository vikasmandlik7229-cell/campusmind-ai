import { Router } from "express";
import multer from "multer";
import path from "node:path";
import { z } from "zod";
import type { Role } from "@prisma/client";
import { requireAuth } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { prisma } from "../db/prisma";
import { ingestDocument } from "../services/rag/ingestDocument";
import { detectSourceType } from "../services/rag/extractText";
import { embedQuery } from "../services/embeddings/voyage";
import { similaritySearch } from "../services/rag/vectorStore";

const VALID_ROLES: Role[] = ["STUDENT", "FACULTY", "LIBRARIAN", "ADMIN"];

export const documentsRouter = Router();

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

documentsRouter.use(requireAuth);

/** Documents visible to the requesting user, scoped by their role and department — used by the
 * student/faculty "Documents" page, not the admin management view. */
documentsRouter.get("/", async (req, res) => {
  let departmentId: string | null = null;
  if (req.user!.role === "STUDENT") {
    const profile = await prisma.studentProfile.findUnique({ where: { userId: req.user!.sub } });
    departmentId = profile?.departmentId ?? null;
  } else if (req.user!.role === "FACULTY") {
    const profile = await prisma.facultyProfile.findUnique({ where: { userId: req.user!.sub } });
    departmentId = profile?.departmentId ?? null;
  }

  const documents = await prisma.document.findMany({
    where: {
      AND: [
        { OR: [{ accessRole: null }, { accessRole: req.user!.role }] },
        { OR: [{ departmentId: null }, { departmentId }] },
      ],
    },
    select: { id: true, title: true, category: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  });
  res.json({ documents });
});

/** Streams a document's source file, enforcing the same role/department visibility as the listing. */
documentsRouter.get("/:id/file", async (req, res) => {
  const document = await prisma.document.findUnique({ where: { id: req.params.id } });
  if (!document) return res.status(404).json({ error: "Document not found" });

  let departmentId: string | null = null;
  if (req.user!.role === "STUDENT") {
    const profile = await prisma.studentProfile.findUnique({ where: { userId: req.user!.sub } });
    departmentId = profile?.departmentId ?? null;
  } else if (req.user!.role === "FACULTY") {
    const profile = await prisma.facultyProfile.findUnique({ where: { userId: req.user!.sub } });
    departmentId = profile?.departmentId ?? null;
  }

  const visible =
    (document.accessRole === null || document.accessRole === req.user!.role) &&
    (document.departmentId === null || document.departmentId === departmentId);
  if (!visible && req.user!.role !== "ADMIN") {
    return res.status(403).json({ error: "You don't have access to this document" });
  }

  res.sendFile(path.resolve(document.filePath));
});

const searchSchema = z.object({
  query: z.string().min(1).max(2000),
  departmentScope: z.string().nullable().optional(),
  limit: z.number().int().min(1).max(20).optional(),
});

/**
 * Pure retrieval test endpoint: embeds `query`, runs the pgvector cosine-similarity search, and
 * returns the top-k chunks with their source document title. Does NOT call any chat/completion
 * model — this is for confirming the ingestion → retrieval pipeline works end to end before it's
 * wired into the AI assistant's LangGraph pipeline (see POST /chat/ask for that).
 *
 * `departmentScope` filters to that department's (+ department-agnostic) documents. Results are
 * also restricted to documents visible to the caller's role, same as everywhere else documents
 * are read — a test endpoint is not a reason to bypass that.
 */
documentsRouter.post("/search", async (req, res) => {
  const parsed = searchSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  try {
    const queryEmbedding = await embedQuery(parsed.data.query);
    const results = await similaritySearch(queryEmbedding, {
      role: req.user!.role,
      departmentId: parsed.data.departmentScope ?? null,
      limit: parsed.data.limit ?? 5,
    });
    res.json({ results });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    res.status(502).json({ error: `Retrieval failed: ${message}` });
  }
});

documentsRouter.get("/admin/all", requireRole("ADMIN"), async (_req, res) => {
  const documents = await prisma.document.findMany({
    select: { id: true, title: true, category: true, departmentId: true, accessRole: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  });
  res.json({ documents });
});

/** Uploads a PDF or plain-text/markdown document and ingests it into the RAG knowledge base
 * (extract → chunk → embed → store). This is adding to the knowledge base, not training a model.
 * Admin or faculty only — not every authenticated role should be able to add to the shared
 * knowledge base. */
documentsRouter.post("/", requireRole("ADMIN", "FACULTY"), upload.single("file"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "A `file` upload is required (.pdf, .txt or .md)" });
  }

  const { title, category, departmentId, accessRole } = req.body as Record<string, string | undefined>;
  if (!title || !category) {
    return res.status(400).json({ error: "`title` and `category` fields are required" });
  }

  const role = VALID_ROLES.find((r) => r === accessRole) ?? null;
  const sourceType = detectSourceType(req.file.originalname, req.file.mimetype);

  try {
    const result = await ingestDocument({
      title,
      category,
      filePath: req.file.path,
      sourceType,
      uploadedById: req.user!.sub,
      departmentId: departmentId || null,
      accessRole: role,
    });
    res.status(201).json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    res.status(502).json({ error: `Ingestion failed: ${message}` });
  }
});
