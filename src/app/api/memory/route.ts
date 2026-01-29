import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// ✅ 读取记忆
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const project = searchParams.get("project") || "default";
    const moduleParam = searchParams.get("module");

    const memories = await prisma.aiMemory.findMany({
      where: {
        project,
        ...(moduleParam ? { module: moduleParam } : {}),
      },
      orderBy: { updated_at: "desc" },
    });

    return NextResponse.json({ success: true, data: memories });
  } catch (error: any) {
    console.error("❌ [GET /api/memory] Error:", error);
    return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
  }
}

// ✅ 保存记忆
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { project, module, memory_type, content } = body;

    if (!project || !content) {
      return NextResponse.json(
        { success: false, error: "缺少必要参数 project 或 content" },
        { status: 400 }
      );
    }

    const newMemory = await prisma.aiMemory.create({
      data: { project, module, memory_type, content },
    });

    return NextResponse.json({ success: true, message: "记忆已保存", data: newMemory });
  } catch (error: any) {
    console.error("❌ [POST /api/memory] Error:", error);
    return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
  }
}
