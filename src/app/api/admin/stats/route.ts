// src/app/api/admin/stats/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);

    // ✅ 统计今日报价数量（相当于“今日上传次数”）
    const todayQuotes = await prisma.quote.count({
      where: {
        createdAt: {
          gte: startOfToday,
          lt: endOfToday,
        },
      },
    });

    // ✅ 产品总数（替代原 product_prices）
    const productCount = await prisma.product.count();

    // ✅ 收藏数量（扩展统计项，可选）
    const favoriteCount = await prisma.favorite.count();

    // ✅ 若 upload_logs 表不存在，自动忽略
    let uploadCount = 0;
    try {
      // @ts-expect-error TODO: fix type error （如果没有 UploadLog 模型，这段自动跳过）
      uploadCount = await prisma.uploadLog.count({
        where: { upload_time: { gte: startOfToday, lt: endOfToday } },
      });
    } catch {
      uploadCount = 0;
    }

    // ✅ 输出 JSON 响应
    return NextResponse.json({
      ok: true,
      today_uploads: todayQuotes || uploadCount, // 优先用 quote，当 upload_log 不存在时仍有值
      product_count: productCount,
      favorite_count: favoriteCount,
    });
  } catch (err: any) {
    console.error("❌ /api/admin/stats error:", err);
    return NextResponse.json(
      {
        ok: false,
        msg:
          err instanceof Error
            ? err instanceof Error
              ? err.message
              : String(err)
            : "统计接口错误",
        today_uploads: 0,
        product_count: 0,
        favorite_count: 0,
      },
      { status: 500 }
    );
  }
}
