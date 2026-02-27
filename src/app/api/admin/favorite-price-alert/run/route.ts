// src/app/api/admin/favorite-price-alert/run/route.ts
import { NextResponse } from "next/server";
import { runFavoritePriceAlert } from "@/lib/sales/favoritePriceAlert";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const result = await runFavoritePriceAlert();
    return NextResponse.json({ ok: true, data: result });
  } catch (error) {
    console.error("favorite price alert run error:", error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "服务器错误" },
      { status: 500 }
    );
  }
}
