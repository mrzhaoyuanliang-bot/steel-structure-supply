import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// 最近 7 天趋势统计（按 productId）
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const productId = Number(searchParams.get("id"));

    if (!productId) {
      return NextResponse.json({ ok: false, error: "缺少产品 ID" });
    }

    // 查询 7 天数据
    const last7 = await prisma.$queryRawUnsafe(`
      SELECT 
        date AS date,
        SUM(CASE WHEN behavior = 'view' THEN count ELSE 0 END) AS viewCount,
        SUM(CASE WHEN behavior = 'favorite' THEN count ELSE 0 END) AS favCount,
        SUM(CASE WHEN behavior = 'call' THEN count ELSE 0 END) AS callCount,
        SUM(CASE WHEN behavior = 'wechat' THEN count ELSE 0 END) AS wechatCount
      FROM behavior_daily_stats
      WHERE productId = ${productId}
        AND date >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)
      GROUP BY date
      ORDER BY date ASC
    `);

    return NextResponse.json({
      ok: true,
      data: last7,
    });
  } catch (err) {
    console.error("❌ 获取产品趋势失败：", err);
    return NextResponse.json({ ok: false, error: "趋势查询失败" });
  }
}
