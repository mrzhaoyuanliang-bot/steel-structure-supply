import { NextRequest, NextResponse } from "next/server";
import { countDailyPriceReportItems, listDailyPriceReportItems } from "@/lib/daily-price-reports";

export const runtime = "nodejs";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ reportId: string }> }
) {
  try {
    const { reportId: reportIdText } = await context.params;
    const reportId = Number.parseInt(reportIdText, 10);
    if (!Number.isFinite(reportId) || reportId <= 0) {
      return NextResponse.json({ ok: false, msg: "日报 ID 无效" }, { status: 400 });
    }

    const { searchParams } = request.nextUrl;
    const limit = Number.parseInt(searchParams.get("limit") || "30", 10);
    const offset = Number.parseInt(searchParams.get("offset") || "0", 10);

    const [items, total] = await Promise.all([
      listDailyPriceReportItems({ reportId, limit, offset }),
      countDailyPriceReportItems(reportId),
    ]);

    return NextResponse.json({
      ok: true,
      data: {
        items,
        total,
        limit: Math.max(1, Math.min(Number.isFinite(limit) ? limit : 30, 100)),
        offset: Math.max(0, Number.isFinite(offset) ? offset : 0),
      },
    });
  } catch (error) {
    console.error("GET /api/public/daily-price-reports/[reportId]/items error:", error);
    return NextResponse.json({ ok: false, msg: "获取价格明细失败" }, { status: 500 });
  }
}
