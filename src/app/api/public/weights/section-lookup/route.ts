// src/app/api/public/weights/section-lookup/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function safeText(v: unknown) {
  return String(v || "").trim();
}

type Row = {
  id: number;
  kind: string;
  spec: string;
  alias: string | null;
  kgPerM: number;
};

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const q = safeText(sp.get("q"));
    if (!q) return NextResponse.json({ ok: true, rows: [] });

    const kind = safeText(sp.get("kind")); // angle|channel|h|i（可选）

    const like = `%${q}%`;

    const rows = await prisma.$queryRaw<Row[]>`
      SELECT id, kind, spec, alias, kgPerM
      FROM section_weight_row
      WHERE
        (${kind} = '' OR kind = ${kind})
        AND (spec LIKE ${like} OR alias LIKE ${like})
      ORDER BY kind ASC, spec ASC
      LIMIT 10
    `;

    return NextResponse.json({ ok: true, rows: Array.isArray(rows) ? rows : [] });
  } catch {
    return NextResponse.json({ ok: false, msg: "lookup failed" }, { status: 500 });
  }
}
