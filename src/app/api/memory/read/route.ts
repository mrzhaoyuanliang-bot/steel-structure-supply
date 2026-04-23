import { NextResponse } from "next/server";
import { PrismaClient, Prisma } from "@prisma/client";

const prisma = new PrismaClient();

/**
 * 🧠 读取 AI 记忆接口
 * 支持参数：
 * - ?limit=10         → 限制条数（默认 20）
 * - ?type=总结        → 按记忆类型筛选
 * - ?keyword=钢信通   → 按关键词模糊搜索
 */
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const limit = parseInt(searchParams.get("limit") || "20");
    const type = searchParams.get("type");
    const keyword = searchParams.get("keyword");

    const where: Prisma.AiMemoryWhereInput = {};

    if (type) where.memory_type = type;
    if (keyword)
      where.OR = [
        { content: { contains: keyword } },
        { aiSummary: { contains: keyword } },
        { module: { contains: keyword } },
      ];

    const data = await prisma.aiMemory.findMany({
      where,
      orderBy: { created_at: "desc" },
      take: limit,
    });

    return NextResponse.json({ success: true, count: data.length, data });
  } catch (error: unknown) {
    console.error("❌ 读取记忆失败:", error);
    return NextResponse.json(
      {
        success: false,
        message: "读取失败",
        error: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}
