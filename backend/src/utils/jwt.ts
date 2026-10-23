import jwt from "jsonwebtoken";
import { env } from "../config/env";
import type { Role } from "@prisma/client";

export interface JwtPayload {
  sub: string;
  role: Role;
  email: string;
}

export function signToken(payload: JwtPayload): string {
  return jwt.sign(payload, env.jwtSecret, { expiresIn: env.jwtExpiresIn } as jwt.SignOptions);
}

export function verifyToken(token: string): JwtPayload {
  return jwt.verify(token, env.jwtSecret) as JwtPayload;
}

/** Short-lived token embedded in the digital library card's QR code, instead of putting raw
 * student data in the QR. `type` guards against a regular session token (same secret) being
 * replayed here. */
export interface LibraryCardTokenPayload {
  type: "library_card";
  studentId: string;
  issuedAt: number;
}

const LIBRARY_CARD_TOKEN_TTL = "2m";

export function signLibraryCardToken(studentId: string): string {
  const payload: LibraryCardTokenPayload = { type: "library_card", studentId, issuedAt: Date.now() };
  return jwt.sign(payload, env.jwtSecret, { expiresIn: LIBRARY_CARD_TOKEN_TTL });
}

export function verifyLibraryCardToken(token: string): LibraryCardTokenPayload {
  const decoded = jwt.verify(token, env.jwtSecret) as Partial<LibraryCardTokenPayload>;
  if (decoded.type !== "library_card" || typeof decoded.studentId !== "string") {
    throw new Error("Not a valid library card token");
  }
  return decoded as LibraryCardTokenPayload;
}
