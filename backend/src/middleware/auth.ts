import type { NextFunction, Request, Response } from "express";
import { verifyToken } from "../utils/jwt";
import { AUTH_COOKIE_NAME } from "../config/constants";

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  // Browser requests carry the JWT in an httpOnly cookie (set by /auth/login). The
  // Authorization header fallback exists only for scripts/curl during local testing.
  const header = req.headers.authorization;
  const token = req.cookies?.[AUTH_COOKIE_NAME] ?? (header?.startsWith("Bearer ") ? header.slice(7) : null);

  if (!token) {
    return res.status(401).json({ error: "Not authenticated" });
  }

  try {
    req.user = verifyToken(token);
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}
