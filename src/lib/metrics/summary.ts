// src/lib/metrics/summary.ts
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getDB } from "@/lib/db";
import { BOT_USER_AGENT_SQL_PATTERN } from "@/lib/botDetection";

type MetricsCounts = {
  viewCount: number;
  favCount: number;
  callCount: number;
  wechatCount: number;
  avgViewTime: number;
};

export type AdminMetricsSummary = {
  periodDays: number;
  today: MetricsCounts;
  yesterday: MetricsCounts;
  total: MetricsCounts & { newUsers: number; repeatUsers: number };
  trend: Array<{ date: string; views: number; favorites: number; calls: number; wechats: number }>;
  funnel: {
    views: number;
    favorites: number;
    consults: number;
    favRate: number;
    consultRate: number;
    favToConsultRate: number;
  };
  topProducts: Array<{
    productId: number;
    productName: string;
    views: number;
    favorites: number;
    calls: number;
    wechats: number;
    score: number;
  }>;
  devices: Array<{ name: string; count: number }>;
  browsers: Array<{ name: string; count: number }>;
  locations: Array<{ region: string; count: number }>;
  engagementMetrics: { avgSessionTime: number; bounceRate: string; returningUserRate: string };
  price: { updatesToday: number; latestUpdateAt: string | null; stale24h: boolean };
  leads: { todayNew: number; pending: number };
  anomalies: { priceStale: boolean };
  kpis: {
    pvToday: number;
    uvToday: number;
    favoritesToday: number;
    inquiriesToday: number;
    conversionRate: string;
    totalProducts: number;
    totalFavorites: number;
    todayQuotes: number;
    activeSuppliers: number;
    systemStatus: string;
    lowStockProducts: number;
  };
};

const CACHE_TTL_MS = 60 * 1000;
let cache: { key: string; ts: number; data: AdminMetricsSummary } | null = null;

