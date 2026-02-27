import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/**
 * 🧠 载入最近的聊天记忆（上下文）
 * 说明：
 * - 默认读取最近 10 条记录
 * - 可通过 query 参数 ?limit=20 修改数量
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const limit = Number(searchParams.get("limit")) || 10;

  try {
    const memories = await prisma.aiMemory.findMany({
      where: {
        source_type: "chat",
      },
      orderBy: { created_at: "desc" },
      take: limit,
    });

    return NextResponse.json({
      success: true,
      count: memories.length,
      data: memories.map((m) => ({
        id: m.id,
        project: m.project,
        module: m.module,
        content: m.content,
        aiSummary: m.aiSummary,
        created_at: m.created_at,
      })),
    });
  } catch (err) {
    console.error("❌ Context load error:", err);
    return NextResponse.json({ success: false, message: "载入失败", error: String(err) });
  }
}
