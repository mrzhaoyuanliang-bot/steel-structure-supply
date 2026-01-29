import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const productId = Number(searchParams.get("id"));
    const days = Number(searchParams.get("days") || "7"); // ⭐ 新增：支持 7 / 30 / 0(全部)

    if (!productId) {
      return NextResponse.json({ ok: false, error: "缺少产品 ID" });
    }

    /* ======================================
     * 1) 行为日志（按 period 过滤）
     * ====================================== */
    let dateFilter: Record<string, unknown> = {};

    if (days > 0) {
      const from = new Date();
      from.setHours(0, 0, 0, 0);
      from.setDate(from.getDate() - days);
      dateFilter = { gte: from };
    }

    const summaryRows = await prisma.behavior_daily_stats.findMany({
      where: {
        productId,
        behavior: { in: ["view_time", "favorite", "call", "wechat"] },
        ...(days > 0 ? { date: dateFilter } : {}),
      },
      orderBy: { date: "asc" },
    });

    const countMap: Record<string, number> = {
      view_time: 0,
      favorite: 0,
      call: 0,
      wechat: 0,
    };
    let totalDuration = 0;
    let totalDurationCount = 0;

    for (const r of summaryRows) {
      const b = String((r as any).behavior || "");
      const c = Number((r as any).count || 0);
      if (b in countMap) countMap[b] += c;
      if (b === "view_time") {
        totalDuration += Number((r as any).totalDuration || 0);
        totalDurationCount += c;
      }
    }

    const viewCount = countMap.view_time;
    const favCount = countMap.favorite;
    const callCount = countMap.call;
    const wechatCount = countMap.wechat;
    const avgViewTime = totalDurationCount > 0 ? totalDuration / totalDurationCount : 0;

    /* ======================================
     * 3) 趋势结构（支持四条曲线）
     * ====================================== */
    const trendDays = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      const label = d.toISOString().split("T")[0];
      trendDays.push(label);
    }

    // 初始化趋势
    const trend = trendDays.map((d) => ({
      date: d,
      views: 0,
      favorites: 0,
      calls: 0,
      wechats: 0,
    }));

    // 聚合（按日汇总）
    for (const r of summaryRows) {
      const day = r.date.toISOString().split("T")[0];
      const item = trend.find((t) => t.date === day);
      if (!item) continue;

      if (r.behavior === "view_time") item.views += Number(r.count || 0);
      if (r.behavior === "favorite") item.favorites += Number(r.count || 0);
      if (r.behavior === "call") item.calls += Number(r.count || 0);
      if (r.behavior === "wechat") item.wechats += Number(r.count || 0);
    }

    /* ======================================
     * 4) 行为表格
     * ====================================== */
    const logs = await prisma.user_behavior.findMany({
      where: {
        productId,
        ...(days > 0 ? { createdAt: dateFilter } : {}),
      },
      orderBy: { createdAt: "desc" },
    });

    const tableLogs = logs.map((l) => ({
      id: l.id,
      createdAt: l.createdAt,
      behavior: l.behavior,
      page: l.page,
      productId: l.productId,
      productName: l.productName,
      specification: l.specification,
      detail: l.detail,
      duration: l.duration,
      ip: l.ip,
      device: l.device,
      browser: l.browser,
    }));

    /* ======================================
     * 5) 返回
     * ====================================== */
    return NextResponse.json({
      ok: true,
      data: {
        viewCount,
        favCount,
        callCount,
        wechatCount,
        avgViewTime,
        last7Days: trend,
        logs: tableLogs,
      },
    });
  } catch (e) {
    console.error("产品统计接口错误：", e);
    return NextResponse.json({ ok: false, error: "服务器错误" });
  }
}
