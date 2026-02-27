/**
 * scripts/migrateSpec.ts
 *
 * 用途：把 product.spec 自动解析成 JSON 写入 product.spec_json
 * 运行方式：
 *   npx tsx scripts/migrateSpec.ts
 */

import { PrismaClient } from "@prisma/client";
import { parseSpec } from "../src/lib/specParser";

const prisma = new PrismaClient();

async function main() {
  console.log("🔍 开始规格迁移（spec → spec_json）...");

  const products = await prisma.product.findMany();
  console.log(`📦 共找到 ${products.length} 条产品`);

  let success = 0;
  let fail = 0;

  for (const p of products) {
    const spec = p.spec || "";

    const parsed = parseSpec(spec);

    const isAllNull =
      parsed.thickness === null &&
      parsed.width === null &&
      parsed.height === null &&
      parsed.diameter === null &&
      parsed.model === null;

    if (isAllNull) {
      fail++;
      console.log(`⚠️ 未能解析：ID ${p.id}, spec="${spec}"`);
      continue;
    }

    // 写入数据库
    await prisma.product.update({
      where: { id: p.id },
      data: { spec_json: JSON.parse(JSON.stringify(parsed)) },
    });

    success++;
  }

  console.log("------------------------------------------------");
  console.log(`✅ 迁移完成`);
  console.log(`   ✔ 成功解析：${success} 条`);
  console.log(`   ❗ 无法解析：${fail} 条`);
  console.log("------------------------------------------------");

  await prisma.$disconnect();
}

main().catch(async (err) => {
  console.error("❌ 迁移出错：", err);
  await prisma.$disconnect();
  process.exit(1);
});
