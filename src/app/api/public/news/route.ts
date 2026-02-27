import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function clamp(n: number, min: number, max: number) {
  return Math.min(Math.max(n, min), max);
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const limitRaw = Number(searchParams.get("limit") || "6");
    const limit = clamp(Number.isFinite(limitRaw) ? limitRaw : 6, 1, 20);

    const rows = await prisma.news.findMany({
      where: {
        OR: [{ status: null }, { status: "published" }],
      },
      orderBy: { createdAt: "desc" },
      take: limit,
    });

    return NextResponse.json({ ok: true, data: rows });
  } catch (err: unknown) {
    console.error("❌ 获取新闻失败:", err);
    return NextResponse.json(
      { ok: false, msg: err instanceof Error ? err.message : "获取新闻失败" },
      { status: 500 }
    );
  }
}
