import { NextRequest, NextResponse } from "next/server";
import { listDailyPriceReportHistory } from "@/lib/daily-price-reports";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    const productType = String(searchParams.get("productType") || "").trim();
    const area = String(searchParams.get("area") || "").trim();
    const days = Number.parseInt(searchParams.get("days") || "30", 10);

    if (!productType || !area) {
      return NextResponse.json({ ok: false, msg: "缺少产品类型或区域" }, { status: 400 });
    }

    const reports = await listDailyPriceReportHistory({ productType, area, days });
    return NextResponse.json({
      ok: true,
      data: {
        days: [30, 90, 180].includes(days) ? days : 30,
        reports,
      },
    });
  } catch (error) {
    console.error("GET /api/public/daily-price-reports/history error:", error);
    return NextResponse.json({ ok: false, msg: "获取历史价格表失败" }, { status: 500 });
  }
}
