// lib/prisma.ts
import { PrismaClient } from "@prisma/client";

const globalForPrisma = global as unknown as { prisma?: PrismaClient };

// ✅ 默认关闭 query 日志，避免终端刷屏
// 需要调试 SQL 时：PRISMA_QUERY_LOG=1 npm run dev
const enableQueryLog = process.env.PRISMA_QUERY_LOG === "1";

export const prisma =
  globalForPrisma.prisma ||
  new PrismaClient({
    log: enableQueryLog ? ["query", "info", "warn", "error"] : ["warn", "error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
