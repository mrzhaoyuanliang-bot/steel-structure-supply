// src/app/api/admin/news-basket/source-options/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

type SourceOption = {
  sourceKey: string;
  sourceName: string;
};

function toStr(v: unknown) {
  return String(v ?? "").trim();
}

function normalizeFromBaseRow(row: {
  sourceKey: string | null;
  sourceName: string | null;
  factory: string | null;
}): SourceOption | null {
  const key = toStr(row.sourceKey);
  const name = toStr(row.sourceName) || toStr(row.factory);

  if (key && name) return { sourceKey: key, sourceName: name };
  if (!name) return null;

  return {
    sourceKey: `FACTORY:${name}`,
    sourceName: name,
  };
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const productType = toStr(searchParams.get("productType"));

    if (!productType) {
      return NextResponse.json({ ok: false, error: "缺少 productType" }, { status: 400 });
    }

    const rows = await prisma.productbaseprice.findMany({
      where: { productType },
      select: {
        sourceKey: true,
        sourceName: true,
        factory: true,
      },
      orderBy: { updatedAt: "desc" },
      take: 500,
    });

    const map = new Map<string, SourceOption>();
    for (const row of rows) {
      const normalized = normalizeFromBaseRow(row);
      if (!normalized) continue;
      if (!map.has(normalized.sourceKey)) {
        map.set(normalized.sourceKey, normalized);
      }
    }

    const items = Array.from(map.values()).sort((a, b) =>
      `${a.sourceName}-${a.sourceKey}`.localeCompare(`${b.sourceName}-${b.sourceKey}`, "zh")
    );

    return NextResponse.json({ ok: true, items });
  } catch (error) {
    console.error("GET /api/admin/news-basket/source-options error:", error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "查询失败", items: [] },
      { status: 500 }
    );
  }
}
