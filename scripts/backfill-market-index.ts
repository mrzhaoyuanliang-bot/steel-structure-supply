import { Prisma, PrismaClient } from "@prisma/client";
import { BASE_PRICE_PRODUCTS } from "../src/lib/productCatalog";

const prisma = new PrismaClient();

const BASE_DATE = "2026-01-01";
const BASE_POINT = 1000;

type SnapshotRow = {
  productType: string;
  warehouseName: string | null;
  basePrice: number;
  snapshotAt: Date;
};

function toDateOnly(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function formatDate(d: Date) {
  return d.toISOString().slice(0, 10);
}

async function main() {
  const baseDate = new Date(`${BASE_DATE}T00:00:00`);
  const startDate = toDateOnly(baseDate);
  const today = toDateOnly(new Date());

  const snapshots = (await prisma.marketBasePriceSnapshot.findMany({
    orderBy: [{ snapshotAt: "asc" }],
    select: {
      productType: true,
      warehouseName: true,
      basePrice: true,
      snapshotAt: true,
    },
  })).map((r) => ({
    ...r,
    basePrice: Number(r.basePrice),
  }));

  if (!snapshots.length) {
    console.log("No market_base_price_snapshot rows found.");
    return;
  }

  const basketTypes = (BASE_PRICE_PRODUCTS || [])
    .map((p: any) => String((p as any)?.code || "").trim())
    .filter(Boolean);

  const productTypes = basketTypes.length
    ? basketTypes
    : Array.from(
        new Set(snapshots.map((r) => String(r.productType || "").trim()).filter(Boolean))
      );

  const earliestByKey = new Map<string, SnapshotRow>();
  const baseLatest = new Map<string, SnapshotRow>();
  for (const r of snapshots) {
    const key = `${r.productType}__${String(r.warehouseName || "").trim()}`;
    if (!earliestByKey.has(key)) earliestByKey.set(key, r);
    const d = toDateOnly(r.snapshotAt);
    if (d.getTime() <= startDate.getTime()) baseLatest.set(key, r);
  }

  const baseAvgByProduct = new Map<string, number>();
  for (const pt of productTypes) {
    const prices: number[] = [];
    for (const [key, row] of baseLatest.entries()) {
      if (key.startsWith(`${pt}__`) && Number(row.basePrice) > 0) prices.push(row.basePrice);
    }
    if (prices.length === 0) {
      for (const [key, row] of earliestByKey.entries()) {
        if (key.startsWith(`${pt}__`) && Number(row.basePrice) > 0) prices.push(row.basePrice);
      }
    }
    const avg =
      prices.length > 0 ? prices.reduce((a, b) => a + b, 0) / prices.length : 0;
    baseAvgByProduct.set(pt, avg);
  }

  const baseBasketAvg =
    productTypes.reduce((sum, pt) => sum + (baseAvgByProduct.get(pt) || 0), 0) /
    productTypes.length;

  if (!baseBasketAvg || baseBasketAvg <= 0) {
    console.log("Base basket average is empty. Abort.");
    return;
  }

  const latestByKey = new Map<string, SnapshotRow>();
  for (const r of baseLatest.values()) {
    latestByKey.set(`${r.productType}__${String(r.warehouseName || "").trim()}`, r);
  }
  if (latestByKey.size === 0) {
    for (const r of earliestByKey.values()) {
      latestByKey.set(`${r.productType}__${String(r.warehouseName || "").trim()}`, r);
    }
  }

  let current = new Date(startDate);
  const end = new Date(today);
  let prevPoint: number | null = null;

  while (current.getTime() <= end.getTime()) {
    const dayStart = new Date(current);
    const dayEnd = new Date(current);
    dayEnd.setDate(dayEnd.getDate() + 1);

    const dayRows = snapshots.filter((r) => r.snapshotAt >= dayStart && r.snapshotAt < dayEnd);

    for (const r of dayRows) {
      const key = `${r.productType}__${String(r.warehouseName || "").trim()}`;
      latestByKey.set(key, r);
    }

    let latestAsOf: Date | null = null;
    const avgPriceByProduct: Record<string, number> = {};

    for (const pt of productTypes) {
      const prices: number[] = [];
      for (const [key, row] of latestByKey.entries()) {
        if (!key.startsWith(`${pt}__`)) continue;
        if (Number(row.basePrice) > 0) prices.push(row.basePrice);
        if (!latestAsOf || row.snapshotAt > latestAsOf) latestAsOf = row.snapshotAt;
      }
      const avg =
        prices.length > 0 ? prices.reduce((a, b) => a + b, 0) / prices.length : 0;
      avgPriceByProduct[pt] = avg;
    }

    const basketAvg =
      productTypes.reduce((sum, pt) => sum + (avgPriceByProduct[pt] || 0), 0) /
      productTypes.length;

    const indexPoint = Number((BASE_POINT * (basketAvg / baseBasketAvg)).toFixed(4));
    const indexChange =
      prevPoint != null ? Number((indexPoint - prevPoint).toFixed(4)) : null;
    const indexPct =
      prevPoint != null && prevPoint > 0
        ? Number(((indexChange as number) / prevPoint * 100).toFixed(4))
        : null;

    const basketJson = JSON.stringify(productTypes);
    const avgPriceJson = JSON.stringify(avgPriceByProduct);

    await prisma.$executeRaw(Prisma.sql`
      INSERT INTO market_index_daily (
        date,
        base_date,
        base_point,
        basket_json,
        avg_price_json,
        index_point,
        index_change,
        index_pct,
        as_of,
        created_at,
        updated_at
      ) VALUES (
        ${dayStart},
        ${startDate},
        ${BASE_POINT},
        ${basketJson},
        ${avgPriceJson},
        ${indexPoint},
        ${indexChange},
        ${indexPct},
        ${latestAsOf},
        NOW(),
        NOW()
      )
      ON DUPLICATE KEY UPDATE
        base_date = VALUES(base_date),
        base_point = VALUES(base_point),
        basket_json = VALUES(basket_json),
        avg_price_json = VALUES(avg_price_json),
        index_point = VALUES(index_point),
        index_change = VALUES(index_change),
        index_pct = VALUES(index_pct),
        as_of = VALUES(as_of),
        updated_at = NOW();
    `);

    prevPoint = indexPoint;
    current.setDate(current.getDate() + 1);
  }

  console.log(`Backfill done: ${formatDate(startDate)} -> ${formatDate(end)}`);
}

main()
  .catch((e) => {
    console.error("Backfill failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
