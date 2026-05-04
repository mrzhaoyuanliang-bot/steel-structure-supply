import { NextResponse } from "next/server";
import { PRODUCT_CATALOG } from "@/lib/productCatalog";
import { readUnifiedSnapshotRows } from "@/lib/pricing/snapshotReader";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type PricedProductTag = {
  label: string;
  type: string;
};

export async function GET() {
  try {
    const candidates = PRODUCT_CATALOG.filter((item) => !item.isProject);

    const checks = await Promise.all(
      candidates.map(async (item) => {
        try {
          const rows = await readUnifiedSnapshotRows(item.code, {
            takeRaw: 20,
            takeFinal: 1,
            dropInvalidPrice: true,
          });
          return rows.length > 0
            ? ({ label: item.label, type: item.code } as PricedProductTag)
            : null;
        } catch {
          return null;
        }
      })
    );

    return NextResponse.json({
      ok: true,
      items: checks.filter((item): item is PricedProductTag => item != null),
    });
  } catch (error) {
    console.error("GET /api/home/priced-product-tags error:", error);
    return NextResponse.json(
      { ok: false, items: [], msg: "获取首页价格品种失败" },
      { status: 500 }
    );
  }
}
