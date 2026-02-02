// src/lib/pricing/syncSpecIndex.ts
import { prisma } from "@/lib/prisma";
import { normalizeBaseMatrixRows } from "@/lib/pricing/unifiedSnapshot";
import { Prisma } from "@prisma/client";
import { getParseStrategy } from "@/lib/productCatalog";

type AnyRecord = Record<string, unknown>;

const asRecord = (v: unknown): AnyRecord => (v && typeof v === "object" ? (v as AnyRecord) : {});

function toStr(v: unknown) {
  return String(v ?? "").trim();
}

function normSpec(s: unknown) {
  return toStr(s).replace(/[×xX]/g, "*").replace(/\s+/g, "");
}

function toNum(v: unknown): number | null {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function toDecimalOrNull(v: unknown): Prisma.Decimal | null {
  const n = toNum(v);
  if (n == null) return null;
  return new Prisma.Decimal(n);
}

function buildRowKeyForSpecIndex(row: {
  productType: string;
  spec: string;
  thickness: string | null;
  material: string | null;
}) {
  const pt = toStr(row.productType);
  const spec = normSpec(row.spec);
  const t = toStr(row.thickness ?? "");
  const m = (toStr(row.material ?? "") || "UNDEFINED").toUpperCase();
  return `IDX|${pt}|${spec}|T:${t}|M:${m}`;
}

function buildSearchKey(parts: string[]) {
  const s = parts
    .map((x) => toStr(x))
    .filter(Boolean)
    .join(" ")
    .trim();
  return s;
}

function chunk<T>(arr: T[], size: number) {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

/**
 * ✅ 从 UnifiedQuoteRow + strategy 生成“可搜索 specFull”
 * - WT：width*thickness
 * - MODEL_THICKNESS：spec(model)*thickness
 */
function buildSpecFullFromUnified(productType: string, u: unknown): string {
  const strategy = getParseStrategy(productType);

  const row = asRecord(u);
  const spec = normSpec(row["spec"]);
  const thickness = toStr(row["thickness"] ?? "");

  const width = toNum(row["width"]);

  if (strategy === "MODEL_THICKNESS") {
    // model(spec)*thickness
    if (spec && thickness) return `${spec}*${thickness}`;
    return spec || "";
  }

  // WT：width*thickness（更标准）
  if (width != null && thickness) return `${width}*${thickness}`;

  // fallback：如果 spec 本身已经是 145*1.2 这种
  if (spec.includes("*") && thickness) return spec;

  return spec || "";
}

/**
 * ✅ 同步 SpecIndex（从 product_base_price.specJson 解析而来）
 * - 默认只 upsert
 * - pruneMissing=true：删除“本次未出现”的旧 rowKey
 */
export async function syncSpecIndexFromBasePrice(
  base: {
    productType: string;
    updatedAt?: unknown;
    specJson?: unknown;
  },
  opts?: {
    pruneMissing?: boolean;
    batchSize?: number;
  }
) {
  const productType = toStr(base.productType);
  if (!productType) return { upserts: 0, deletes: 0 };

  const batchSize = Math.max(50, Math.min(500, Number(opts?.batchSize ?? 200)));
  const pruneMissing = Boolean(opts?.pruneMissing);

  // ✅ 用统一解析器（spec 索引不依赖价格）
  const unifiedRows =
    normalizeBaseMatrixRows(productType, base as unknown, { dropInvalidPrice: false }) || [];

  // 1) 规范化 + 去重（按 rowKey）
  const map = new Map<
    string,
    {
      productType: string;
      specFull: string;
      spec: string;
      width: Prisma.Decimal | null;
      thickness: Prisma.Decimal | null;
      material: string | null;
      weight: Prisma.Decimal | null;
      unit: string;
      rowKey: string;
      searchKey: string;
      updatedAt: Date;
    }
  >();

  for (const u of unifiedRows as unknown[]) {
    const row = asRecord(u);
    const spec = normSpec(row["spec"]);
    if (!spec) continue;

    const thickness = row["thickness"] != null ? toStr(row["thickness"]) : null;
    const material = row["material"] != null ? toStr(row["material"]) : null;

    const rowKey = buildRowKeyForSpecIndex({
      productType,
      spec,
      thickness,
      material,
    });

    const specFull = buildSpecFullFromUnified(productType, u);

    const searchKey = buildSearchKey([
      specFull, // ✅ 首要：全量规格（含厚度）
      spec, // 展示规格（带钢宽度 / C/Z型号）
      thickness ?? "",
      material ?? "",
      // 兼容：有人会搜 “80*40*20*2.5” 或 “375*2.5”
      specFull ? normSpec(specFull).replace(/\*/g, " * ") : "",
    ]);

    // width/thickness/weight：落库为 Decimal
    const widthDec = toDecimalOrNull(row["width"]);
    const thicknessDec = toDecimalOrNull(thickness);
    const weightDec = toDecimalOrNull(row["weight"] ?? row["weightPerMeter"] ?? null);

    const now = new Date();

    map.set(rowKey, {
      productType,
      specFull: specFull || spec,
      spec,
      width: widthDec,
      thickness: thicknessDec,
      material: material ? material : null,
      weight: weightDec,
      unit: "kg/m",
      rowKey,
      searchKey,
      updatedAt: now,
    });
  }

  const items = Array.from(map.values());
  if (items.length === 0) return { upserts: 0, deletes: 0 };

  const keepKeys = items.map((x) => x.rowKey);

  // 2) 批量 upsert
  const cols = Prisma.sql`
    productType, specFull, spec, width, thickness, material, weight, unit, rowKey, searchKey, updatedAt
  `;

  let upserts = 0;
  let deletes = 0;

  await prisma.$transaction(async (tx) => {
    for (const part of chunk(items, batchSize)) {
      const valuesSql = Prisma.join(
        part.map(
          (x) =>
            Prisma.sql`(
              ${x.productType},
              ${x.specFull},
              ${x.spec},
              ${x.width},
              ${x.thickness},
              ${x.material},
              ${x.weight},
              ${x.unit},
              ${x.rowKey},
              ${x.searchKey},
              ${x.updatedAt}
            )`
        )
      );

      await tx.$executeRaw(Prisma.sql`
        INSERT INTO spec_index (${cols})
        VALUES ${valuesSql}
        ON DUPLICATE KEY UPDATE
          specFull = VALUES(specFull),
          spec = VALUES(spec),
          width = VALUES(width),
          thickness = VALUES(thickness),
          material = VALUES(material),
          weight = VALUES(weight),
          unit = VALUES(unit),
          searchKey = VALUES(searchKey),
          updatedAt = VALUES(updatedAt)
      `);

      upserts += part.length;
    }

    // 3) 可选清理减少规格
    if (pruneMissing) {
      const existing = await tx.specIndex.findMany({
        where: { productType },
        select: { rowKey: true },
      });

      const keep = new Set(keepKeys);
      const toDelete = (existing || []).map((x) => x.rowKey).filter((k) => !keep.has(k));

      for (const delPart of chunk(toDelete, 500)) {
        const res = await tx.specIndex.deleteMany({
          where: { productType, rowKey: { in: delPart } },
        });
        deletes += Number(res.count || 0);
      }
    }
  });

  return { upserts, deletes };
}
