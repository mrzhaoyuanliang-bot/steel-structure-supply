// src/scripts/backfillSpecIndex.ts
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

function toStr(v: any) {
  return (v ?? "").toString().trim();
}
function normSpecSep(s: any) {
  return String(s ?? "")
    .trim()
    .replace(/[×xX]/g, "*")
    .replace(/\s+/g, "");
}
function numOrNull(v: any) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

// WT: "125*1.3" -> width=125 thickness=1.3
function splitWidthThickness(specFull: string) {
  const s = normSpecSep(specFull);
  const parts = s.split("*").filter(Boolean);
  if (parts.length < 2) return { width: null as number | null, thickness: null as number | null };

  const a = numOrNull(parts[0]);
  const b = numOrNull(parts[parts.length - 1]);
  if (a == null || b == null) return { width: null, thickness: null };

  // WT 约定：宽大、厚小
  const width = Math.max(a, b);
  const thickness = Math.min(a, b);
  return { width, thickness };
}

function buildRowKeyWT(
  productType: string,
  width: number | null,
  thickness: number | null,
  material: string
) {
  return `WT|${productType}|W:${width ?? ""}|T:${thickness ?? ""}|M:${material || ""}`;
}

function buildSearchKey(parts: string[]) {
  return parts.filter(Boolean).join(" ").trim();
}

function normalizeSpecJson(sj: any): any[] {
  if (!sj) return [];
  if (Array.isArray(sj)) return sj;
  if (typeof sj === "object") return [sj];
  return [];
}

async function main() {
  // ⚠️ 这里的 model 名称你如果不是 productbaseprice，请改成你项目真实的名字：
  // 常见：prisma.productBasePrice
  const model: any = (prisma as any).productbaseprice ?? (prisma as any).productBasePrice;
  if (!model?.findMany) {
    console.error("❌ Prisma model not found: productbaseprice / productBasePrice");
    console.error(
      "Available models:",
      Object.keys(prisma).filter((k) => !k.startsWith("$"))
    );
    process.exit(1);
  }

  const pageSize = 500;
  let skip = 0;
  let upserts = 0;
  let scanned = 0;

  while (true) {
    const rows = await model.findMany({
      orderBy: { updatedAt: "desc" },
      skip,
      take: pageSize,
      select: { productType: true, specJson: true, updatedAt: true },
    });

    if (!rows.length) break;

    for (const r of rows as any[]) {
      scanned += 1;

      const productType = toStr(r.productType);
      if (!productType) continue;

      const items = normalizeSpecJson(r.specJson);
      if (!items.length) continue;

      for (const it of items) {
        const material = toStr(it?.material);
        const specFullRaw = toStr(it?.specFull || it?.specification || it?.spec || "");
        if (!specFullRaw) continue;

        const specFull = normSpecSep(specFullRaw);

        const { width, thickness } = splitWidthThickness(specFull);

        const weight = numOrNull(it?.weight);
        const unit = toStr(it?.unit) || null;

        const rowKey = buildRowKeyWT(productType, width, thickness, material);

        const searchKey = buildSearchKey([
          specFull,
          width != null ? String(width) : "",
          thickness != null ? String(thickness) : "",
          material,
        ]);

        // ✅ 这里建议 spec 用“宽”，展示更友好
        const spec = width != null ? String(width) : specFull;

        // ✅ 不依赖 Prisma 复合键命名，直接用 SQL upsert（要求你 spec_index 有唯一键，如 (productType,rowKey)）
        await prisma.$executeRawUnsafe(
          `
          INSERT INTO spec_index
            (productType, rowKey, specFull, spec, width, thickness, material, weight, unit, searchKey, updatedAt)
          VALUES
            (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
          ON DUPLICATE KEY UPDATE
            specFull=VALUES(specFull),
            spec=VALUES(spec),
            width=VALUES(width),
            thickness=VALUES(thickness),
            material=VALUES(material),
            weight=VALUES(weight),
            unit=VALUES(unit),
            searchKey=VALUES(searchKey),
            updatedAt=NOW()
        `,
          productType,
          rowKey,
          specFull,
          spec,
          width,
          thickness,
          material || null,
          weight,
          unit,
          searchKey
        );

        upserts += 1;
      }
    }

    skip += rows.length;
    console.log(`... scanned=${scanned}, upserts=${upserts}`);
  }

  console.log("✅ DONE. spec_index upserted:", upserts);
}

main()
  .catch((e) => {
    console.error("❌ FAILED:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
