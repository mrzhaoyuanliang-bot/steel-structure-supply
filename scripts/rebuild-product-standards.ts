// scripts/rebuild-product-standards.ts
/**
 * 目标：
 * 1) 清空 product.standard / product.standardCode（避免手填混乱）
 * 2) 确保 product_standard 表里存在映射里用到的 code（否则会触发外键 P2003）
 * 3) 按 productType 回填 product.standardCode（跳过 SERVICE / null）
 *
 * 运行：
 * npx tsx scripts/rebuild-product-standards.ts
 */

import { prisma } from "../src/lib/prisma";
import { PRODUCT_TYPE_STANDARD } from "../src/lib/productStandards";

function isServiceStandard(standardCode: string | null | undefined) {
  return !standardCode || standardCode === "SERVICE";
}

function slugifyStandard(code: string) {
  // "GB/T 3524-2015" -> "gb-t-3524-2015"
  return code
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/\//g, "-")
    .replace(/[^a-z0-9\-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

async function ensureStandardsExist(codes: string[]) {
  // 去重
  const uniqueCodes = Array.from(new Set(codes.filter(Boolean)));

  for (const code of uniqueCodes) {
    const slug = slugifyStandard(code);

    // ProductStandard 必填字段：code、slug、title
    // 这里用“占位”的方式确保外键能写进去；之后你再逐步完善 title/summary/content
    await prisma.productStandard.upsert({
      where: { code },
      update: {}, // 已存在就不动
      create: {
        code,
        slug,
        title: code,
        summary: "Auto generated placeholder",
        category: "auto",
        content: null,
      },
    });
  }
}

async function main() {
  console.log("1) 清空 product.standard / standardCode ...");
  await prisma.product.updateMany({
    data: { standard: null, standardCode: null },
  });

  console.log("2) 确保 product_standard 中存在所有映射到的 code ...");
  const codesToEnsure = Object.values(PRODUCT_TYPE_STANDARD).filter(
    (v): v is string => !isServiceStandard(v)
  );
  await ensureStandardsExist(codesToEnsure);

  console.log("3) 按 productType 回填 standardCode（跳过 SERVICE / null） ...");
  const entries = Object.entries(PRODUCT_TYPE_STANDARD);

  for (const [productType, standardCode] of entries) {
    if (isServiceStandard(standardCode)) continue;

    const r = await prisma.product.updateMany({
      where: { productType },
      data: {
        standardCode, // ✅ 必须匹配 product_standard.code（上一步已保证存在）
        standard: null, // ✅ 彻底不用手填 standard
      },
    });

    if (r.count > 0) {
      console.log(`✅ ${productType} -> ${standardCode} 更新 ${r.count} 条`);
    }
  }

  console.log("✅ done");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
