// src/app/api/admin/sales-quote/route.ts
import { NextResponse } from "next/server";
import { buildQuote } from "@/lib/sales/quoteEngine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const result = await buildQuote({
      productName: String(body.productName || ""),
      productSpec: body.productSpec || null,
      material: body.material || null,
      productType: body.productType || null,
    });
    return NextResponse.json({ ok: true, data: result });
  } catch (error) {
    console.error("sales-quote error:", error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "服务器错误" },
      { status: 500 }
    );
  }
}
