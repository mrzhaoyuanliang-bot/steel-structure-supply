// src/app/api/admin/news-basket/generate-news/route.ts
import { NextRequest, NextResponse } from "next/server";
import { buildNewsBasketPreview, publishNewsFromBasket } from "@/lib/newsBasketAutoNews";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as { dryRun?: boolean; trigger?: string };
    const dryRun = body?.dryRun !== false;

    if (dryRun) {
      const preview = await buildNewsBasketPreview();
      return NextResponse.json({
        ok: true,
        dryRun: true,
        message: "DryRun 预览已生成",
        items: preview,
        total: preview.length,
      });
    }

    const out = await publishNewsFromBasket({ trigger: body?.trigger || "manual" });
    return NextResponse.json({
      ok: true,
      dryRun: false,
      message:
        out.action === "none"
          ? "未生成新闻（未匹配到可发布报价）"
          : `已生成 ${out.published.length} 条品种新闻`,
      title: out.title,
      newsId: out.newsId,
      published: out.published,
      items: out.items,
      total: out.items.length,
    });
  } catch (error) {
    console.error("POST /api/admin/news-basket/generate-news error:", error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "DryRun 执行失败" },
      { status: 500 }
    );
  }
}
