// src/app/api/admin/market/snapshot-daily/route.ts
// =====================================================
// ✅ 日终快照生成 API（给 cron 调用）
// - 从 product_base_price（你后台录入的基础价）读取“最新价格”
// - 写入 market_base_price_snapshot（用于右侧栏涨跌/指数）
// - 用“固定日终时间点 snapshotAt”确保同一天重复执行也不会产生多条（可覆盖）
// =====================================================

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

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

const toStringSafe = (value: unknown, fallback = "") =>
  typeof value === "string" ? value : value == null ? fallback : String(value);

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

    // ===== 2) 从 product_base_price 取“当前最新基础价”=====
    // 口径：你说“几天不更新=默认昨天就是今天”，所以这里取“每个品种/仓库当前最新值”
    // 这些值会在日终被固化进 snapshot 表
    //
    // ✅ warehouseName 允许为空的话，你需要在后台强制填仓库名（建议必须填）
    const baseRows = (await prisma.$queryRawUnsafe(`
      SELECT
        productType,
        COALESCE(warehouseName, factory, '默认仓') AS warehouseName,
        basePrice,
        COALESCE(sourceKey, factory, '默认来源') AS sourceKey,
        COALESCE(sourceName, factory, '默认来源') AS sourceName
      FROM product_base_price
      WHERE productType IN ('strip_hot','strip_galvanized','coil_galvanized','coil_color')
    `)) as Array<{
      productType: string;
      warehouseName: string;
      basePrice: unknown;
      sourceKey: string;
      sourceName: string;
      factory?: unknown;
    }>;

    const profileRows = (await prisma.$queryRawUnsafe(`
      SELECT
        productType,
        COALESCE(warehouseName, '默认仓') AS warehouseName,
        MIN(priceTax) AS basePrice,
        COALESCE(sourceKey, '默认来源') AS sourceKey,
        COALESCE(sourceName, '默认来源') AS sourceName
      FROM product_price_flat
      WHERE productType IN ('c_steel','z_steel')
        AND priceTax > 0
      GROUP BY productType, COALESCE(warehouseName, '默认仓'), COALESCE(sourceKey, '默认来源'), COALESCE(sourceName, '默认来源')
    `)) as Array<{
      productType: string;
      warehouseName: string;
      basePrice: unknown;
      sourceKey: string;
      sourceName: string;
      factory?: unknown;
    }>;

    const snapshotRows = [...baseRows, ...profileRows];

    if (!snapshotRows.length) {
      return NextResponse.json({
        ok: true,
        day: dayStr,
        snapshotAt,
        count: 0,
        note: "没有可快照的市场价格数据",
      });
    }

    // ===== 3) 写入 market_base_price_snapshot（覆盖同一天同仓同品种）=====
    // ⚠️ 这里用 SQL UPSERT，避免 Prisma client 没生成 model 导致 ts 报错
    //
    // ✅ 关键前提：market_base_price_snapshot 表需要一个唯一键：
    // UNIQUE KEY (snapshotAt, productType, warehouseName)
    //
    // 如果你现在没有这个唯一键，我下面会给你建表/加索引的 SQL
    let affected = 0;

    // 定义基础价格行类型
    interface BasePriceRowWithSource {
      productType: string;
      warehouseName: string;
      basePrice: unknown;
      sourceKey: string;
      sourceName: string;
      factory: string;
    }

    await prisma.$transaction(async (tx) => {
      for (const r of snapshotRows) {
        const baseRow: BasePriceRowWithSource = r as BasePriceRowWithSource;
        const pt = toStringSafe(baseRow.productType);
        const wh = toStringSafe(baseRow.warehouseName);
        const price = Number(baseRow.basePrice);
        const sourceKey = toStringSafe(baseRow.sourceKey || baseRow.factory);
        const sourceName = toStringSafe(baseRow.sourceName || baseRow.factory);

        const res = await tx.$executeRawUnsafe(
          `
          INSERT INTO market_base_price_snapshot (
            snapshotAt, productType, warehouseName, basePrice,
            sourceType, sourceKey, sourceName, includeTax, currency
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE
            basePrice = VALUES(basePrice),
            sourceType = VALUES('FACTORY'),
            sourceKey = VALUES(sourceKey || ''),
            sourceName = VALUES(sourceName || '')
          `,
          snapshotAt,
          pt,
          wh,
          price,
          "FACTORY",
          sourceKey,
          sourceName,
          1,
          "CNY"
        );

        // $executeRawUnsafe 返回受影响行数（不同驱动会有差异，这里当作统计参考）
        affected += Number(res || 0);
      }
    });

    return NextResponse.json({
      ok: true,
      day: dayStr,
      snapshotAt,
      rows: snapshotRows.length,
      affected,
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
