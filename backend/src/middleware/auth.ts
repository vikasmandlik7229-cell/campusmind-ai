import type { NextFunction, Request, Response } from "express";
import { verifyToken } from "../utils/jwt";
import { AUTH_COOKIE_NAME } from "../config/constants";
import { prisma } from "../db/prisma";

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  // Browser requests carry the JWT in an httpOnly cookie (set by /auth/login). The
  // Authorization header fallback exists only for scripts/curl during local testing.
  const header = req.headers.authorization;
  const token = req.cookies?.[AUTH_COOKIE_NAME] ?? (header?.startsWith("Bearer ") ? header.slice(7) : null);

  if (!token) {
    return res.status(401).json({ error: "Not authenticated" });
  }

  try {
    req.user = verifyToken(token);
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }

  try {
    // A blocked account's existing cookie would otherwise keep working for up to 7 days —
    // checking here (not just at login) is what makes "block this user" take effect immediately.
    const user = await prisma.user.findUnique({ where: { id: req.user.sub }, select: { isBlocked: true } });
    if (!user) return res.status(401).json({ error: "Account no longer exists" });
    if (user.isBlocked) return res.status(403).json({ error: "This account has been blocked by an administrator" });
    next();
  } catch (err) {
    console.error("requireAuth: failed to check account status:", err);
    res.status(503).json({ error: "Temporarily unable to verify your session — try again shortly" });
  }
}
