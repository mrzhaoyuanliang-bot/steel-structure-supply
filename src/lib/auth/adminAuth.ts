// src/lib/auth/adminAuth.ts
import jwt from "jsonwebtoken";

const ADMIN_SECRET = process.env.ADMIN_JWT_SECRET || process.env.JWT_SECRET || "";

export function signAdminToken(payload: { role: "admin"; issuedAt: number }) {
  if (!ADMIN_SECRET) {
    throw new Error("ADMIN_JWT_SECRET 未配置");
  }
  return jwt.sign(payload, ADMIN_SECRET, { expiresIn: "12h" });
}

export function verifyAdminToken(token: string) {
  if (!ADMIN_SECRET) return null;
  try {
    return jwt.verify(token, ADMIN_SECRET) as { role?: string; issuedAt?: number } | null;
  } catch {
    return null;
  }
}

export function isAdminCookieAuthorized(token?: string | null) {
  if (!token) return false;
  const payload = verifyAdminToken(token);
  return !!(payload && payload.role === "admin");
}
