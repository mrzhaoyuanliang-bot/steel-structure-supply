// src/app/api/customer-radar/list/route.ts
import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

type RadarCacheEntry = {
  ts: number;
  data: unknown;
};

const CACHE_TTL_MS = 30 * 1000;
const MAX_CACHE_KEYS = 100;

const getRadarCache = () => {
  const g = globalThis as typeof globalThis & {
    __customerRadarCache?: Map<string, RadarCacheEntry>;
  };
  if (!g.__customerRadarCache) g.__customerRadarCache = new Map();
  return g.__customerRadarCache;
};

const buildCacheKey = (days: number, q: string, page: number, pageSize: number) =>
  `list:${days}:${q}:${page}:${pageSize}`;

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

    const baseWhere = {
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
    };

    /** =============================
     * 按 IP 聚合（数据库层）
     * ============================ */
    type GroupedEntry = {
      ip: string;
      firstVisit: Date | null;
      lastVisit: Date | null;
      views: number;
      favorites: number;
      calls: number;
      wechats: number;
      durationSum: number;
      productCount: number;
    };

    const grouped: Record<string, GroupedEntry> = {};
    const ipAgg = await prisma.user_behavior.groupBy({
      by: ["ip"],
      where: { ...baseWhere, ip: { not: null } },
      _min: { createdAt: true },
      _max: { createdAt: true },
      _sum: { duration: true },
    });

    for (const row of ipAgg) {
      const ip = row.ip;
      if (!ip) continue;
      grouped[ip] = {
        ip,
        firstVisit: row._min.createdAt ?? null,
        lastVisit: row._max.createdAt ?? null,
        views: 0,
        favorites: 0,
        calls: 0,
        wechats: 0,
        durationSum: row._sum.duration ?? 0,
        productCount: 0,
      };
    }

    const behaviorAgg = await prisma.user_behavior.groupBy({
      by: ["ip", "behavior"],
      where: {
        ...baseWhere,
        ip: { not: null },
        behavior: { in: ["view_time", "favorite", "call", "wechat"] },
      },
      _count: { _all: true },
    });

    for (const row of behaviorAgg) {
      const ip = row.ip;
      if (!ip || !grouped[ip]) continue;
      const count = row._count._all ?? 0;
      if (row.behavior === "view_time") grouped[ip].views += count;
      if (row.behavior === "favorite") grouped[ip].favorites += count;
      if (row.behavior === "call") grouped[ip].calls += count;
      if (row.behavior === "wechat") grouped[ip].wechats += count;
    }

    const productAgg = await prisma.user_behavior.groupBy({
      by: ["ip", "productId"],
      where: { ...baseWhere, ip: { not: null }, productId: { not: null } },
      _count: { _all: true },
    });

    for (const row of productAgg) {
      const ip = row.ip;
      if (!ip || !grouped[ip]) continue;
      grouped[ip].productCount += 1;
    }

    const cacheKey = buildCacheKey(days, q, page, pageSize);
    const cache = getRadarCache();
    const cached = cache.get(cacheKey);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      return NextResponse.json(cached.data);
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
        productCount: g.productCount,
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
    const response = {
      ok: true,
      data: {
        customers: paged,
        total: scoredList.length,
        page,
        pageSize,
      },
    };

    cache.set(cacheKey, { ts: Date.now(), data: response });
    if (cache.size > MAX_CACHE_KEYS) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey) cache.delete(oldestKey);
    }

    return NextResponse.json(response);
  } catch (e) {
    console.error("客户雷达列表错误：", e);
    return NextResponse.json({ ok: false, error: "服务器错误" });
  }
}
