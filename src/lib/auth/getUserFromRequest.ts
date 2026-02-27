// src/lib/auth/getUserFromRequest.ts
import { PrismaClient } from "@prisma/client";
import { cookies } from "next/headers";
import { verifyToken } from "@/lib/auth/jwt";

const prisma = new PrismaClient();

/**
 * 从请求 Cookie 中识别当前用户：
 * - 优先 token（JWT）
 * - token 不可用则退化 gxt_user（手机号）
 */
export async function getUserFromRequest() {
  const cookieStore = await cookies(); // ✅ 关键：cookies() 需要 await（你项目的类型如此）

  const token = cookieStore.get("token")?.value || null;
  const phone = cookieStore.get("gxt_user")?.value || null;

  // 1) token 优先
  if (token) {
    try {
      const payload = verifyToken(token);
      const rawId =
        payload && typeof payload === "object"
          ? (payload as Record<string, unknown>).id
          : undefined;
      const userId = typeof rawId === "number" ? rawId : Number(rawId);

      if (Number.isFinite(userId) && userId > 0) {
        const user = await prisma.user.findUnique({ where: { id: userId } });
        if (user) return user;
      }
    } catch {
      // token 无效则继续 fallback
    }
  }

  // 2) fallback：gxt_user（兼容旧逻辑）
  if (phone) {
    const user = await prisma.user.findUnique({ where: { phone } });
    return user || null;
  }

  return null;
}
