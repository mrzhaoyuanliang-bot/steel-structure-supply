import { cookies } from "next/headers";
import { verifyToken } from "@/lib/auth/jwt";
import { prisma } from "@/lib/prisma";

/**
 * 从请求 Cookie 中识别当前用户：
 * - 只接受 token（JWT）
 */
export async function getUserFromRequest() {
  const cookieStore = await cookies(); // ✅ 关键：cookies() 需要 await（你项目的类型如此）

  const token = cookieStore.get("token")?.value || null;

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
      return null;
    }
  }

  return null;
}
