// src/app/api/memory/summary/route.ts
import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";
import { formatDateInShanghai, formatDateTimeInShanghai } from "@/lib/date";

const prisma = new PrismaClient();

// ✅ 每日自动汇总记忆，并写入 aiSummary
export async function POST() {
  try {
    const memories = await prisma.aiMemory.findMany({
      orderBy: { created_at: "desc" },
      take: 50, // 最近 50 条
    });

    if (!memories.length) {
      return NextResponse.json({ success: false, message: "无可总结记忆" });
    }

    // 🧩 聚合内容
    const summary = memories
      .map((m) => `• [${formatDateTimeInShanghai(m.created_at)}] ${m.content || "（无内容）"}`)
      .join("\n");

    const aiSummaryText = `📅 ${formatDateInShanghai(new Date())} 记忆自动总结：\n\n${summary}`;

    // ✅ 写入数据库
    await prisma.aiMemory.create({
      data: {
        project: "gangxintong",
        module: "系统自动总结",
        memory_type: "总结",
        source_type: "system",
        content: aiSummaryText,
        aiSummary: aiSummaryText,
        importance: 10,
      },
    });

    return NextResponse.json({ success: true, message: "总结完成 ✅", aiSummaryText });
  } catch (error) {
    console.error("❌ 自动总结失败：", error);
    return NextResponse.json({ success: false, message: "自动总结失败", error });
  }
}
