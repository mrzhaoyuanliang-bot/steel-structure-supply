// src/app/api/admin/flat-price/sync/route.ts
import { NextRequest, NextResponse } from "next/server";
import { readUnifiedSnapshotRows } from "@/lib/pricing/snapshotReader";
import { upsertFlatPrices } from "@/lib/pricing/flatPrice";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => null)) as { productType?: string } | null;
    const productType = String(body?.productType || "").trim();
    if (!productType) {
      return NextResponse.json({ ok: false, msg: "缺少 productType" }, { status: 400 });
    }

    const rows = await readUnifiedSnapshotRows(productType, {
      takeRaw: 120,
      takeFinal: 3000,
      dropInvalidPrice: true,
      includeWarehouseVariants: true,
      includeSourceVariants: true,
    });

    const out = await upsertFlatPrices(productType, rows);
    return NextResponse.json({
      ok: true,
      count: out.count,
      productType,
      updatedAt: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error("❌ POST /api/admin/flat-price/sync 错误:", error);
    return NextResponse.json({ ok: false, msg: "同步失败" }, { status: 500 });
  }
}
