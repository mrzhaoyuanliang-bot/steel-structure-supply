import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { project, module, content, aiSummary, source_type = "chat" } = body;

    // ====== 🧠 自动判断记忆类型 ======
    let memory_type = "短期";
    let importance = 1;

    const text = `${content} ${aiSummary || ""}`;

    // 包含系统关键字 → 系统记忆
    if (/规则|原则|系统|配置|结构|数据库|API|框架|路径|命令/.test(text)) {
      memory_type = "系统";
      importance = 8;
    }
    // 包含总结、方案、计划等 → 长期记忆
    else if (/总结|方案|计划|逻辑|模型|优化|结构化/.test(text)) {
      memory_type = "长期";
      importance = 5;
    }

    // ====== 🧮 存储 ======
    const saved = await prisma.aiMemory.create({
      data: {
        project,
        module,
        memory_type,
        source_type,
        content,
        aiSummary,
        importance,
      },
    });

    return NextResponse.json({ success: true, data: saved });
  } catch (error) {
    console.error("❌ 保存记忆失败:", error);
    return NextResponse.json({ success: false, message: "保存失败", error });
  }
}
