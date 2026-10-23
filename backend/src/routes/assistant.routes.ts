import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth";
import { prisma } from "../db/prisma";
import { runAssistantGraph } from "../services/langgraph/assistantGraph";

export const assistantRouter = Router();

const askSchema = z.object({ question: z.string().min(1).max(2000) });

assistantRouter.post("/ask", requireAuth, async (req, res) => {
  const parsed = askSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "A non-empty `question` string is required" });
  }

  const { sub: userId, role } = req.user!;

  let departmentId: string | null = null;
  if (role === "STUDENT") {
    const profile = await prisma.studentProfile.findUnique({ where: { userId } });
    departmentId = profile?.departmentId ?? null;
  } else if (role === "FACULTY") {
    const profile = await prisma.facultyProfile.findUnique({ where: { userId } });
    departmentId = profile?.departmentId ?? null;
  }

  try {
    const result = await runAssistantGraph({ userId, role, departmentId, question: parsed.data.question });
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    res.status(502).json({ error: `AI assistant failed: ${message}` });
  }
});
