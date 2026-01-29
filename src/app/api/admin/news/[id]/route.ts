import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// ✅ 删除新闻
export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  try {
    await prisma.news.delete({ where: { id: Number(params.id) } });
    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("❌ 删除新闻失败:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? (err instanceof Error ? err.message : String(err)) : "未知错误",
      },
      { status: 500 }
    );
  }
}

// ✅ 更新新闻
export async function PUT(req: Request, { params }: { params: { id: string } }) {
  try {
    const body = await req.json();
    const updated = await prisma.news.update({
      where: { id: Number(params.id) },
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
  } catch (err: any) {
    console.error("❌ 更新新闻失败:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? (err instanceof Error ? err.message : String(err)) : "未知错误",
      },
      { status: 500 }
    );
  }
}
