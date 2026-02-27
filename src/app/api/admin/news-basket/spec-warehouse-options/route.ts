// src/app/api/admin/news-basket/spec-warehouse-options/route.ts
import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { normalizeSpecText, normalizeWarehouseName } from "@/lib/news-basket";
import { getCatalogItem } from "@/lib/productCatalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

type PairRow = {
  spec: string;
  thickness: string | null;
  warehouseName: string;
  latestAt: Date;
};

function toStr(v: unknown) {
  return String(v ?? "").trim();
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const productType = toStr(searchParams.get("productType"));

    if (!productType) {
      return NextResponse.json({ ok: false, error: "缺少 productType" }, { status: 400 });
    }

    const rows = await prisma.$queryRaw<PairRow[]>(Prisma.sql`
      SELECT
        spec,
        thickness,
        warehouseName,
        MAX(updatedAt) AS latestAt
      FROM product_price_flat
      WHERE productType = ${productType}
        AND spec IS NOT NULL
        AND TRIM(spec) <> ''
        AND warehouseName IS NOT NULL
        AND TRIM(warehouseName) <> ''
      GROUP BY spec, thickness, warehouseName
      ORDER BY latestAt DESC
      LIMIT 3000
    `);

    const pairsRaw = (rows || [])
      .map((r) => ({
        specText: normalizeSpecText(r.spec),
        thickness: toStr(r.thickness),
        warehouseName: normalizeWarehouseName(r.warehouseName),
      }))
      .filter((x) => x.specText && x.warehouseName);

    const dedup = new Set<string>();
    const pairs = pairsRaw.filter((x) => {
      const key = `${x.specText}|${x.thickness}|${x.warehouseName}`;
      if (dedup.has(key)) return false;
      dedup.add(key);
      return true;
    });

    const catalog = getCatalogItem(productType);
    const specOptions = Array.from(
      new Set(
        (
          catalog?.parseStrategy === "MODEL_THICKNESS"
            ? catalog?.modelList || []
            : catalog?.widthList?.map((n) => String(n)) || []
        )
          .map((x) => String(x || "").trim())
          .filter(Boolean)
      )
    );
    const thicknessOptions = Array.from(
      new Set(
        (catalog?.thicknessList || [])
          .map((x) => String(x ?? "").trim())
          .filter(Boolean)
      )
    );

    return NextResponse.json({
      ok: true,
      items: pairs,
      catalog: { specOptions, thicknessOptions },
    });
  } catch (error) {
    console.error("GET /api/admin/news-basket/spec-warehouse-options error:", error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "查询失败", items: [] },
      { status: 500 }
    );
  }
}
