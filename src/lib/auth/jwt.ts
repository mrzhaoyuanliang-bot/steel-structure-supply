// src/lib/auth/jwt.ts
import jwt from "jsonwebtoken";

const SECRET = process.env.JWT_SECRET!;
const EXPIRE_DAYS = Number(process.env.JWT_EXPIRES_IN_DAYS || 7);

export function signToken(payload: Record<string, unknown>) {
  return jwt.sign(payload, SECRET, {
    expiresIn: `${EXPIRE_DAYS}d`,
  });
}

export function verifyToken(token: string) {
  try {
    return jwt.verify(token, SECRET);
  } catch {
    return null;
  }
}
