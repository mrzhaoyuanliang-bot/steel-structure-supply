// /Users/zhaoyuanliang/www/gangxintong-frontend-server-2026-01-18 5/src/lib/pricing/basePricePublish.ts
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { normalizeBaseMatrixRows, type UnifiedQuoteRow } from "@/lib/pricing/unifiedSnapshot";

type BasePriceRecord = {
  id: number;
  productType: string;
  factory: string | null;
  basePrice: number;
  includeTax: boolean;
  warehouseName: string | null;
  latitude: number | null;
  longitude: number | null;
  updatedAt: Date;
  specJson: Prisma.JsonValue | null;
  sourceType: string | null;
  sourceKey: string | null;
  sourceName: string | null;
};

type MarketSnapshotRow = {
  productType: string;
  warehouseName: string;
  basePrice: number;
  sourceType: string;
  sourceKey: string;
  sourceName: string;
};

function toNum(v: unknown): number | null {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function toStr(v: unknown) {
  return String(v ?? "").trim();
}

function chunk<T>(rows: T[], size: number) {
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size));
  return out;
}

export function makeBasePriceSourceKey(basePriceId: number) {
  return `BASE_PRICE:${basePriceId}`;
}

export function getStableBasePriceSourceFields(base: {
  id: number;
  factory?: string | null;
  sourceType?: string | null;
  sourceKey?: string | null;
  sourceName?: string | null;
}) {
  const sourceName = toStr(base.sourceName) || toStr(base.factory) || `基础价#${base.id}`;
  return {
    sourceType: toStr(base.sourceType) || "BASE_PRICE",
    sourceKey: toStr(base.sourceKey) || makeBasePriceSourceKey(base.id),
    sourceName,
  };
}

function mapFlatRow(productType: string, row: UnifiedQuoteRow) {
  return {
    productType,
    spec: String(row.spec || "").trim(),
    thickness: row.thickness ? String(row.thickness) : null,
    material: row.material ? String(row.material) : null,
    pack: row.pack || null,
    priceTax: toNum(row.priceTax) ?? 0,
    priceNet: toNum(row.priceNet),
    unit: "吨",
    weightPerMeter: toNum(row.weightPerMeter),
    weightPerPiece: toNum(row.weightPerPiece),
    pieceLengthM: toNum(row.pieceLengthM),
    warehouseName: row.warehouseName || null,
    latitude: toNum(row.latitude),
    longitude: toNum(row.longitude),
    sourceType: row.sourceType || null,
    sourceKey: row.sourceKey || null,
    sourceName: row.sourceName || row.factory || null,
    sourceTable: row.sourceTable || null,
    key: row.key || null,
  };
}

async function replaceFlatRowsForProduct(
  productType: string,
  data: ReturnType<typeof mapFlatRow>[]
) {
  await prisma.$transaction(async (tx) => {
    await tx.productpriceflat.deleteMany({ where: { productType } });

    for (const part of chunk(data, 500)) {
      if (!part.length) continue;
      await tx.productpriceflat.createMany({ data: part });
    }
  });

  return { count: data.length };
}

export async function rebuildFlatPricesFromRows(
  productType: string,
  rows: UnifiedQuoteRow[]
): Promise<{ count: number }> {
  const normalizedProductType = toStr(productType);
  if (!normalizedProductType) return { count: 0 };

  const deduped = new Map<string, ReturnType<typeof mapFlatRow>>();
  for (const row of rows) {
    const mapped = mapFlatRow(normalizedProductType, row);
    if (!mapped.spec || mapped.priceTax <= 0) continue;
    const stableSourceKey = toStr(mapped.sourceKey) || toStr(mapped.sourceName) || "UNKNOWN";
    const dedupKey = [
      normalizedProductType,
      mapped.spec,
      mapped.thickness || "",
      mapped.material || "",
      stableSourceKey,
    ].join("|");

    if (!deduped.has(dedupKey)) {
      deduped.set(dedupKey, mapped);
    }
  }

  const data = Array.from(deduped.values());
  return replaceFlatRowsForProduct(normalizedProductType, data);
}

export async function rebuildFlatPricesForProduct(productType: string): Promise<{ count: number }> {
  const normalizedProductType = toStr(productType);
  if (!normalizedProductType) return { count: 0 };

  const basePrices = await prisma.$queryRaw<BasePriceRecord[]>`
    SELECT
      id, productType, factory, basePrice, includeTax, warehouseName,
      latitude, longitude, updatedAt, specJson, sourceType, sourceKey, sourceName
    FROM product_base_price
    WHERE productType = ${normalizedProductType}
      AND is_published = 1
    ORDER BY updatedAt DESC, id DESC
  `;

  const deduped = new Map<string, ReturnType<typeof mapFlatRow>>();
  for (const base of basePrices as BasePriceRecord[]) {
    if (!base.specJson) continue;
    const sourceFields = getStableBasePriceSourceFields(base);
    const rows = normalizeBaseMatrixRows(
      normalizedProductType,
      {
        ...base,
        ...sourceFields,
      },
      { dropInvalidPrice: true }
    );

    for (const row of rows) {
      const mapped = mapFlatRow(normalizedProductType, row);
      const stableSourceKey = toStr(mapped.sourceKey) || toStr(mapped.sourceName) || "UNKNOWN";
      const dedupKey = [
        normalizedProductType,
        mapped.spec,
        mapped.thickness || "",
        mapped.material || "",
        stableSourceKey,
      ].join("|");

      if (!deduped.has(dedupKey)) {
        deduped.set(dedupKey, mapped);
      }
    }
  }

  return replaceFlatRowsForProduct(normalizedProductType, Array.from(deduped.values()));
}

