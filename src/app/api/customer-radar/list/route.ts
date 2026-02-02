// src/app/api/customer-radar/list/route.ts
import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);

    const page = Number(searchParams.get("page") || "1");
    const pageSize = Number(searchParams.get("pageSize") || "20");
    const q = searchParams.get("q") || ""; // 搜索 IP / 产品
    const days = Number(searchParams.get("days") || "7"); // 最近几天
    const offset = (page - 1) * pageSize;

    /** =============================
     *  时间过滤
     * ============================ */
    let dateFilter: unknown = {};
    if (days > 0) {
      const d = new Date();
      d.setDate(d.getDate() - days);
      dateFilter = { gte: d };
    }

    /** =============================
     * 查询用户行为日志
     * ============================ */
    const rawLogs = await prisma.user_behavior.findMany({
      where: {
        ...(days > 0 ? { createdAt: dateFilter } : {}),
        ...(q
          ? {
              OR: [
                { ip: { contains: q } },
                { productName: { contains: q } },
                { page: { contains: q } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: "desc" },
    });

    /** =============================
     * 按 IP 聚合
     * ============================ */
    type GroupedEntry = {
      ip: string;
      firstVisit: Date;
      lastVisit: Date;
      views: number;
      favorites: number;
      calls: number;
      wechats: number;
      durationSum: number;
      productSet: Set<number>;
      logs: typeof rawLogs;
    };

    const grouped: Record<string, GroupedEntry> = {};

    for (const log of rawLogs) {
      if (!log.ip) continue;

      if (!grouped[log.ip]) {
        grouped[log.ip] = {
          ip: log.ip,
          firstVisit: log.createdAt,
          lastVisit: log.createdAt,
          views: 0,
          favorites: 0,
          calls: 0,
          wechats: 0,
          durationSum: 0,
          productSet: new Set(),
          logs: [],
        };
      }

      const g = grouped[log.ip];
      g.lastVisit = log.createdAt;
      g.logs.push(log);

      if (log.productId) g.productSet.add(log.productId);

      if (log.behavior === "view_time") g.views++;
      if (log.behavior === "favorite") g.favorites++;
      if (log.behavior === "call") g.calls++;
      if (log.behavior === "wechat") g.wechats++;
      if (log.duration) g.durationSum += log.duration;
    }

    /** =============================
     * 评分规则
     * ============================ */
    const scoredList = Object.values(grouped).map((g) => {
      const score =
        g.views * 1 +
        g.favorites * 5 +
        g.wechats * 10 +
        g.calls * 20 +
        Math.min(g.durationSum / 60, 20); // 停留时间最多 +20

      let level = "D";
      if (score >= 80) level = "A";
      else if (score >= 50) level = "B";
      else if (score >= 20) level = "C";

      return {
        ip: g.ip,
        firstVisit: g.firstVisit,
        lastVisit: g.lastVisit,
        viewCount: g.views,
        favCount: g.favorites,
        callCount: g.calls,
        wechatCount: g.wechats,
        totalDuration: g.durationSum,
        productCount: g.productSet.size,
        score,
        level,
      };
    });

    /** =============================
     * 排序：分数从高到低
     * ============================ */
    scoredList.sort((a, b) => b.score - a.score);

    /** =============================
     * 分页
     * ============================ */
    const paged = scoredList.slice(offset, offset + pageSize);

    /** =============================
     * 返回前端要求的格式（非常关键）
     * ============================ */
    return NextResponse.json({
      ok: true,
      data: {
        customers: paged,
        total: scoredList.length,
      },
    });
  } catch (e) {
    console.error("客户雷达列表错误：", e);
    return NextResponse.json({ ok: false, error: "服务器错误" });
  }
}
