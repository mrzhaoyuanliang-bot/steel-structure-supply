#!/usr/bin/env npx tsx

// scripts/cleanup-behavior.ts
// 清理行为明细表（保留90天，favorite/call/wechat保留180天）
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const KEEP_GENERAL_DAYS = 90;
const KEEP_PRIORITY_DAYS = 180;
const PRIORITY_BEHAVIORS = ["favorite", "call", "wechat"] as const;

const args = process.argv.slice(2);
const DRY_RUN = args.includes("--dry-run");

function daysAgo(days: number) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

async function main() {
  const cutoffGeneral = daysAgo(KEEP_GENERAL_DAYS);
  const cutoffPriority = daysAgo(KEEP_PRIORITY_DAYS);

  console.log("[INFO] behavior cleanup start");
  console.log(`[INFO] general cutoff: ${cutoffGeneral.toISOString()}`);
  console.log(`[INFO] priority cutoff: ${cutoffPriority.toISOString()}`);
  console.log(`[INFO] dry run: ${DRY_RUN ? "yes" : "no"}`);

  const nonPriorityWhere = {
    createdAt: { lt: cutoffGeneral },
    OR: [{ behavior: { notIn: PRIORITY_BEHAVIORS as any } }, { behavior: null }],
  } as const;

  const priorityWhere = {
    createdAt: { lt: cutoffPriority },
    behavior: { in: PRIORITY_BEHAVIORS as any },
  } as const;

  if (DRY_RUN) {
    const nonPriorityCount = await prisma.user_behavior.count({ where: nonPriorityWhere as any });
    const priorityCount = await prisma.user_behavior.count({ where: priorityWhere as any });
    console.log(`[DRY RUN] non-priority to delete: ${nonPriorityCount}`);
    console.log(`[DRY RUN] priority to delete: ${priorityCount}`);
    return;
  }

  const res1 = await prisma.user_behavior.deleteMany({ where: nonPriorityWhere as any });
  const res2 = await prisma.user_behavior.deleteMany({ where: priorityWhere as any });

  console.log(`[OK] deleted non-priority: ${res1.count}`);
  console.log(`[OK] deleted priority: ${res2.count}`);
  console.log("[OK] behavior cleanup done");
}

main()
  .catch((e) => {
    console.error("[ERROR] cleanup failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
