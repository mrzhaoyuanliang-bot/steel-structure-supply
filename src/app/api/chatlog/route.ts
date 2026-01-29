import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const body = await req.json();

    const userId = body.userId || "guest";
    const question = body.question || "";
    const answer = body.answer || "";
    const page = body.page || "";

    // 写入聊天日志
    await prisma.aichatlog.create({
      data: {
        userId,
        question,
        answer,
        page,
      },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("❌ chatlog error", err);
    return NextResponse.json({ ok: false });
  }
}
