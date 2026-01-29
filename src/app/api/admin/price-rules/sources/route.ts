// src/app/api/admin/price-rules/sources/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

function toStr(v: any) {
  return (v ? String(v) : "").toString().trim() as any;
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const productType = toStr(searchParams.get("productType"));

    if (!productType) return NextResponse.json({ ok: false, msg: "缺少 productType" });

    // ✅ 直接从规则库里抽取已有来源名（不建厂家表）
    const rows = await prisma.productpricerule.findMany({
      where: {
        productType,
        sourceName: { not: null },
        NOT: { sourceName: "" },
      },
      select: { sourceName: true },
      orderBy: { sourceName: "asc" },
    });

    const set = new Set<string>();
    for (const r of rows) {
      const s = toStr(r.sourceName);
      if (s) set.add(s);
    }

    return NextResponse.json({ ok: true, items: Array.from(set.values()) });
  } catch (err) {
    console.error("❌ GET /api/admin/price-rules/sources 错误:", err);
    return NextResponse.json({ ok: false, items: [] });
  }
}
