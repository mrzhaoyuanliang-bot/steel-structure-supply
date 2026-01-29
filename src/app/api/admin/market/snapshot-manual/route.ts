// src/app/api/admin/market/snapshot-manual/route.ts
// =====================================================
// ✅ 管理员手动触发快照更新（无需secret）
// 从 product_base_price（你后台录入的基础价）读取"最新价格"
// 写入 market_base_price_snapshot（用于右侧栏涨跌/指数）
// =====================================================

import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

// 复制必要类型和常量
type BasketItem = { code: string; name: string };
const BASKET: BasketItem[] = [
  { code: "strip_hot", name: "热轧带钢" },
  { code: "strip_galvanized", name: "镀锌带钢" },
  { code: "coil_galvanized", name: "镀锌卷板" },
  { code: "coil_color", name: "彩涂卷" },
];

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
    const productTypes = BASKET.map((x) => x.code);

    // 从 product_base_price 取"当前最新基础价"
    const baseRows = (await prisma.$queryRawUnsafe(`
      SELECT
        productType,
        COALESCE(warehouseName, factory, '默认仓') AS warehouseName,
        basePrice,
        sourceType,
        COALESCE(sourceKey, factory) AS sourceKey,
        COALESCE(sourceName, factory) AS sourceName,
        factory
      FROM product_base_price
      WHERE productType IN (${productTypes.map((t) => `'${t}'`).join(",")})
      ORDER BY productType, sourceKey, warehouseName, updatedAt DESC
    `)) as Array<{
      productType: string;
      warehouseName: string;
      basePrice: number;
      sourceType: string;
      sourceKey: string;
      sourceName: string;
      factory: string | null;
    }>;

    // 按品类+来源+仓库去重（取最新）
    const uniqueMap = new Map<
      string,
      {
        productType: string;
        warehouseName: string;
        basePrice: number;
        sourceType: string;
        sourceKey: string;
        sourceName: string;
        factory: string | null;
      }
    >();
    for (const row of baseRows) {
      const key = `${row.productType}_${row.sourceKey || "NULL"}_${row.warehouseName}`;
      if (!uniqueMap.has(key)) {
        uniqueMap.set(key, row);
      }
    }

    const uniqueRows = Array.from(uniqueMap.values());

    if (uniqueRows.length === 0) {
      return NextResponse.json({
        ok: true,
        message: "无基础价数据，快照未更新",
        processed: 0,
      });
    }

    // 写入 market_base_price_snapshot
    await prisma.$executeRaw`
      INSERT INTO market_base_price_snapshot (
        snapshotAt, productType, warehouseName, basePrice,
        sourceType, sourceKey, sourceName, includeTax, currency
      ) VALUES ${Prisma.join(
        uniqueRows.map(
          (row) => Prisma.sql`(
            ${snapshotAt}, ${row.productType}, ${row.warehouseName}, ${row.basePrice},
            ${row.sourceType}, ${row.sourceKey}, ${row.sourceName || row.factory || "未知来源"}, 1, 'CNY'
          )`
        )
      )}
      ON DUPLICATE KEY UPDATE
        basePrice = VALUES(basePrice),
        sourceType = VALUES(sourceType),
        sourceKey = VALUES(sourceKey),
        sourceName = VALUES(sourceName)
    `;

    return NextResponse.json({
      ok: true,
      message: `快照更新成功，处理了 ${uniqueRows.length} 条记录`,
      processed: uniqueRows.length,
      snapshotAt,
      day: dayStr,
    });
  } catch (err: any) {
    console.error("Manual snapshot generation error:", err);
    const error = err as Error;
    return NextResponse.json(
      {
        ok: false,
        error: (error as any).message || "服务器错误",
      },
      { status: 500 }
    );
  }
}
