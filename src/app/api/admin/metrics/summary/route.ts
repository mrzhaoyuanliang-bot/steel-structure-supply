// src/app/api/admin/metrics/summary/route.ts
import { NextResponse } from "next/server";
import { getAdminMetricsSummary } from "@/lib/metrics/summary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const daysParam = searchParams.get("days");
    const days = daysParam ? Number(daysParam) : 7;
    const data = await getAdminMetricsSummary(days);
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    console.error("admin metrics summary error:", err);
    return NextResponse.json({ ok: false, error: "服务器错误" }, { status: 500 });
  }
}
