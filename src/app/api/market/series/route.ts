import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RangeKey = "7d" | "30d" | "90d";

const PRODUCT_TYPE_TO_KEY: Record<string, string> = {
  strip_hot: "hot-strip",
  strip_galvanized: "galvanized-strip",
  coil_galvanized: "galvanized-coil",
  coil_color: "color-coil",
  c_steel: "c-steel",
  z_steel: "z-steel",
};

const KEY_TO_PRODUCT_TYPE = Object.fromEntries(
  Object.entries(PRODUCT_TYPE_TO_KEY).map(([productType, key]) => [key, productType])
);

type SeriesRow = {
  day: Date | string;
  avgPriceTax: number;
  latestSnapshotAt: Date | string;
};

function toRangeDays(range: string): number {
  if (range === "7d") return 7;
  if (range === "90d") return 90;
  return 30;
}

function toNum(v: unknown, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function formatDayLabel(date: Date, range: RangeKey) {
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  if (range === "90d") return `${m}/${d}`;
  return `${m}-${d}`;
}

function toDate(value: Date | string) {
  return value instanceof Date ? value : new Date(value);
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const commodityKey = String(searchParams.get("commodityKey") || "").trim();
    const range = String(searchParams.get("range") || "30d").trim() as RangeKey;

    const productType = KEY_TO_PRODUCT_TYPE[commodityKey];
    if (!productType) {
      return NextResponse.json({ ok: false, msg: "暂不支持该品种真实走势" }, { status: 400 });
    }

    const days = toRangeDays(range);
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - (days - 1));

    const rows = await prisma.$queryRaw<SeriesRow[]>(Prisma.sql`
      SELECT
        DATE(snapshotAt) AS day,
        ROUND(AVG(price_tax), 2) AS avgPriceTax,
        MAX(snapshotAt) AS latestSnapshotAt
      FROM market_price_series_snapshot
      WHERE productType = ${productType}
        AND snapshotAt >= ${start}
      GROUP BY DATE(snapshotAt)
      ORDER BY DATE(snapshotAt) ASC
    `);

    const points = (rows || []).map((row) => {
      const day = toDate(row.day);
      return {
        date: day.toISOString().slice(0, 10),
        label: formatDayLabel(day, range),
        value: toNum(row.avgPriceTax, 0),
      };
    });

    return NextResponse.json({
      ok: true,
      commodityKey,
      productType,
      range,
      points,
      latestAt: rows.length ? toDate(rows[rows.length - 1].latestSnapshotAt).toISOString() : null,
    });
  } catch (error) {
    console.error("GET /api/market/series error:", error);
    return NextResponse.json(
      { ok: false, msg: error instanceof Error ? error.message : "服务器错误" },
      { status: 500 }
    );
  }
}
