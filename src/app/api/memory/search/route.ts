import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// ✅ 支持关键词模糊搜索记忆
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const keyword = searchParams.get("keyword") || "";
  const limit = Number(searchParams.get("limit") || 10);

  try {
    const results = await prisma.aiMemory.findMany({
      where: {
        OR: [
          { content: { contains: keyword } },
          { aiSummary: { contains: keyword } },
          { module: { contains: keyword } },
        ],
      },
      orderBy: { created_at: "desc" },
      take: limit,
    });

    return NextResponse.json({ success: true, data: results });
  } catch (error) {
    console.error("❌ 搜索记忆失败：", error);
    return NextResponse.json({ success: false, error });
  }
}
