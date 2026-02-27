// scripts/standards/generateStandardMarkdown.ts
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/**
 * 你可以把这段换成：调用你现有的 AI 生成接口（例如 /api/ai/xxx）
 * 现在先用“模板填充版”，保证结构正确，后面再接 AI。
 */
function buildMarkdown(input: {
  code: string;
  title: string;
  summary?: string | null;
  category?: string | null;
}) {
  const { code, title, summary, category } = input;

  const cat = category ? `（分类：${category}）` : "";
  const sum = (summary || "").trim();

  return `## 标准摘要
**${code}**《${title}》${cat}
${sum ? `\n${sum}\n` : "\n（请补充：1~2 段说明该标准主要规定哪些内容、适用哪些工程场景。）\n"}

## 适用范围
- （请补充：适用对象/使用场景/工程类型）
- （请补充：不适用范围或常见误用提醒）

## 常见产品
- （如：方管、矩形管、带钢、型钢等——根据标准类别填写）

## 常用规格与维度（示例）
- （请补充：常见尺寸范围、壁厚范围等“示例级”信息）
- （提示：不必逐条抄标准表格，写工程常用范围即可）

## 常用材质/牌号
- （如：Q195 / Q235 / Q355 ——按业务常用补充）

## 关键质量要求（工程关注点）
- 尺寸/壁厚允许偏差：…（概述）
- 外观质量：…（概述）
- 力学性能：…（概述）
- 检验与交货文件：…（如质保书/MTC、第三方检测等）

## 采购/选型建议（钢贸视角）
- 适用工程：…
- 选型建议：…
- 常见坑位：…

## 关联产品与询价
- 下方展示符合本标准的相关产品，可直接点击“去查价格”或进入产品详情询价。`;
}

async function main() {
  // 1) 拉取全部标准
  const standards = await prisma.productStandard.findMany({
    select: {
      id: true,
      code: true,
      slug: true,
      title: true,
      summary: true,
      category: true,
      content: true,
      updatedAt: true,
      _count: { select: { products: true } },
    },
    orderBy: [{ products: { _count: "desc" } }, { updatedAt: "desc" }],
  });

  console.log(`Found ${standards.length} standards`);

  // 2) 逐条生成并写回
  for (const s of standards) {
    // ✅ 如果已经有内容就跳过（你也可以改成“覆盖模式”）
    if (s.content && String(s.content).trim().length > 50) {
      console.log(`[skip] ${s.code} (${s._count.products} products) content already exists`);
      continue;
    }

    const md = buildMarkdown({
      code: s.code,
      title: s.title,
      summary: s.summary,
      category: s.category,
    });

    await prisma.productStandard.update({
      where: { id: s.id },
      data: {
        content: md, // ✅ 存 markdown
        updatedAt: new Date(),
      },
    });

    console.log(`[ok] ${s.code} (${s._count.products} products) updated`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
//node scripts/standards/generateStandardMarkdown.ts
