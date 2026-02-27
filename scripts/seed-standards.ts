// scripts/seed-standards.ts
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

function slugifyStandard(code: string) {
  return code
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/\//g, "")
    .replace(/[^\w-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

async function main() {
  const s1 = {
    code: "GB/T 3091-2015",
    slug: slugifyStandard("GB/T 3091-2015"),
    title: "低压流体输送用焊接钢管",
    summary: "焊管/镀锌管常用执行标准。包含尺寸、外观、力学性能等要求。",
    content: [
      "适用范围：低压流体输送用焊接钢管。",
      "常见产品：焊管（黑管）、镀锌管。",
      "这里写：尺寸公差、表面质量、镀锌层要求、检验规则、常见问答等。",
    ].join("\n"),
    category: "管材",
  };

  const s2 = {
    code: "GB/T 6728-2017",
    slug: slugifyStandard("GB/T 6728-2017"),
    title: "结构用冷弯空心型钢",
    summary: "方管/矩形管常用执行标准。用于结构工程、设备制造等。",
    content: [
      "适用范围：结构用冷弯空心型钢。",
      "常见产品：方管、矩形管。",
      "这里写：材质、尺寸、壁厚、外观质量与检验规则。",
    ].join("\n"),
    category: "管材",
  };

  await prisma.productStandard.upsert({
    where: { code: s1.code },
    update: s1,
    create: s1,
  });

  await prisma.productStandard.upsert({
    where: { code: s2.code },
    update: s2,
    create: s2,
  });

  const any = await prisma.product.findFirst({
    orderBy: { id: "asc" },
    select: { id: true, name: true },
  });

  if (any) {
    await prisma.product.update({
      where: { id: any.id },
      data: { standardCode: s1.code },
    });
    console.log("✅ updated product:", any.id, any.name, "standardCode =", s1.code);
  } else {
    console.log("⚠️ no product found to attach standardCode");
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
