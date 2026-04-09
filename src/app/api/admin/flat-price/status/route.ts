// src/app/api/admin/flat-price/status/route.ts
import { NextRequest, NextResponse } from "next/server";
import { toBusinessIsoString } from "@/lib/date";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const productType = String(url.searchParams.get("productType") || "").trim();
    if (!productType) {
      return NextResponse.json({ ok: false, msg: "缺少 productType" }, { status: 400 });
    }

    const row = await prisma.productpriceflat.findFirst({
      where: { productType },
      orderBy: { updatedAt: "desc" },
      select: { updatedAt: true },
    });

    const count = await prisma.productpriceflat.count({ where: { productType } });

    return NextResponse.json({
      ok: true,
      productType,
      updatedAt: toBusinessIsoString(row?.updatedAt),
      count,
    });
  } catch (error) {
    console.error("❌ GET /api/admin/flat-price/status 错误:", error);
    return NextResponse.json({ ok: false, msg: "查询失败" }, { status: 500 });
  }
}
