// scripts/fix-slugs.ts
import { PrismaClient } from "@prisma/client";
import { buildProductSlugBase, withNumericSuffix } from "@/lib/seo/productSlug";

const prisma = new PrismaClient();

type ProductRow = {
  id: number;
  name: string;
  category: string;
  spec: string | null;
  material: string | null;
  standard: string | null;
  productType: string | null;
  slug: string | null;
};

function ensureUniqueSlug(base: string, used: Set<string>): string {
  const first = withNumericSuffix(base, 0);
  if (!used.has(first)) {
    used.add(first);
    return first;
  }

  let seq = 1;
  while (seq < 10000) {
    const candidate = withNumericSuffix(first, seq);
    if (!used.has(candidate)) {
      used.add(candidate);
      return candidate;
    }
    seq += 1;
  }
  throw new Error(`无法为 slug 分配唯一后缀: ${first}`);
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");

  const rows = (await prisma.product.findMany({
    select: {
      id: true,
      name: true,
      category: true,
      spec: true,
      material: true,
      standard: true,
      productType: true,
      slug: true,
    },
    orderBy: [{ id: "asc" }],
  })) as ProductRow[];

  const used = new Set<string>();
  const plan = rows.map((row) => {
    const base = buildProductSlugBase(row);
    const nextSlug = ensureUniqueSlug(base, used);
    return { ...row, nextSlug };
  });

  const changed = plan.filter((row) => String(row.slug || "") !== row.nextSlug);
  console.log(`products=${rows.length}, changed=${changed.length}, dryRun=${dryRun}`);

  if (changed.length > 0) {
    console.table(
      changed.slice(0, 20).map((row) => ({
        id: row.id,
        oldSlug: row.slug || "",
        newSlug: row.nextSlug,
      }))
    );
  }

  if (dryRun || changed.length === 0) return;

  await prisma.$transaction(async (tx) => {
    for (const row of changed) {
      await tx.product.update({
        where: { id: row.id },
        data: { slug: row.nextSlug },
      });

      const oldSlug = String(row.slug || "").trim();
      if (oldSlug && oldSlug !== row.nextSlug) {
        await tx.productslugredirect.upsert({
          where: { oldSlug },
          create: {
            productId: row.id,
            oldSlug,
            newSlug: row.nextSlug,
          },
          update: {
            productId: row.id,
            newSlug: row.nextSlug,
          },
        });

        // 若历史映射出现 old -> mid，则同步成 old -> latest，避免多跳转
        await tx.productslugredirect.updateMany({
          where: { productId: row.id, newSlug: oldSlug },
          data: { newSlug: row.nextSlug },
        });
      }
    }
  });

  console.log("slug 重建完成。");
}

main()
  .catch((error) => {
    console.error("fix-slugs failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
