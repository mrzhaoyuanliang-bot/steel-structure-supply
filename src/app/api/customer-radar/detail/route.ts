// src/app/api/customer-radar/detail/route.ts
import { NextResponse } from "next/server";
import { Prisma, PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const ip = searchParams.get("ip");
    const days = Number(searchParams.get("days") || "7"); // 0 = 全部时间
    const page = Number(searchParams.get("page") || "1");
    const pageSize = Number(searchParams.get("pageSize") || "100");
    const offset = (page - 1) * pageSize;

    if (!ip) {
      return NextResponse.json({ ok: false, error: "缺少 ip 参数" }, { status: 400 });
    }

    // ============== 1) 构造时间过滤条件 ==============
    const dateFilter: { gte?: Date } = {};

    if (days > 0) {
      const from = new Date();
      from.setHours(0, 0, 0, 0);
      from.setDate(from.getDate() - days + 1); // 包含当天
      dateFilter.gte = from;
    }

    const whereClauses: Prisma.Sql[] = [Prisma.sql`ip = ${ip}`];
    if (days > 0 && dateFilter.gte) {
      whereClauses.push(Prisma.sql`createdAt >= ${dateFilter.gte}`);
    }
    const whereSql = Prisma.sql`where ${Prisma.join(whereClauses, " and ")}`;

    // ============== 2) 汇总统计（数据库层） ==============
    const summaryRows = await prisma.$queryRaw<
      Array<{
        totalEvents: number;
        viewCount: number;
        favCount: number;
        callCount: number;
        wechatCount: number;
        totalDuration: number | null;
        firstVisit: Date | null;
        lastVisit: Date | null;
        visitDays: number;
        productCount: number;
      }>
    >(Prisma.sql`
      SELECT
        COUNT(*) AS totalEvents,
        SUM(CASE WHEN behavior = 'view_time' THEN 1 ELSE 0 END) AS viewCount,
        SUM(CASE WHEN behavior = 'favorite' THEN 1 ELSE 0 END) AS favCount,
        SUM(CASE WHEN behavior = 'call' THEN 1 ELSE 0 END) AS callCount,
        SUM(CASE WHEN behavior = 'wechat' THEN 1 ELSE 0 END) AS wechatCount,
        SUM(IFNULL(duration, 0)) AS totalDuration,
        MIN(createdAt) AS firstVisit,
        MAX(createdAt) AS lastVisit,
        COUNT(DISTINCT DATE(createdAt)) AS visitDays,
        COUNT(
          DISTINCT CASE
            WHEN productId IS NOT NULL OR productName IS NOT NULL THEN
              CONCAT(
                IFNULL(productId, 'none'),
                '|',
                IFNULL(productName, ''),
                '|',
                IFNULL(specification, '')
              )
            ELSE NULL
          END
        ) AS productCount
      FROM user_behavior
      ${whereSql};
    `);

    const summaryRow = summaryRows[0];
    if (!summaryRow || summaryRow.totalEvents === 0) {
      return NextResponse.json({
        ok: true,
        data: {
          ip,
          days,
          summary: {
            totalEvents: 0,
            viewCount: 0,
            favCount: 0,
            callCount: 0,
            wechatCount: 0,
            totalDuration: 0,
            avgDuration: 0,
            productCount: 0,
            visitDays: 0,
            firstVisit: null,
            lastVisit: null,
          },
          productStats: [],
          logs: [],
          logsTotal: 0,
          page,
          pageSize,
        },
      });
    }

    // ============== 3) 产品聚合统计 ==============
    const productStatsRows = await prisma.$queryRaw<
      Array<{
        productId: number | null;
        productName: string | null;
        specification: string | null;
        views: number;
        favorites: number;
        calls: number;
        wechats: number;
        totalDuration: number | null;
        firstVisit: Date | null;
        lastVisit: Date | null;
      }>
    >(Prisma.sql`
      SELECT
        productId,
        productName,
        specification,
        SUM(CASE WHEN behavior = 'view_time' THEN 1 ELSE 0 END) AS views,
        SUM(CASE WHEN behavior = 'favorite' THEN 1 ELSE 0 END) AS favorites,
        SUM(CASE WHEN behavior = 'call' THEN 1 ELSE 0 END) AS calls,
        SUM(CASE WHEN behavior = 'wechat' THEN 1 ELSE 0 END) AS wechats,
        SUM(IFNULL(duration, 0)) AS totalDuration,
        MIN(createdAt) AS firstVisit,
        MAX(createdAt) AS lastVisit
      FROM user_behavior
      ${whereSql}
      AND (productId IS NOT NULL OR productName IS NOT NULL)
      GROUP BY productId, productName, specification;
    `);

    const productStats = productStatsRows
      .map((row) => ({
        productId: row.productId ?? null,
        productName: row.productName ?? null,
        specification: row.specification ?? null,
        views: Number(row.views || 0),
        favorites: Number(row.favorites || 0),
        calls: Number(row.calls || 0),
        wechats: Number(row.wechats || 0),
        totalDuration: Number(row.totalDuration || 0),
        firstVisit: row.firstVisit ?? null,
        lastVisit: row.lastVisit ?? null,
      }))
      .sort(
        (a, b) =>
          b.views +
          b.favorites * 3 +
          (b.calls + b.wechats) * 5 -
          (a.views + a.favorites * 3 + (a.calls + a.wechats) * 5)
      );

    // ============== 4) 分页日志 ==============
    const logsTotal = Number(summaryRow.totalEvents || 0);
    const logs = await prisma.user_behavior.findMany({
      where: {
        ip,
        ...(days > 0 ? { createdAt: dateFilter } : {}),
      },
      orderBy: {
        createdAt: "desc",
      },
      skip: offset,
      take: pageSize,
      select: {
        id: true,
        createdAt: true,
        userId: true,
        behavior: true,
        page: true,
        productId: true,
        productName: true,
        specification: true,
        detail: true,
        value: true,
        duration: true,
        device: true,
        os: true,
        browser: true,
        ip: true,
        ua: true,
      },
    });

    // ============== 5) 构造返回日志（精简字段） ==============
    const safeLogs = logs.map((l) => ({
      id: l.id,
      createdAt: l.createdAt,
      userId: l.userId,
      behavior: l.behavior,
      page: l.page,
      productId: l.productId,
      productName: l.productName,
      specification: l.specification,
      detail: l.detail,
      value: l.value,
      duration: l.duration,
      device: l.device,
      os: l.os,
      browser: l.browser,
      ip: l.ip,
      ua: l.ua,
    }));

    // ============== 6) 返回结果 ==============
    return NextResponse.json({
      ok: true,
      data: {
        ip,
        days,
        summary: {
          totalEvents: Number(summaryRow.totalEvents || 0),
          viewCount: Number(summaryRow.viewCount || 0),
          favCount: Number(summaryRow.favCount || 0),
          callCount: Number(summaryRow.callCount || 0),
          wechatCount: Number(summaryRow.wechatCount || 0),
          totalDuration: Number(summaryRow.totalDuration || 0),
          avgDuration:
            Number(summaryRow.totalEvents || 0) > 0
              ? Number(summaryRow.totalDuration || 0) / Number(summaryRow.totalEvents || 1)
              : 0,
          productCount: Number(summaryRow.productCount || 0),
          visitDays: Number(summaryRow.visitDays || 0),
          firstVisit: summaryRow.firstVisit ?? null,
          lastVisit: summaryRow.lastVisit ?? null,
        },
        productStats,
        logs: safeLogs,
        logsTotal,
        page,
        pageSize,
      },
    });
  } catch (error) {
    console.error("❌ 客户雷达详情接口错误:", error);
    return NextResponse.json({ ok: false, error: "服务器错误，请稍后重试" }, { status: 500 });
  }
}
