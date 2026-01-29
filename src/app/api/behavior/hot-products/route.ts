import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const topProducts = await prisma.$queryRawUnsafe<
      Array<{
        productId: number;
        productName: string;
        specification: string;
        views: number;
        favs: number;
        calls: number;
        last_viewed: string;
      }>
    >(`
      SELECT 
        productId,
        productName,
        specification,
        SUM(CASE WHEN behavior='view' THEN count ELSE 0 END) AS views,
        SUM(CASE WHEN behavior LIKE 'fav%' THEN count ELSE 0 END) AS favs,
        SUM(CASE WHEN behavior='call' THEN count ELSE 0 END) AS calls,
        SUM(CASE WHEN behavior='wechat' THEN count ELSE 0 END) AS wechats
      FROM behavior_daily_stats
      WHERE productId > 0
        AND date >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)
      GROUP BY productId
      ORDER BY views DESC
      LIMIT 10;
    `);

    return NextResponse.json({ ok: true, data: topProducts });
  } catch (err) {
    console.error("❌ 热门产品排行出错：", err);
    return NextResponse.json({ ok: false, error: "查询失败" }, { status: 500 });
  }
}