function toDateStart(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function safeDiv(a: number, b: number) {
  return b > 0 ? +(a / b).toFixed(3) : 0;
}

function buildStats(rows: Array<{ behavior: string | null; cnt: number; dur: number }>) {
  const map = new Map<string, { cnt: number; dur: number }>();
  for (const r of rows) {
    if (!r?.behavior) continue;
    map.set(r.behavior, { cnt: Number(r.cnt || 0), dur: Number(r.dur || 0) });
  }
  const viewCount = map.get("view_time")?.cnt || 0;
  const favCount = map.get("favorite")?.cnt || 0;
  const callCount = map.get("call")?.cnt || 0;
  const wechatCount = map.get("wechat")?.cnt || 0;
  const totalDur = map.get("view_time")?.dur || 0;
  const avgViewTime = viewCount > 0 ? totalDur / viewCount : 0;
  return { viewCount, favCount, callCount, wechatCount, avgViewTime };
}

function readCount(rows: Array<{ count?: number; cnt?: number; uv?: number }> | undefined) {
  const row = rows?.[0];
  return Number(row?.count ?? row?.cnt ?? row?.uv ?? 0);
}

function formatMetricDate(value: Date | string) {
  if (value instanceof Date) return value.toISOString().split("T")[0];
  return String(value || "").slice(0, 10);
}

export async function getAdminMetricsSummary(days: number): Promise<AdminMetricsSummary> {
  const periodDays = Number.isFinite(days) && days > 0 ? Math.trunc(days) : 7;
  const key = `metrics:${periodDays}`;

  const now = Date.now();
  if (cache && cache.key === key && now - cache.ts < CACHE_TTL_MS) {
    return cache.data;
  }

  const today = new Date();
  const todayStart = toDateStart(today);
  const tomorrowStart = new Date(todayStart);
  tomorrowStart.setDate(todayStart.getDate() + 1);
  const yesterdayStart = new Date(todayStart);
  yesterdayStart.setDate(todayStart.getDate() - 1);

  const trendWindowDays = periodDays > 0 ? periodDays : 30;
  const periodStart = new Date(todayStart);
  periodStart.setDate(todayStart.getDate() - (trendWindowDays - 1));
  const humanBehaviorFilter = Prisma.sql`
    AND LOWER(COALESCE(ua, '')) NOT REGEXP ${BOT_USER_AGENT_SQL_PATTERN}
  `;

  const [todayRows, yesterdayRows, periodAggRows, periodRows] = await Promise.all([
    prisma.$queryRaw<Array<{ behavior: string | null; cnt: number; dur: number }>>`
      SELECT behavior, SUM(count) AS cnt, SUM(totalDuration) AS dur
      FROM behavior_daily_stats
      WHERE date = ${todayStart}
      GROUP BY behavior
    `,
    prisma.$queryRaw<Array<{ behavior: string | null; cnt: number; dur: number }>>`
      SELECT behavior, SUM(count) AS cnt, SUM(totalDuration) AS dur
      FROM behavior_daily_stats
      WHERE date = ${yesterdayStart}
      GROUP BY behavior
    `,
    prisma.$queryRaw<Array<{ behavior: string | null; cnt: number; dur: number }>>`
      SELECT behavior, SUM(count) AS cnt, SUM(totalDuration) AS dur
      FROM behavior_daily_stats
      WHERE date >= ${periodStart}
      GROUP BY behavior
    `,
    prisma.$queryRaw<
      Array<{
        date: Date;
        behavior: string | null;
        cnt: number;
        productId: number;
        productName: string | null;
        specification: string;
      }>
    >`
      SELECT date, behavior, SUM(count) AS cnt, productId, productName, specification
      FROM behavior_daily_stats
      WHERE date >= ${periodStart}
      GROUP BY date, behavior, productId, productName, specification
    `,
  ]);

  const todayStats = buildStats(todayRows);
  const yesterdayStats = buildStats(yesterdayRows);
  const totalAgg = buildStats(periodAggRows);

  const [
    pageViewsTodayRows,
    pageViewsYesterdayRows,
    periodPageViewRows,
    uvPeriodRows,
    uvTodayRows,
    periodFavoriteUsers,
    periodFavoriteRows,
    favoritesTodayCount,
    favoritesYesterdayCount,
    contactTodayCount,
    contactPendingCount,
    contactPeriodCount,
  ] = await Promise.all([
    prisma.$queryRaw<Array<{ count: number }>>`
      SELECT COUNT(*) AS count
      FROM user_behavior
      WHERE createdAt >= ${todayStart}
        AND createdAt < ${tomorrowStart}
        AND behavior IN ('view', 'page_view')
        ${humanBehaviorFilter}
    `,
    prisma.$queryRaw<Array<{ count: number }>>`
      SELECT COUNT(*) AS count
      FROM user_behavior
      WHERE createdAt >= ${yesterdayStart}
        AND createdAt < ${todayStart}
        AND behavior IN ('view', 'page_view')
        ${humanBehaviorFilter}
    `,
    prisma.$queryRaw<Array<{ date: Date | string; count: number }>>`
      SELECT DATE(createdAt) AS date, COUNT(*) AS count
      FROM user_behavior
      WHERE createdAt >= ${periodStart}
        AND behavior IN ('view', 'page_view')
        ${humanBehaviorFilter}
      GROUP BY DATE(createdAt)
    `,
    prisma.$queryRaw<Array<{ uv: number }>>`
      SELECT COUNT(DISTINCT COALESCE(NULLIF(userId,''), NULLIF(ip,''), 'unknown')) AS uv
      FROM user_behavior
      WHERE createdAt >= ${periodStart}
        AND behavior IN ('view', 'page_view')
        ${humanBehaviorFilter}
    `,
    prisma.$queryRaw<Array<{ uv: number }>>`
      SELECT COUNT(DISTINCT COALESCE(NULLIF(userId,''), NULLIF(ip,''), 'unknown')) AS uv
      FROM user_behavior
      WHERE createdAt >= ${todayStart}
        AND createdAt < ${tomorrowStart}
        AND behavior IN ('view', 'page_view')
        ${humanBehaviorFilter}
    `,
    prisma.favorite.groupBy({
      by: ["userId"],
      where: { createdAt: { gte: periodStart } },
      _count: { _all: true },
    }),
    prisma.$queryRaw<Array<{ date: Date | string; count: number }>>`
      SELECT DATE(createdAt) AS date, COUNT(*) AS count
      FROM favorites
      WHERE createdAt >= ${periodStart}
      GROUP BY DATE(createdAt)
    `,
    prisma.favorite.count({ where: { createdAt: { gte: todayStart, lt: tomorrowStart } } }),
    prisma.favorite.count({ where: { createdAt: { gte: yesterdayStart, lt: todayStart } } }),
    prisma.contactRequest.count({ where: { createdAt: { gte: todayStart, lt: tomorrowStart } } }),
    prisma.contactRequest.count({ where: { status: "pending" } }),
    prisma.contactRequest.count({ where: { createdAt: { gte: periodStart } } }),
  ]);

  const pageViewsToday = readCount(pageViewsTodayRows);
  const pageViewsYesterday = readCount(pageViewsYesterdayRows);
  const uvPeriod = readCount(uvPeriodRows);
  const uvToday = readCount(uvTodayRows);

  todayStats.viewCount = pageViewsToday;
  todayStats.favCount = favoritesTodayCount;
  yesterdayStats.viewCount = pageViewsYesterday;
  yesterdayStats.favCount = favoritesYesterdayCount;

  const trendDays: string[] = [];
  for (let i = trendWindowDays - 1; i >= 0; i--) {
    const d = new Date(todayStart);
    d.setDate(todayStart.getDate() - i);
    trendDays.push(d.toISOString().split("T")[0]);
  }

  const trend = trendDays.map((date) => ({
    date,
    views: 0,
    favorites: 0,
    calls: 0,
    wechats: 0,
  }));

  const trendMap = new Map(trend.map((t, idx) => [t.date, idx]));
  for (const row of periodPageViewRows) {
    const d = formatMetricDate(row.date);
    const idx = trendMap.get(d);
    if (idx == null) continue;
    trend[idx].views = Number(row.count || 0);
  }
  for (const row of periodFavoriteRows) {
    const d = formatMetricDate(row.date);
    const idx = trendMap.get(d);
    if (idx == null) continue;
    trend[idx].favorites = Number(row.count || 0);
  }
  for (const row of periodRows) {
    const d = formatMetricDate(row.date);
    const idx = trendMap.get(d);
    if (idx == null) continue;
    const item = trend[idx];
    const b = String(row.behavior || "");
    if (b === "call") item.calls += Number(row.cnt || 0);
    if (b === "wechat") item.wechats += Number(row.cnt || 0);
  }

  const funnelViews = uvPeriod;
  const funnelFavorites = periodFavoriteUsers.length;
  const funnelConsults = contactPeriodCount;

  const funnel = {
    views: funnelViews,
    favorites: funnelFavorites,
    consults: funnelConsults,
    favRate: safeDiv(funnelFavorites, funnelViews),
    consultRate: safeDiv(funnelConsults, funnelViews),
    favToConsultRate: safeDiv(funnelConsults, funnelFavorites),
  };

  const productMap = new Map<
    number,
    {
      productId: number;
      productName: string;
      views: number;
      favorites: number;
      calls: number;
      wechats: number;
    }
  >();
  for (const row of periodRows) {
    if (!row.productId) continue;
    const id = Number(row.productId);
    const name = row.productName || `#${id}`;
    let agg = productMap.get(id);
    if (!agg) {
      agg = { productId: id, productName: name, views: 0, favorites: 0, calls: 0, wechats: 0 };
      productMap.set(id, agg);
    }
    const b = String(row.behavior || "");
    if (b === "view_time") agg.views += Number(row.cnt || 0);
    if (b === "favorite") agg.favorites += Number(row.cnt || 0);
    if (b === "call") agg.calls += Number(row.cnt || 0);
    if (b === "wechat") agg.wechats += Number(row.cnt || 0);
  }

  const topProducts = Array.from(productMap.values())
    .map((p) => ({
      ...p,
      score: p.views + p.favorites * 3 + (p.calls + p.wechats) * 5,
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);

  const [deviceRows, browserRows, repeatRows, avgRows] = await Promise.all([
    prisma.$queryRaw<Array<{ name: string; count: number }>>`
      SELECT device AS name, COUNT(DISTINCT COALESCE(NULLIF(userId,''), NULLIF(ip,''), 'unknown')) AS count
      FROM user_behavior
      WHERE createdAt >= ${periodStart}
        AND behavior IN ('view', 'page_view')
        ${humanBehaviorFilter}
        AND device IS NOT NULL AND device <> ''
      GROUP BY device
      ORDER BY count DESC
      LIMIT 5
    `,
    prisma.$queryRaw<Array<{ name: string; count: number }>>`
      SELECT
        CASE
          WHEN browser LIKE '%Chrome%' THEN 'Chrome'
          WHEN browser LIKE '%Firefox%' THEN 'Firefox'
          WHEN browser LIKE '%Safari%' THEN 'Safari'
          WHEN browser LIKE '%Edge%' THEN 'Edge'
          ELSE 'Other'
        END AS name,
        COUNT(DISTINCT COALESCE(NULLIF(userId,''), NULLIF(ip,''), 'unknown')) AS count
      FROM user_behavior
      WHERE createdAt >= ${periodStart}
        AND behavior IN ('view', 'page_view')
        ${humanBehaviorFilter}
        AND browser IS NOT NULL AND browser <> ''
      GROUP BY name
      ORDER BY count DESC
      LIMIT 5
    `,
    prisma.$queryRaw<Array<{ repeatUsers: number }>>`
      SELECT COUNT(*) AS repeatUsers
      FROM (
        SELECT COALESCE(NULLIF(userId,''), NULLIF(ip,''), 'unknown') AS visitor
        FROM user_behavior
        WHERE createdAt >= ${periodStart}
          AND behavior IN ('view', 'page_view')
          ${humanBehaviorFilter}
        GROUP BY visitor
        HAVING COUNT(*) > 3
      ) AS t
    `,
    prisma.$queryRaw<Array<{ avgViewTime: number | null }>>`
      SELECT AVG(duration) AS avgViewTime
      FROM user_behavior
      WHERE createdAt >= ${periodStart}
        AND duration > 0
        ${humanBehaviorFilter}
    `,
  ]);

  const devices = deviceRows.map((d) => ({ name: d.name, count: Number(d.count || 0) }));
  const browsers = browserRows.map((b) => ({ name: b.name, count: Number(b.count || 0) }));

  const locationRows = await prisma.$queryRaw<Array<{ region: string; count: number }>>`
    SELECT CONCAT(FLOOR(latitude), ',', FLOOR(longitude)) AS region, COUNT(*) AS count
    FROM user_behavior
    WHERE createdAt >= ${periodStart}
      ${humanBehaviorFilter}
      AND latitude IS NOT NULL AND longitude IS NOT NULL
    GROUP BY region
    ORDER BY count DESC
    LIMIT 10
  `;

  const locations = locationRows.map((r) => ({ region: r.region, count: Number(r.count || 0) }));

  let priceUpdatesToday = 0;
  let latestPriceUpdateAt: string | null = null;
  let systemStatus = "✅ 正常";
  let totalProducts = 0;
  let totalFavorites = 0;
  let todayQuotes = 0;
  let activeSuppliers = 0;
  let lowStockProducts = 0;
  let priceStale = false;

  try {
    const db = await getDB();

    const [todayPrice] = (await db.query(
      `SELECT COUNT(*) AS count FROM ProductPrice WHERE DATE(update_time) = CURDATE();`
    )) as unknown[];
    priceUpdatesToday = todayPrice?.[0]?.count || 0;

    const [latestRows] = (await db.query(
      `SELECT MAX(update_time) AS latest FROM ProductPrice;`
    )) as unknown[];
    const latest = latestRows?.[0]?.latest;
    latestPriceUpdateAt = latest ? new Date(latest).toISOString() : null;

    if (latest) {
      const last = new Date(latest).getTime();
      priceStale = Date.now() - last > 24 * 60 * 60 * 1000;
    } else {
      priceStale = true;
    }

    const [productRows] = (await db.query(`SELECT COUNT(*) AS count FROM product;`)) as unknown[];
    totalProducts = productRows?.[0]?.count || 0;

    const [favRows] = (await db.query(`SELECT COUNT(*) AS count FROM favorites;`)) as unknown[];
    totalFavorites = favRows?.[0]?.count || 0;

    const [quoteRows] = (await db.query(
      `SELECT COUNT(*) AS count FROM quote WHERE DATE(created_at) = CURDATE();`
    )) as unknown[];
    todayQuotes = quoteRows?.[0]?.count || 0;

    const [supplierRows] = (await db.query(
      `SELECT COUNT(DISTINCT factory) AS count FROM ProductPrice WHERE update_time >= DATE_SUB(NOW(), INTERVAL 7 DAY);`
    )) as unknown[];
    activeSuppliers = supplierRows?.[0]?.count || 0;

    const [stockRows] = (await db.query(`
      SELECT COUNT(*) AS count FROM (
        SELECT factory FROM ProductPrice 
        WHERE update_time >= DATE_SUB(NOW(), INTERVAL 3 DAY)
        AND (quantity IS NULL OR quantity <= 0 OR quantity <= 10)
        GROUP BY factory
      ) AS low_stock;
    `)) as unknown[];
    lowStockProducts = stockRows?.[0]?.count || 0;

    try {
      const [health] = (await db.query(
        `SELECT COUNT(*) AS c FROM background_jobs WHERE status != 'completed' AND updatedAt >= NOW() - INTERVAL 1 DAY;`
      )) as unknown[];
      const c = health?.[0]?.c || 0;
      if (c > 0) systemStatus = "⚠ 有失败任务";
      if (lowStockProducts > 0) systemStatus = "⚠ 库存预警";
    } catch {
      // ignore
    }
  } catch {
    // ignore
  }

  const data = {
    periodDays,
    today: { ...todayStats },
    yesterday: { ...yesterdayStats },
    total: {
      ...totalAgg,
      viewCount: trend.reduce((sum, item) => sum + item.views, 0),
      favCount: funnelFavorites,
      newUsers: uvPeriod,
      repeatUsers: Number(repeatRows?.[0]?.repeatUsers || 0),
    },
    trend,
    funnel,
    topProducts,
    devices,
    browsers,
    locations,
    engagementMetrics: {
      avgSessionTime: Math.round(Number(avgRows?.[0]?.avgViewTime || 0)),
      bounceRate:
        uvPeriod > 0
          ? (
              ((uvPeriod - Number(repeatRows?.[0]?.repeatUsers || 0)) / uvPeriod) *
              100
            ).toFixed(2)
          : "0.00",
      returningUserRate:
        uvPeriod > 0
          ? (
              (Number(repeatRows?.[0]?.repeatUsers || 0) / uvPeriod) * 100
            ).toFixed(2)
          : "0.00",
    },
    price: {
      updatesToday: priceUpdatesToday,
      latestUpdateAt: latestPriceUpdateAt,
      stale24h: priceStale,
    },
    leads: {
      todayNew: contactTodayCount,
      pending: contactPendingCount,
    },
    anomalies: {
      priceStale,
    },
    kpis: {
      pvToday: todayStats.viewCount,
      uvToday,
      favoritesToday: todayStats.favCount,
      inquiriesToday: contactTodayCount,
      conversionRate:
        uvToday > 0
          ? ((contactTodayCount / uvToday) * 100).toFixed(2)
          : "0.00",
      totalProducts,
      totalFavorites,
      todayQuotes,
      activeSuppliers,
      systemStatus,
      lowStockProducts,
    },
  };

  cache = { key, ts: now, data };
  return data;
}
