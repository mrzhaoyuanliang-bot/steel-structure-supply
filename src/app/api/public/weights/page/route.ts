// src/app/api/public/weights/page/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function safeText(v: unknown) {
  return String(v || "").trim();
}

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const slug = safeText(sp.get("slug"));
    if (!slug) return NextResponse.json({ ok: false, msg: "missing slug" }, { status: 400 });

    const rows: unknown[] = await prisma.$queryRaw`
      SELECT id, slug, title, summary, contentMd, configJson, updatedAt, createdAt
      FROM weight_formula_page
      WHERE slug = ${slug}
      LIMIT 1
    `;
    const page = Array.isArray(rows) ? rows[0] : null;
    if (!page) return NextResponse.json({ ok: false, msg: "not found" }, { status: 404 });

    // 可选映射：用于展示“适用产品”
    const maps: unknown[] = await prisma.$queryRaw`
      SELECT productCode, displayUnit, defaultLenM
      FROM product_weight_mapping
      WHERE pageSlug = ${slug}
      ORDER BY productCode ASC
      LIMIT 200
    `;

    return NextResponse.json({ ok: true, page, mappings: Array.isArray(maps) ? maps : [] });
  } catch (e: unknown) {
    return NextResponse.json(
      { ok: false, msg: e instanceof Error ? String(e.message) : "page failed" },
      { status: 500 }
    );
  }
}
