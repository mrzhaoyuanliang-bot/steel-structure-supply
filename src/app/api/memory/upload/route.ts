import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import AdmZip from "adm-zip";
import { PrismaClient } from "@prisma/client";
import OpenAI from "openai";
import { getUploadsRoot } from "@/utils/storage";

const prisma = new PrismaClient();

// ✅ 通义千问兼容模式
const client = new OpenAI({
  apiKey: process.env.QWEN_API_KEY,
  baseURL: process.env.QWEN_BASE_URL,
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const uploadDir = getUploadsRoot();
const logDir = path.join(process.cwd(), "logs");
const logFile = path.join(logDir, "upload.log");

// ✅ 确保 logs 文件夹存在
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
if (!fs.existsSync(logDir)) fs.mkdirSync(logDir, { recursive: true });

// 🧠 AI摘要函数
async function summarizeFile(filename: string, content: string) {
  try {
    const prompt = `
你是一个软件架构分析AI。
请简要说明以下文件的功能、用途和它在项目中的可能位置。
用一句话输出摘要（中文，少于60字）：
---
文件名: ${filename}
内容片段:
${content.slice(0, 800)}
---
请输出一句功能描述：
`;

    const res = await client.chat.completions.create({
      model: process.env.QWEN_MODEL || "qwen-plus",
      messages: [{ role: "user", content: prompt }],
    });

    const rawSummary = res.choices?.[0]?.message?.content;
    return typeof rawSummary === "string" ? rawSummary.trim() : "未能生成摘要";
  } catch (err) {
    console.error("AI摘要生成失败：", err);
    return "摘要生成失败";
  }
}

// ✅ 写入日志文件函数
function appendLog(message: string) {
  const timestamp = new Date().toISOString().replace("T", " ").slice(0, 19);
  const line = `[${timestamp}] ${message}\n`;
  fs.appendFileSync(logFile, line, "utf8");
}

export async function POST(req: Request) {
  const startTime = Date.now();

  try {
    const formData = await req.formData();
    const fileValue = formData.get("file");
    const file = fileValue instanceof File ? fileValue : null;
    const moduleValue = formData.get("module");
    const moduleParam = typeof moduleValue === "string" ? moduleValue : "项目代码";

    if (!file) return NextResponse.json({ error: "未检测到文件" }, { status: 400 });

    const buffer = Buffer.from(await file.arrayBuffer());
    const filePath = path.join(uploadDir, file.name);
    fs.writeFileSync(filePath, buffer);

    let logMsg = `文件上传：${file.name}`;

    if (file.name.endsWith(".zip")) {
      const zip = new AdmZip(filePath);
      const extractPath = path.join(uploadDir, file.name.replace(".zip", ""));
      zip.extractAllTo(extractPath, true);

      let fileCount = 0;
      let summaryCount = 0;
      const tasks: Promise<void>[] = [];

      const walkDir = (dir: string) => {
        const files = fs.readdirSync(dir);
        for (const f of files) {
          const fullPath = path.join(dir, f);
          const stat = fs.statSync(fullPath);
          if (stat.isDirectory()) {
            walkDir(fullPath);
          } else if (/\.(ts|tsx|json|md|prisma|env)$/i.test(f)) {
            const content = fs.readFileSync(fullPath, "utf8");
            const preview = content.slice(0, 2000);
            tasks.push(
              summarizeFile(f, preview).then(async (summary) => {
                await prisma.aiMemory.create({
                  data: {
                    project: "gangxintong",
                    module: moduleParam,
                    memory_type: "文件",
                    content: `📄 文件路径：${fullPath}\n🧠 文件摘要：${summary}\n\n${preview}`,
                  },
                });
                summaryCount++;
              })
            );
            fileCount++;
          }
        }
      };

      walkDir(extractPath);
      await Promise.all(tasks);

      const endTime = Date.now();
      const duration = ((endTime - startTime) / 1000).toFixed(2);

      logMsg += ` ｜ 解析文件：${fileCount} 个 ｜ 摘要生成：${summaryCount} 条 ｜ 用时 ${duration} 秒`;
      appendLog(logMsg);

      return NextResponse.json({
        success: true,
        message: `✅ 上传成功！已解析 ${fileCount} 个文件并生成 ${summaryCount} 条摘要。`,
      });
    } else {
      appendLog(`${logMsg} ｜ 非zip文件，已保存至uploads目录。`);
      return NextResponse.json({ success: true, message: "文件已上传。" });
    }
  } catch (error: unknown) {
    console.error("❌ 上传失败:", error);
    const errorMessage = error instanceof Error ? error.message : String(error);
    appendLog(`❌ 上传失败：${errorMessage}`);
    return NextResponse.json({ success: false, error: errorMessage });
  }
}
