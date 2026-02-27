import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();

async function cleanOldMemory() {
  const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000); // 7天前
  const deleted = await prisma.aiMemory.deleteMany({
    where: {
      memory_type: "短期",
      created_at: { lt: cutoff },
    },
  });
  console.log(`🧹 清理短期记忆 ${deleted.count} 条`);
}

cleanOldMemory()
  .then(() => prisma.$disconnect())
  .catch((e) => {
    console.error(e);
    prisma.$disconnect();
  });
