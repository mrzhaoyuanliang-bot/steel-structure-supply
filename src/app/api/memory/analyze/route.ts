import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";
import AdmZip from "adm-zip";
import fs from "fs";
import path from "path";
import { getUploadsRoot } from "@/utils/storage";
import OpenAI from "openai";

const prisma = new PrismaClient();
const client = new OpenAI({
  apiKey: process.env.QWEN_API_KEY,
  baseURL: process.env.QWEN_BASE_URL,
});

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * 🧠 模块源码智能分析接口
 * 用于：自动解压最新 ZIP 项目并生成结构说明
 * 示例：
 *   GET /api/memory/analyze?module=项目源码
 */
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const moduleName = searchParams.get("module") || "项目源码";

    // 1️⃣ 从数据库中获取最新模块
    const memory = await prisma.aiMemory.findFirst({
      where: { module: moduleName },
      orderBy: { created_at: "desc" },
    });

    if (!memory) {
      return NextResponse.json({ success: false, message: "未找到对应模块记录" });
    }

    // 2️⃣ 定位文件路径
    const uploadsDir = getUploadsRoot();
    const zipPath = path.join(uploadsDir, memory.file_url || "gangxintong-frontend.zip");

    if (!fs.existsSync(zipPath)) {
      return NextResponse.json({ success: false, message: "ZIP 文件不存在", zipPath });
    }

    // 3️⃣ 解压
    const extractDir = path.join(uploadsDir, "temp_extract");
    if (!fs.existsSync(extractDir)) fs.mkdirSync(extractDir, { recursive: true });

    const zip = new AdmZip(zipPath);
    zip.extractAllTo(extractDir, true);

    // 4️⃣ 读取源码文件
    const files = fs
      .readdirSync(extractDir, { withFileTypes: true })
      .filter((f) => f.isFile() && f.name.match(/\.(ts|tsx|js|json)$/))
      .slice(0, 10);

    const summaries = files.map((file) => {
      const content = fs.readFileSync(path.join(extractDir, file.name), "utf-8");
      return {
        file: file.name,
        content: content.substring(0, 300) + "...",
      };
    });

    // 5️⃣ 调用 AI 总结项目结构
    const prompt = `请根据以下项目文件内容生成简明的系统结构分析：
${summaries.map((f) => `文件: ${f.file}\n内容: ${f.content}`).join("\n\n")}`;

    const aiResponse = await client.chat.completions.create({
      model: process.env.QWEN_MODEL || "qwen-vl-plus",
      messages: [
        { role: "system", content: "你是一个专业的项目结构分析师。" },
        { role: "user", content: prompt },
      ],
    });

    const rawSummary = aiResponse.choices?.[0]?.message?.content;
    const aiSummary = typeof rawSummary === "string" ? rawSummary : "（AI 未返回结果）";

    // 6️⃣ 返回数据
    return NextResponse.json({
      success: true,
      module: moduleName,
      files: summaries,
      aiSummary,
    });
  } catch (error: unknown) {
    console.error("❌ /api/memory/analyze 错误:", error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    );
  }
}
