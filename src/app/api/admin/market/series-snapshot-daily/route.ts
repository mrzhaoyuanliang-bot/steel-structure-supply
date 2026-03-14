import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { normalizeSpecText, normalizeWarehouseName } from "@/lib/news-basket";

export const runtime = "nodejs";

type BasketRow = {
  id: number;
  productType: string;
  specText: string;
  warehouseName: string;
  sourceKey: string | null;
  sourceName: string | null;
};

type FlatRow = {
  spec: string;
  thickness: string | null;
  warehouseName: string | null;
  sourceKey: string | null;
  sourceName: string | null;
  priceTax: number;
  priceNet: number | null;
  updatedAt: Date | null;
};

const DAY_END_HOUR = 18;
const DAY_END_MIN = 0;

function getSecret(req: NextRequest) {
  return req.headers.get("x-cron-secret") || "";
}

function pad2(n: number) {
  return n < 10 ? `0${n}` : `${n}`;
}

function toDayString(d: Date) {
  const y = d.getFullYear();
  const m = pad2(d.getMonth() + 1);
  const day = pad2(d.getDate());
  return `${y}-${m}-${day}`;
}

function makeDayEndSnapshotAt(dayStr: string) {
  return new Date(`${dayStr}T${pad2(DAY_END_HOUR)}:${pad2(DAY_END_MIN)}:00`);
}

function composeSpec(spec: string, thickness: string | null) {
  const left = normalizeSpecText(spec);
  const right = normalizeSpecText(thickness || "");
  if (!left) return "";
  if (!right) return left;
  const suffix = `×${right}`;
  return left.endsWith(suffix) ? left : `${left}×${right}`;
}

function toNum(v: unknown, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

async function findLatestPrice(item: BasketRow): Promise<FlatRow | null> {
  const productType = String(item.productType || "").trim();
  const specText = normalizeSpecText(item.specText);
  const warehouseName = normalizeWarehouseName(item.warehouseName);
  const sourceKey = String(item.sourceKey || "").trim();

  if (!productType || !specText || !warehouseName) return null;

  const candidates = await prisma.$queryRaw<FlatRow[]>(Prisma.sql`
    SELECT spec, thickness, warehouseName, sourceKey, sourceName, priceTax, priceNet, updatedAt
    FROM product_price_flat
    WHERE productType = ${productType}
      AND TRIM(warehouseName) = TRIM(${warehouseName})
    ORDER BY updatedAt DESC
    LIMIT 800
  `);

  const exactBySource = (candidates || []).find((row) => {
    if (!sourceKey) return false;
    return (
      composeSpec(String(row.spec || ""), row.thickness) === specText &&
      String(row.sourceKey || "").trim() === sourceKey
    );
  });
  if (exactBySource) return exactBySource;

  const exact = (candidates || []).find(
    (row) => composeSpec(String(row.spec || ""), row.thickness) === specText
  );
  return exact || null;
}

export async function POST(req: NextRequest) {
  try {
    const expect = process.env.CRON_SECRET || "";
    if (!expect) {
      return NextResponse.json({ ok: false, error: "CRON_SECRET 未配置" }, { status: 500 });
    }
    if (getSecret(req) !== expect) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const dayParam = (searchParams.get("day") || "").trim();
    const dayStr = dayParam || toDayString(new Date());
    const snapshotAt = makeDayEndSnapshotAt(dayStr);

    const basket = await prisma.$queryRaw<BasketRow[]>(Prisma.sql`
      SELECT id, productType, specText, warehouseName, sourceKey, sourceName
      FROM news_price_basket
      WHERE enabled = 1
        AND use_for_market = 1
      ORDER BY sortOrder ASC, id ASC
      LIMIT 1000
    `);

    if (!basket.length) {
      return NextResponse.json({
        ok: true,
        day: dayStr,
        snapshotAt,
        count: 0,
        note: "没有启用的市场走势图篮子项",
      });
    }

    let matched = 0;
    let written = 0;
    const skipped: Array<{ basketId: number; reason: string }> = [];

    await prisma.$transaction(async (tx) => {
      for (const item of basket) {
        const found = await findLatestPrice(item);
        if (!found || toNum(found.priceTax, 0) <= 0) {
          skipped.push({ basketId: Number(item.id), reason: "未匹配到销售价格" });
          continue;
        }

        matched += 1;
        const basketId = Number(item.id);
        const productType = String(item.productType || "").trim();
        const specText = normalizeSpecText(item.specText);
        const warehouseName = normalizeWarehouseName(item.warehouseName);
        const sourceKey = String(item.sourceKey || found.sourceKey || "").trim();
        const sourceName = String(item.sourceName || found.sourceName || "").trim();
        const sourceUpdatedAt = found.updatedAt ? new Date(found.updatedAt) : null;

        const res = await tx.$executeRaw(
          Prisma.sql`
            INSERT INTO market_price_series_snapshot (
              snapshotAt,
              basket_id,
              productType,
              spec_text,
              source_type,
              source_key,
              source_name,
              warehouse_name,
              price_tax,
              price_net,
              currency,
              source_updated_at,
              created_at
            ) VALUES (
              ${snapshotAt},
              ${basketId},
              ${productType},
              ${specText},
              ${"FACTORY"},
              ${sourceKey || null},
              ${sourceName || null},
              ${warehouseName},
              ${toNum(found.priceTax, 0)},
              ${found.priceNet != null ? toNum(found.priceNet, 0) : null},
              ${"CNY"},
              ${sourceUpdatedAt},
              NOW()
            )
            ON DUPLICATE KEY UPDATE
              price_tax = VALUES(price_tax),
              price_net = VALUES(price_net),
              source_key = VALUES(source_key),
              source_name = VALUES(source_name),
              source_updated_at = VALUES(source_updated_at)
          `
        );

        written += Number(res || 0);
      }
    });

    return NextResponse.json({
      ok: true,
      day: dayStr,
      snapshotAt,
      basketCount: basket.length,
      matched,
      written,
      skipped,
      msg: "市场走势图快照写入完成",
    });
  } catch (error) {
    console.error("series-snapshot-daily POST error:", error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "服务器错误" },
      { status: 500 }
    );
  }
}
