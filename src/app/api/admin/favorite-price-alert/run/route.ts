// src/app/api/admin/favorite-price-alert/run/route.ts
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  return NextResponse.json({
    ok: false,
    disabled: true,
    msg: "收藏价格短信推送已关闭",
  });
}
