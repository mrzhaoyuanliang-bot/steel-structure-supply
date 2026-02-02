// src/app/api/public/weights/list/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows: unknown[] = await prisma.$queryRaw`
      SELECT id, slug, title, summary, updatedAt, createdAt
      FROM weight_formula_page
      ORDER BY updatedAt DESC, id DESC
      LIMIT 200
    `;
    return NextResponse.json({ ok: true, rows: Array.isArray(rows) ? rows : [] });
  } catch (e: unknown) {
    return NextResponse.json(
      { ok: false, msg: e instanceof Error ? String(e.message) : "list failed" },
      { status: 500 }
    );
  }
}
