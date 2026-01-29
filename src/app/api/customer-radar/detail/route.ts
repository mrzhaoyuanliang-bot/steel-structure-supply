// src/app/api/customer-radar/detail/route.ts
import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const ip = searchParams.get("ip");
    const days = Number(searchParams.get("days") || "7"); // 0 = 全部时间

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

    // ============== 2) 查询该 IP 的行为日志 ==============
    const logs = await prisma.user_behavior.findMany({
      where: {
        ip,
        ...(days > 0 ? { createdAt: dateFilter } : {}),
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    if (!logs || logs.length === 0) {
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
        },
      });
    }

    // ============== 3) 统计汇总数据 ==============
    const viewCount = logs.filter((l) => l.behavior === "view_time").length;
    const favCount = logs.filter((l) => l.behavior === "favorite").length;
    const callCount = logs.filter((l) => l.behavior === "call").length;
    const wechatCount = logs.filter((l) => l.behavior === "wechat").length;

    const totalDuration = logs.reduce((sum, l) => sum + (l.duration || 0), 0);
    const avgDuration = logs.length > 0 ? totalDuration / logs.length : 0;

    const productKeySet = new Set<string>();
    for (const l of logs) {
      if (l.productId != null || l.productName) {
        const key = `${l.productId || "none"}|${l.productName || ""}|${l.specification || ""}`;
        productKeySet.add(key);
      }
    }

    const visitDaySet = new Set<string>();
    for (const l of logs) {
      const label = l.createdAt.toISOString().split("T")[0];
      visitDaySet.add(label);
    }

    const firstVisit = logs[logs.length - 1]?.createdAt || null;
    const lastVisit = logs[0]?.createdAt || null;

    // ============== 4) 每个产品的详细统计 ==============
    interface ProductAgg {
      productId: number | null;
      productName: string | null;
      specification: string | null;
      views: number;
      favorites: number;
      calls: number;
      wechats: number;
      totalDuration: number;
      firstVisit: Date | null;
      lastVisit: Date | null;
    }

    const productMap = new Map<string, ProductAgg>();

    for (const l of logs) {
      const key = `${l.productId || "none"}|${l.productName || ""}|${l.specification || ""}`;
      if (!productMap.has(key)) {
        productMap.set(key, {
          productId: l.productId,
          productName: l.productName,
          specification: l.specification,
          views: 0,
          favorites: 0,
          calls: 0,
          wechats: 0,
          totalDuration: 0,
          firstVisit: l.createdAt,
          lastVisit: l.createdAt,
        });
      }
      const agg = productMap.get(key)!;

      if (l.behavior === "view_time") agg.views += 1;
      if (l.behavior === "favorite") agg.favorites += 1;
      if (l.behavior === "call") agg.calls += 1;
      if (l.behavior === "wechat") agg.wechats += 1;

      agg.totalDuration += l.duration || 0;

      if (l.createdAt < (agg.firstVisit || l.createdAt)) {
        agg.firstVisit = l.createdAt;
      }
      if (l.createdAt > (agg.lastVisit || l.createdAt)) {
        agg.lastVisit = l.createdAt;
      }
    }

    const productStats = Array.from(productMap.values()).sort(
      (a, b) =>
        b.views +
        b.favorites * 3 +
        (b.calls + b.wechats) * 5 -
        (a.views + a.favorites * 3 + (a.calls + a.wechats) * 5)
    );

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
          totalEvents: logs.length,
          viewCount,
          favCount,
          callCount,
          wechatCount,
          totalDuration,
          avgDuration,
          productCount: productKeySet.size,
          visitDays: visitDaySet.size,
          firstVisit,
          lastVisit,
        },
        productStats,
        logs: safeLogs,
      },
    });
  } catch (error) {
    console.error("❌ 客户雷达详情接口错误:", error);
    return NextResponse.json({ ok: false, error: "服务器错误，请稍后重试" }, { status: 500 });
  }
}
