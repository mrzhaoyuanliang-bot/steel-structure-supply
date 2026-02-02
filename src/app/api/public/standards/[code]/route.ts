// src/app/api/public/standards/[slug]/route.ts
import { NextResponse } from "next/server";
import { getDB } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;
    const db = await getDB();
    const [rows] = await db.query(
      `SELECT id, code, slug, title, summary, content, category, createdAt, updatedAt
       FROM product_standard
       WHERE slug = ?
       LIMIT 1`,
      [slug]
    );
    const list = Array.isArray(rows) ? rows : [];
    const row = list[0] || null;
    if (!row) return NextResponse.json({ ok: false, msg: "not found" }, { status: 404 });
    return NextResponse.json({ ok: true, row });
  } catch (e: unknown) {
    return NextResponse.json(
      { ok: false, msg: e instanceof Error ? e.message : "error" },
      { status: 500 }
    );
  }
}
