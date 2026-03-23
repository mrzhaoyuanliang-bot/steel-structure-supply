// /Users/zhaoyuanliang/www/gangxintong-frontend-server-2026-01-18 5/src/app/api/admin/market/snapshot-manual/route.ts
// =====================================================
// ✅ 管理员手动触发快照更新（无需secret）
// 从 product_base_price（你后台录入的基础价）读取"最新价格"
// 写入 market_base_price_snapshot（用于右侧栏涨跌/指数）
// =====================================================

import { NextRequest, NextResponse } from "next/server";
import { rebuildMarketBaseSnapshotsForDate } from "@/lib/pricing/basePricePublish";

export const runtime = "nodejs";

const DAY_END_HOUR = 18;

function pad2(n: number) {
  return n < 10 ? `0${n}` : `${n}`;
}

function toDayString(d: Date) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function makeDayEndSnapshotAt(dayStr: string) {
  // ✅ 北京时间 18:00:00（服务器按 UTC 存）
  const utcStr = `${dayStr}T${DAY_END_HOUR - 8}:00:00.000Z`;
  return new Date(utcStr);
}

export async function POST(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const dayParam = (searchParams.get("day") || "").trim();
    const todayStr = toDayString(new Date());
    const dayStr = dayParam || todayStr;

    const snapshotAt = makeDayEndSnapshotAt(dayStr);

    const productTypes = [
      "strip_hot",
      "strip_galvanized",
      "coil_galvanized",
      "coil_color",
      "c_steel",
      "z_steel",
    ];
    const result = await rebuildMarketBaseSnapshotsForDate(productTypes, snapshotAt);

    return NextResponse.json({
      ok: true,
      message: `快照更新成功，处理了 ${result.count} 条记录`,
      processed: result.count,
      snapshotAt,
      day: dayStr,
    });
  } catch (err) {
    console.error("Manual snapshot generation error:", err);
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "服务器错误",
      },
      { status: 500 }
    );
  }
}
