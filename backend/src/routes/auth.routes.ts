import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../db/prisma";
import { signToken } from "../utils/jwt";
import { requireAuth } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { AUTH_COOKIE_NAME } from "../config/constants";
import { env } from "../config/env";

export const authRouter = Router();

// In production the frontend (Vercel) and backend (Railway) live on different domains, so the
// cookie must be SameSite=None (requires Secure) to be sent on cross-site fetch requests at all.
const cookieOptions = {
  httpOnly: true,
  sameSite: env.nodeEnv === "production" ? ("none" as const) : ("lax" as const),
  secure: env.nodeEnv === "production",
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days, matches the default JWT_EXPIRES_IN
  path: "/",
};

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

authRouter.post("/login", async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid email or password format" });
  }

  const { email, password } = parsed.data;
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ error: "Invalid credentials" });
  }

  const token = signToken({ sub: user.id, role: user.role, email: user.email });
  // The JWT itself lives only in an httpOnly cookie — never in the response body — so it's
  // inaccessible to JS and can't end up in localStorage even by accident.
  res.cookie(AUTH_COOKIE_NAME, token, cookieOptions);
  res.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } });
});

authRouter.post("/logout", (_req, res) => {
  res.clearCookie(AUTH_COOKIE_NAME, { ...cookieOptions, maxAge: undefined });
  res.json({ ok: true });
});

authRouter.get("/me", requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.sub },
    select: { id: true, name: true, email: true, role: true },
  });
  if (!user) return res.status(404).json({ error: "User not found" });
  res.json({ user });
});

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  name: z.string().min(1),
  role: z.enum(["STUDENT", "FACULTY", "LIBRARIAN", "ADMIN"]),
  // Required when role is STUDENT:
  departmentId: z.string().optional(),
  year: z.number().int().optional(),
  semester: z.number().int().optional(),
  section: z.string().optional(),
  rollNumber: z.string().optional(),
  libraryCardId: z.string().optional(),
  // Required when role is FACULTY (departmentId is shared with STUDENT above):
  designation: z.string().optional(),
});

/** Account creation is admin-only — this is a managed college system, not self-signup. */
authRouter.post("/register", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }
  const data = parsed.data;

  if (data.role === "STUDENT") {
    const missing = ["departmentId", "year", "semester", "section", "rollNumber", "libraryCardId"].filter(
      (f) => data[f as keyof typeof data] === undefined,
    );
    if (missing.length > 0) {
      return res.status(400).json({ error: `Missing required student fields: ${missing.join(", ")}` });
    }
  }
  if (data.role === "FACULTY" && (!data.departmentId || !data.designation)) {
    return res.status(400).json({ error: "Missing required faculty fields: departmentId, designation" });
  }

  const existing = await prisma.user.findUnique({ where: { email: data.email } });
  if (existing) {
    return res.status(409).json({ error: "A user with that email already exists" });
  }

  const passwordHash = await bcrypt.hash(data.password, 10);

  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: { email: data.email, passwordHash, name: data.name, role: data.role },
    });

    if (data.role === "STUDENT") {
      await tx.studentProfile.create({
        data: {
          userId: created.id,
          departmentId: data.departmentId!,
          year: data.year!,
          semester: data.semester!,
          section: data.section!,
          rollNumber: data.rollNumber!,
          libraryCardId: data.libraryCardId!,
        },
      });
    } else if (data.role === "FACULTY") {
      await tx.facultyProfile.create({
        data: { userId: created.id, departmentId: data.departmentId!, designation: data.designation! },
      });
    } else if (data.role === "LIBRARIAN") {
      await tx.librarianProfile.create({ data: { userId: created.id } });
    }

    return created;
  });

  res.status(201).json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } });
});
