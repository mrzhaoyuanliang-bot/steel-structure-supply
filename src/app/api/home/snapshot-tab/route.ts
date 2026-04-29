import { NextRequest, NextResponse } from "next/server";
import { BASE_PRICE_PRODUCTS } from "@/lib/productCatalog";
import { getDB } from "@/lib/db";
import { loadHomePriceRows } from "@/lib/homeInitialData";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type DbQueryResult = [unknown[], unknown];
type DbLike = {
  query: (sql: string, params: unknown[]) => Promise<DbQueryResult>;
};

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const code = String(searchParams.get("code") || "").trim();
    const allowedCodes = new Set(
      (BASE_PRICE_PRODUCTS || []).map((item) => String(item.code || "").trim()).filter(Boolean)
    );

    if (!code || !allowedCodes.has(code)) {
      return NextResponse.json({ ok: false, msg: "不支持的首页行情品类" }, { status: 400 });
    }

    const db = (await getDB()) as DbLike;
    const priceRows = await loadHomePriceRows(db, {
      productTypes: [code],
      limitPerType: 80,
    });

    return NextResponse.json({ ok: true, code, priceRows });
  } catch (error) {
    console.error("GET /api/home/snapshot-tab error:", error);
    return NextResponse.json(
      { ok: false, msg: error instanceof Error ? error.message : "服务器错误" },
      { status: 500 }
    );
  }
}
