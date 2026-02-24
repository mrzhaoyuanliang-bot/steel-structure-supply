import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type ParamsLike = { id?: string } | Promise<{ id?: string }>;

async function readId(params: ParamsLike) {
  const p = await Promise.resolve(params);
  const raw = Array.isArray(p?.id) ? p.id[0] : p?.id;
  const id = Number(String(raw || "").trim());
  if (!Number.isFinite(id) || id <= 0) return null;
  return id;
}

// ✅ 删除新闻
export async function DELETE(_req: NextRequest, ctx: { params: ParamsLike }) {
  try {
    const id = await readId(ctx.params);
    if (!id) {
      return NextResponse.json({ error: "无效新闻ID" }, { status: 400 });
    }

    await prisma.news.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("❌ 删除新闻失败:", err);
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "未知错误",
      },
      { status: 500 }
    );
  }
}

// ✅ 更新新闻
export async function PUT(req: NextRequest, ctx: { params: ParamsLike }) {
  try {
    const id = await readId(ctx.params);
    if (!id) {
      return NextResponse.json({ error: "无效新闻ID" }, { status: 400 });
    }

    const body = await req.json();
    const updated = await prisma.news.update({
      where: { id },
      data: {
        title: body.title,
        category: body.category,
        content: body.content,
        keywords: body.keywords,
        description: body.description,
        updatedAt: new Date(),
      },
    });
    return NextResponse.json(updated);
  } catch (err) {
    console.error("❌ 更新新闻失败:", err);
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "未知错误",
      },
      { status: 500 }
    );
  }
}
