// scripts/fix-slugs.ts
import { PrismaClient } from "@prisma/client";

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

const PRODUCT_TYPE_MAP: Array<[string, string]> = [
  ["strip_hot", "hot-rolled-steel-strip"],
  ["strip_galvanized", "galvanized-steel-strip"],
  ["coil_galvanized", "galvanized-steel-coil"],
  ["coil_color", "color-coated-steel-coil"],
  ["c_steel", "c-steel"],
  ["z_steel", "z-steel"],
];

const CN_MAP: Array<[string, string]> = [
  ["热轧带钢", "hot-rolled-steel-strip"],
  ["镀锌带钢", "galvanized-steel-strip"],
  ["镀锌卷板", "galvanized-steel-coil"],
  ["镀锌卷", "galvanized-steel-coil"],
  ["彩涂卷", "color-coated-steel-coil"],
  ["彩钢卷", "color-coated-steel-coil"],
  ["c型钢", "c-steel"],
  ["c 型钢", "c-steel"],
  ["z型钢", "z-steel"],
  ["z 型钢", "z-steel"],
  ["方管", "square-pipe"],
  ["镀锌方管", "galvanized-square-pipe"],
  ["矩形管", "rectangular-pipe"],
  ["钢卷", "steel-coil"],
  ["钢带", "steel-strip"],
  ["钢管", "steel-pipe"],
  ["镀锌", "galvanized"],
  ["热轧", "hot-rolled"],
];

function slugifyAscii(input: string): string {
  return input
    .toLowerCase()
    .replace(/[_\s]+/g, "-")
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function normalizeSpec(spec: string | null | undefined): string {
  const raw = String(spec || "").trim().toLowerCase();
  if (!raw) return "";
  return raw
    .replace(/[×*]/g, "x")
    .replace(/\s+/g, "")
    .replace(/(\d)\.(\d)/g, "$1-$2")
    .replace(/[^a-z0-9x-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function detectProductPhrase(row: ProductRow): string {
  const pt = String(row.productType || "").toLowerCase();
  for (const [k, v] of PRODUCT_TYPE_MAP) {
    if (pt.includes(k)) return v;
  }

  const haystack = `${row.name} ${row.category} ${row.material || ""} ${row.standard || ""}`.toLowerCase();
  for (const [k, v] of CN_MAP) {
    if (haystack.includes(k.toLowerCase())) return v;
  }
  return "steel-product";
}

function extractEnglishTokens(row: ProductRow): string[] {
  const source = `${row.name} ${row.category} ${row.material || ""} ${row.standard || ""} ${
    row.productType || ""
  }`.toLowerCase();

  const codeMatches = source.match(/\b[a-z]*\d+[a-z0-9-]*\b/g) || [];
  const wordMatches = source.match(/\b[a-z]{3,}\b/g) || [];
  const candidates = [...codeMatches, ...wordMatches]
    .map((token) => slugifyAscii(token))
    .filter((token) => token && token !== "steel" && token !== "product");

  return Array.from(new Set(candidates)).slice(0, 3);
}

function buildBaseSlug(row: ProductRow): string {
  const phrase = detectProductPhrase(row);
  const spec = normalizeSpec(row.spec);
  const englishTokens = extractEnglishTokens(row);
  const withPhrase = englishTokens.includes(phrase) ? englishTokens : [...englishTokens, phrase];
  const parts = spec ? [...withPhrase, spec] : withPhrase;
  const normalized = slugifyAscii(parts.join("-"));
  return normalized || `product-${row.id}`;
}

function ensureUniqueSlug(base: string, used: Set<string>): string {
  const first = slugifyAscii(base) || "product";
  if (!used.has(first)) {
    used.add(first);
    return first;
  }

  let seq = 1;
  while (seq < 10000) {
    const candidate = `${first}-${String(seq).padStart(3, "0")}`;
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
    const base = buildBaseSlug(row);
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