async function collectProfileSnapshotRows(productTypes: string[]) {
  const profileTypes = productTypes.filter((item) => item === "c_steel" || item === "z_steel");
  if (!profileTypes.length) return [] as MarketSnapshotRow[];

  const rows = await prisma.$queryRaw<
    Array<{
      productType: string;
      warehouseName: string;
      basePrice: number;
      sourceType: string | null;
      sourceKey: string | null;
      sourceName: string | null;
    }>
  >(Prisma.sql`
    SELECT
      productType,
      COALESCE(warehouseName, '默认仓') AS warehouseName,
      MIN(priceTax) AS basePrice,
      COALESCE(sourceType, 'FACTORY') AS sourceType,
      COALESCE(sourceKey, '默认来源') AS sourceKey,
      COALESCE(sourceName, '默认来源') AS sourceName
    FROM product_price_flat
    WHERE productType IN (${Prisma.join(profileTypes.map((item) => Prisma.sql`${item}`))})
      AND priceTax > 0
    GROUP BY
      productType,
      COALESCE(warehouseName, '默认仓'),
      COALESCE(sourceType, 'FACTORY'),
      COALESCE(sourceKey, '默认来源'),
      COALESCE(sourceName, '默认来源')
  `);

  return rows.map((row) => ({
    productType: toStr(row.productType),
    warehouseName: toStr(row.warehouseName) || "默认仓",
    basePrice: toNum(row.basePrice) ?? 0,
    sourceType: toStr(row.sourceType) || "FACTORY",
    sourceKey: toStr(row.sourceKey) || "默认来源",
    sourceName: toStr(row.sourceName) || "默认来源",
  }));
}

export async function rebuildMarketBaseSnapshotsForDate(
  productTypes: string[],
  snapshotAt: Date
): Promise<{ count: number }> {
  const normalizedTypes = Array.from(
    new Set(productTypes.map((item) => toStr(item)).filter(Boolean))
  );
  if (!normalizedTypes.length) return { count: 0 };

  const basePrices = await prisma.$queryRaw<
    Array<{
      id: number;
      productType: string;
      factory: string | null;
      basePrice: number;
      sourceType: string | null;
      sourceKey: string | null;
      sourceName: string | null;
      warehouseName: string | null;
    }>
  >(Prisma.sql`
    SELECT
      id, productType, factory, basePrice, sourceType, sourceKey, sourceName, warehouseName
    FROM product_base_price
    WHERE productType IN (${Prisma.join(normalizedTypes.map((item) => Prisma.sql`${item}`))})
      AND is_published = 1
  `);

  const rowsMap = new Map<string, MarketSnapshotRow>();
  for (const base of basePrices) {
    const sourceFields = getStableBasePriceSourceFields(base);
    const warehouseName = toStr(base.warehouseName) || toStr(base.factory) || "默认仓";
    const row: MarketSnapshotRow = {
      productType: toStr(base.productType),
      warehouseName,
      basePrice: toNum(base.basePrice) ?? 0,
      sourceType: sourceFields.sourceType,
      sourceKey: sourceFields.sourceKey,
      sourceName: sourceFields.sourceName,
    };
    const dedupKey = [row.productType, row.sourceKey, row.warehouseName].join("|");
    if (!rowsMap.has(dedupKey)) rowsMap.set(dedupKey, row);
  }

  const profileRows = await collectProfileSnapshotRows(normalizedTypes);
  for (const row of profileRows) {
    const dedupKey = [row.productType, row.sourceKey, row.warehouseName].join("|");
    if (!rowsMap.has(dedupKey)) rowsMap.set(dedupKey, row);
  }

  const rows = Array.from(rowsMap.values());

  await prisma.$transaction(async (tx) => {
    await tx.marketBasePriceSnapshot.deleteMany({
      where: {
        snapshotAt,
        productType: { in: normalizedTypes },
      },
    });

    for (const part of chunk(rows, 500)) {
      if (!part.length) continue;
      await tx.marketBasePriceSnapshot.createMany({
        data: part.map((row) => ({
          snapshotAt,
          productType: row.productType,
          sourceType: row.sourceType,
          sourceKey: row.sourceKey,
          sourceName: row.sourceName,
          warehouseName: row.warehouseName,
          basePrice: new Prisma.Decimal(row.basePrice),
          includeTax: true,
          currency: "CNY",
        })),
      });
    }
  });

  return { count: rows.length };
}
