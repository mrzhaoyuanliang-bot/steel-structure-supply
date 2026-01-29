import { NextResponse } from "next/server";
import OpenAI from "openai";

// 运行在 Node 环境 & 关闭静态缓存
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const client = new OpenAI({
  apiKey: process.env.QWEN_API_KEY,
  baseURL: process.env.QWEN_BASE_URL, // https://dashscope.aliyuncs.com/compatible-mode/v1
});

export async function POST(req: Request) {
  try {
    const { prompt } = await req.json();

    // 兜底
    if (!prompt || typeof prompt !== "string") {
      return NextResponse.json({ success: false, message: "缺少 prompt" }, { status: 400 });
    }

    // 直连 Qwen（OpenAI 兼容）
    const completion = await client.chat.completions.create({
      model: process.env.QWEN_MODEL || "qwen-vl-plus",
      messages: [
        {
          role: "system",
          content: "你是业务助理。优先结合提供的“历史上下文记忆”来回答，回答简洁、可执行。",
        },
        { role: "user", content: prompt },
      ],
      temperature: 0.3,
    });

    const reply = (completion.choices?.[0]?.message as any)?.content || ("" as any);

    return NextResponse.json({
      success: true,
      reply,
      usage: completion.usage, // 可选：看看 tokens
    });
  } catch (err: any) {
    console.error("AI 调用失败:", err);
    const error = err as { response?: { data?: unknown }; message?: string };
    return NextResponse.json(
      {
        success: false,
        message: "AI 调用失败",
        error: String((error as any).message || err),
      } as any,
      { status: 500 }
    );
  }
}
