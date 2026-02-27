import { NextResponse } from "next/server";
import { writeFile, mkdir } from "fs/promises";
import path from "path";
import { getUploadsRoot } from "@/utils/storage";

export const runtime = "nodejs";

type LooseRecord = Record<string, unknown>;

const asRecord = (value: unknown): LooseRecord | null =>
  value && typeof value === "object" ? (value as LooseRecord) : null;

export async function POST(req: Request) {
  try {
    // 1️⃣ 解析上传文件
    const formData = await req.formData();
    const file = formData.get("file") as File;
    if (!file) return NextResponse.json({ error: "未检测到上传文件" }, { status: 400 });

    // 2️⃣ 保存文件到 public/uploads
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    const uploadDir = getUploadsRoot();
    await mkdir(uploadDir, { recursive: true });

    const fileName = `${Date.now()}_${file.name.replace(/\s+/g, "_")}`;
    const filePath = path.join(uploadDir, fileName);
    await writeFile(filePath, buffer);

    const fileUrl = `/uploads/${fileName}`;
    const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
    const fullUrl = `${baseUrl}${fileUrl}`;

    console.log("📂 文件已保存:", fullUrl);

    // 3️⃣ 调用通义千问文档理解接口
    const ocrRes = await fetch(
      `${process.env.QWEN_BASE_URL || "https://dashscope.aliyuncs.com/compatible-mode/v1"}/documents/understand`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.QWEN_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: process.env.QWEN_MODEL || "qwen-vl-plus",
          input: [
            {
              role: "user",
              content: [
                { type: "document_url", document_url: fullUrl },
                { type: "text", text: "请识别图片或PDF中的表格，并以Markdown格式输出。" },
              ],
            },
          ],
        }),
      }
    );

    // 4️⃣ 解析OCR返回
    let markdown = "未识别到有效表格内容";
    let raw: unknown = null;

    if (ocrRes.ok) {
      raw = (await ocrRes.json()) as unknown;
      const rawRecord = asRecord(raw);
      const outputText = rawRecord?.output_text;
      const choices = Array.isArray(rawRecord?.choices) ? rawRecord?.choices : [];
      const firstChoice = asRecord(choices[0]);
      const firstMessage = asRecord(firstChoice?.message);
      const outputList = Array.isArray(rawRecord?.output) ? rawRecord?.output : [];
      const firstOutput = asRecord(outputList[0]);
      const markdownText =
        (typeof outputText === "string" ? outputText : null) ||
        (typeof firstMessage?.content === "string" ? firstMessage.content : null) ||
        (typeof firstOutput?.content === "string" ? firstOutput.content : null) ||
        null;
      if (markdownText) markdown = markdownText;
    } else {
      const errorText = await ocrRes.text();
      console.error("❌ OCR接口错误：", errorText);
      return NextResponse.json({ error: "OCR请求失败", details: errorText }, { status: 500 });
    }

    // 5️⃣ 返回JSON结构
    return NextResponse.json({
      success: true,
      message: "文件上传并识别成功",
      fileUrl,
      markdown,
      rawResponse: raw,
    });
  } catch (err) {
    console.error("❌ Upload OCR Error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "服务器内部错误" },
      { status: 500 }
    );
  }
}
