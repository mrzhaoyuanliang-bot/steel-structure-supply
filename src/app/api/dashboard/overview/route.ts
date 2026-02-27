// src/app/api/dashboard/overview/route.ts
import { NextResponse } from "next/server";
import { getAdminMetricsSummary } from "@/lib/metrics/summary";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const daysParam = searchParams.get("days");
    const periodDays = daysParam ? Number(daysParam) : 7; // 7 / 30 / 0(全部)
    const summary = await getAdminMetricsSummary(periodDays);
    return NextResponse.json({ ok: true, data: summary });
  } catch (err) {
    console.error("Dashboard overview error:", err);
    return NextResponse.json({ ok: false, error: "服务器错误" }, { status: 500 });
  }
}
