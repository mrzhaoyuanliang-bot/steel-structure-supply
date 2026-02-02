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
  } catch (error: unknown) {
    console.error("❌ [GET /api/memory] Error:", error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    );
  }
}

// ✅ 保存记忆
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const project = typeof body.project === "string" ? body.project : undefined;
    const moduleParam = typeof body.module === "string" ? body.module : undefined;
    const memory_type = typeof body.memory_type === "string" ? body.memory_type : undefined;
    const content = typeof body.content === "string" ? body.content : undefined;

    if (!project || !content) {
      return NextResponse.json(
        { success: false, error: "缺少必要参数 project 或 content" },
        { status: 400 }
      );
    }

    const newMemory = await prisma.aiMemory.create({
      data: { project, module: moduleParam, memory_type, content },
    });

    return NextResponse.json({ success: true, message: "记忆已保存", data: newMemory });
  } catch (error: unknown) {
    console.error("❌ [POST /api/memory] Error:", error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    );
  }
}
