// src/app/api/dashboard/kpis/route.ts
import { NextResponse } from "next/server";
import { getAdminMetricsSummary } from "@/lib/metrics/summary";

// KPI API: 今日 KPI（PV/UV/收藏/询价/价格更新/最近更新时间/系统状态）
export async function GET() {
  try {
    const summary = await getAdminMetricsSummary(7);
    return NextResponse.json({ ok: true, data: summary.kpis });
  } catch (err) {
    console.error("KPIs error:", err);
    return NextResponse.json({ ok: false, error: String(err) }, { status: 500 });
  }
}
