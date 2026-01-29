// prisma/seed.ts
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

function slugifyStandard(code: string) {
  // GB/T 3091-2015 -> gbt-3091-2015
  return code
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/\//g, "")
    .replace(/[^a-z0-9\-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

async function main() {
  // 1) 标准库（ProductStandard）
  const standards = [
    {
      code: "GB/T 3091-2015",
      title: "低压流体输送用焊接钢管",
      summary: "适用于牌号、尺寸、外形、重量、技术要求与检验规则等。",
      category: "管材",
      content: `# GB/T 3091-2015\n\n用于低压流体输送用焊接钢管的技术要求与检验规则。\n`,
    },
    {
      code: "GB/T 6728-2017",
      title: "结构用冷弯空心型钢",
      summary: "方管/矩形管等冷弯空心型钢的尺寸与技术要求。",
      category: "管材",
      content: `# GB/T 6728-2017\n\n结构用冷弯空心型钢标准，覆盖方管/矩形管等。\n`,
    },
    {
      code: "GB/T 700-2006",
      title: "碳素结构钢",
      summary: "Q235 等常用碳素结构钢牌号及技术要求。",
      category: "通用",
      content: `# GB/T 700-2006\n\n碳素结构钢（如 Q235）牌号与技术要求。\n`,
    },
    {
      code: "GB/T 2518-2019",
      title: "连续热镀锌钢板及钢带",
      summary: "镀锌卷板/镀锌带钢等产品常用执行标准。",
      category: "板卷",
      content: `# GB/T 2518-2019\n\n连续热镀锌钢板及钢带标准。\n`,
    },
    {
      code: "GB/T 3524-2015",
      title: "一般用途热轧结构钢带",
      summary: "热轧带钢等产品常用执行标准。",
      category: "带钢",
      content: `# GB/T 3524-2015\n\n一般用途热轧结构钢带标准。\n`,
    },
  ];

  for (const s of standards) {
    const slug = slugifyStandard(s.code);
    await prisma.productStandard.upsert({
      where: { code: s.code },
      update: {
        slug,
        title: s.title,
        summary: s.summary,
        category: s.category,
        content: s.content,
      },
      create: {
        code: s.code,
        slug,
        title: s.title,
        summary: s.summary,
        category: s.category,
        content: s.content,
      },
    });
  }

  // 2) 给几个产品挂 standardCode（如果你库里已有这些产品，就 update；没有就跳过）
  // 这里用 productType / name 只是示例，你也可以改成按 id 精确绑定
  const bindRules: Array<{ where: { productType: string }; standardCode: string }> = [
    { where: { productType: "pipe_gi" }, standardCode: "GB/T 3091-2015" },
    { where: { productType: "square_pipe" }, standardCode: "GB/T 6728-2017" },
    { where: { productType: "strip_hot" }, standardCode: "GB/T 3524-2015" },
    { where: { productType: "coil_galvanized" }, standardCode: "GB/T 2518-2019" },
  ];

  for (const r of bindRules) {
    await prisma.product.updateMany({
      where: r.where,
      data: { standardCode: r.standardCode },
    });
  }

  console.log("✅ Seed done: product_standard + product.standardCode bind");
}

main()
  .catch((e) => {
    console.error("❌ Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
