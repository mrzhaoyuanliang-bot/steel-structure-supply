// /Users/zhaoyuanliang/www/gangxintong-frontend-server-2026-01-18 5/src/app/api/admin/market/snapshot-daily/route.ts
// =====================================================
// ✅ 日终快照生成 API（给 cron 调用）
// - 从 product_base_price（你后台录入的基础价）读取“最新价格”
// - 写入 market_base_price_snapshot（用于右侧栏涨跌/指数）
// - 用“固定日终时间点 snapshotAt”确保同一天重复执行也不会产生多条（可覆盖）
// =====================================================

import { NextRequest, NextResponse } from "next/server";
import { rebuildMarketBaseSnapshotsForDate } from "@/lib/pricing/basePricePublish";

export const runtime = "nodejs";

// ✅ 日终时间（建议 18:00 或 17:30，看你业务）
// 这个点越固定，快照越稳定；同一天重复跑也会覆盖同一条
const DAY_END_HOUR = 18;
const DAY_END_MIN = 0;

// 统一从请求头读取 secret（cron 专用）
function getSecret(req: NextRequest) {
  return req.headers.get("x-cron-secret") || "";
}

function pad2(n: number) {
  return n < 10 ? `0${n}` : `${n}`;
}

// 把 Date 转成 YYYY-MM-DD（按服务器本地时区）
// 你服务器一般是 +08:00（如果不是，就把服务器时区设置成 Asia/Shanghai）
function toDayString(d: Date) {
  const y = d.getFullYear();
  const m = pad2(d.getMonth() + 1);
  const day = pad2(d.getDate());
  return `${y}-${m}-${day}`;
}

// 生成“某一天”的固定日终时间点 snapshotAt（本地时区）
function makeDayEndSnapshotAt(dayStr: string) {
  // dayStr: "2025-12-25"
  // 这里用本地时间构造：new Date("YYYY-MM-DDTHH:mm:ss") 会按本地时区解析（Node 环境）
  return new Date(`${dayStr}T${pad2(DAY_END_HOUR)}:${pad2(DAY_END_MIN)}:00`);
}

export async function POST(req: NextRequest) {
  try {
    // ===== 0) 权限校验（上线必须做）=====
    const expect = process.env.CRON_SECRET || "";
    if (!expect) {
      return NextResponse.json({ ok: false, error: "CRON_SECRET 未配置" }, { status: 500 });
    }
    const got = getSecret(req);
    if (got !== expect) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    // ===== 1) 支持手动指定 day（方便补历史/回填）=====
    // POST /api/admin/market/snapshot-daily?day=2025-12-25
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
      day: dayStr,
      snapshotAt,
      rows: result.count,
      affected: result.count,
      msg: "日终快照写入完成",
    });
  } catch (err) {
    console.error("snapshot-daily POST error:", err);
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "服务器错误" },
      { status: 500 }
    );
  }
}
