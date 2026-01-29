// src/app/api/admin/sales-director/summary/route.ts
import { NextResponse } from "next/server";
import { getAdminMetricsSummary } from "@/lib/metrics/summary";
import fs from "fs";
import path from "path";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const summary = await getAdminMetricsSummary(7);

    // 读取最新 AI 建议（从日志中提取）
    let aiSuggestion: string | null = null;
    let aiSuggestionAt: string | null = null;
    try {
      const logPath = path.resolve("logs/sales-director-daily.log");
      if (fs.existsSync(logPath)) {
        const lines = fs.readFileSync(logPath, "utf-8").split("\n").filter(Boolean);
        for (let i = lines.length - 1; i >= 0; i--) {
          const line = lines[i];
          if (line.includes("🤖 AI 建议:")) {
            aiSuggestion = line.split("🤖 AI 建议:")[1]?.trim() || null;
            const timeMatch = line.match(/^\[(.*?)\]/);
            aiSuggestionAt = timeMatch?.[1] || null;
            break;
          }
        }
      }
    } catch {
      // ignore
    }

    return NextResponse.json({
      ok: true,
      data: {
        today: {
          views: summary.today.viewCount,
          favorites: summary.today.favCount,
          calls: summary.today.callCount,
          wechats: summary.today.wechatCount,
          avgViewTime: Math.round(summary.today.avgViewTime || 0),
        },
        yesterday: {
          views: summary.yesterday.viewCount,
          favorites: summary.yesterday.favCount,
          calls: summary.yesterday.callCount,
          wechats: summary.yesterday.wechatCount,
          avgViewTime: Math.round(summary.yesterday.avgViewTime || 0),
        },
        trend: summary.trend.map((d) => ({
          date: d.date,
          views: d.views,
          favorites: d.favorites,
          calls: d.calls,
          wechats: d.wechats,
          avgViewTime: 0,
        })),
        price: summary.price,
        leads: summary.leads,
        anomalies: summary.anomalies,
        aiSuggestion,
        aiSuggestionAt,
      },
    });
  } catch (err) {
    console.error("sales-director summary error:", err);
    return NextResponse.json({ ok: false, error: "服务器错误" }, { status: 500 });
  }
}
