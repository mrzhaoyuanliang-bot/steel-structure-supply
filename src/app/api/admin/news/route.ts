import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const news = await prisma.news.findMany({
      orderBy: { createdAt: "desc" },
    });
    // ✅ 直接返回数组
    return NextResponse.json(news);
  } catch (err: any) {
    console.error("❌ 获取新闻失败:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? (err instanceof Error ? err.message : String(err)) : "未知错误",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { title, category, content, keywords, description } = body;

    if (!title) {
      return NextResponse.json({ error: "标题不能为空" }, { status: 400 });
    }

    const created = await prisma.news.create({
      data: {
        title,
        content,
        category,
        keywords,
        description,
        author: "管理员",
      },
    });

    return NextResponse.json(created);
  } catch (err: any) {
    console.error("❌ 发布新闻失败:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? (err instanceof Error ? err.message : String(err)) : "未知错误",
      },
      { status: 500 }
    );
  }
}
