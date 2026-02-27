import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const last7days = await prisma.$queryRawUnsafe<
      Array<{
        date: string;
        viewCount: number;
        favCount: number;
        callCount: number;
        wechatCount: number;
        avgStayTime: number;
      }>
    >(`
      SELECT 
        date as date,
        SUM(CASE WHEN behavior='view' THEN count ELSE 0 END) AS viewCount,
        SUM(CASE WHEN behavior LIKE 'fav%' THEN count ELSE 0 END) AS favCount,
        SUM(CASE WHEN behavior='call' THEN count ELSE 0 END) AS callCount,
        SUM(CASE WHEN behavior='wechat' THEN count ELSE 0 END) AS wechatCount,
        ROUND(
          SUM(CASE WHEN behavior='view_time' THEN totalDuration ELSE 0 END) /
          NULLIF(SUM(CASE WHEN behavior='view_time' THEN count ELSE 0 END), 0),
          2
        ) AS avgStayTime
      FROM behavior_daily_stats
      WHERE date >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)
      GROUP BY date
      ORDER BY date ASC;
    `);

    return NextResponse.json({ ok: true, data: last7days });
  } catch (err) {
    console.error("❌ 行为趋势 API 错误：", err);
    return NextResponse.json({ ok: false, error: "查询失败" }, { status: 500 });
  }
}
