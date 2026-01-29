// src/app/api/admin/upload/route.ts
import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { PrismaClient } from "@prisma/client";
import { read, utils } from "xlsx";

const prisma = new PrismaClient();

// ✅ Next.js App Router 新规范
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

// ✅ 上传保存路径
const uploadDir = path.join(process.cwd(), "public/uploads");
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

export async function POST(req: Request) {
  try {
    // ✅ 解析上传文件
    const formData = await req.formData();
    const file = formData.get("file") as File;
    if (!file) return NextResponse.json({ error: "未检测到上传文件" }, { status: 400 });

    // ✅ 保存文件
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    const filename = `${Date.now()}_${file.name.replace(/\s+/g, "_")}`;
    const filePath = path.join(uploadDir, filename);
    fs.writeFileSync(filePath, buffer);
    console.log("📁 文件已保存:", filename);

    // =========================================================
    // 🧾 Excel 文件：直接解析入库
    // =========================================================
    if (filename.endsWith(".xls") || filename.endsWith(".xlsx")) {
      const workbook = read(buffer, { type: "buffer" });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
      console.log(`📊 Excel 文件解析 ${rows.length} 行数据`);

      let inserted = 0;
      for (const item of rows) {
        const record = {
          factory: (item as any).厂家 || (item as any).厂商 || "未知厂家",
          product_name: (item as any).品种 || (item as any).名称 || null,
          specification: (item as any).规格 || null,
          thickness: (item as any).厚度 || null,
          quantity: parseFloat((item as any).件数 || 0),
          weight: parseFloat((item as any).重量 || 0),
          tax_price: parseFloat((item as any).含税价 || 0),
          net_price: parseFloat((item as any).不含税价 || 0),
          uploader: "Excel导入",
          source: "upload-excel",
          extra_data: item as any,
        };
        await prisma.productprice.create({ data: record });
        inserted++;
      }

      return NextResponse.json({
        ok: true,
        type: "excel",
        message: `✅ 成功导入 ${inserted} 条 Excel 数据。`,
        total: rows.length,
      });
    }

    // =========================================================
    // 🧠 图片 / PDF：AI 识别模式（通义千问 qwen-vl-max）
    // =========================================================
    console.log("🧠 调用通义千问识别表格...");

    const base64Data = `data:image/png;base64,${buffer.toString("base64")}`;
    const qwenRes = await fetch(
      `${process.env.QWEN_BASE_URL || "https://dashscope.aliyuncs.com/compatible-mode/v1"}/chat/completions`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.QWEN_API_KEY}`,
        },
        body: JSON.stringify({
          model: process.env.QWEN_MODEL_BILL || "qwen-vl-max",
          messages: [
            {
              role: "user",
              content: [
                { type: "image_url", image_url: { url: base64Data } },
                {
                  type: "text",
                  text: `
你是一位钢铁行业表格识别专家。
请识别以下图片/文件中的表格内容，输出字段：
["品种","规格","厂家","厚度","件数","重量","含税价","不含税价"]
要求输出为标准 JSON 数组，不要额外解释。
`,
                },
              ],
            },
          ],
          response_format: { type: "json_object" },
        }),
      }
    );

    const qwenData = await qwenRes.json();
    console.log("🧩 模型响应：", JSON.stringify(qwenData, null, 2));

    const aiText =
      (qwenData as any).output_text ||
      ((qwenData as any).choices?.[0]?.message as any)?.content ||
      ((qwenData as any).output?.choices?.[0]?.message as any)?.content ||
      "";

    let parsedData: unknown[] = [];
    try {
      const match = aiText.match(/\[.*\]|\{.*\}/s);
      if (match) parsedData = JSON.parse(match[0]);
    } catch (err) {
      console.error("❌ JSON 解析失败:", err);
    }

    // ✅ AI识别结果入库
    let inserted = 0;
    if (parsedData.length > 0) {
      for (const item of parsedData) {
        const record = {
          product_name: (item as any).品种 || (item as any).名称 || null,
          factory: (item as any).厂家 || "未知厂家",
          specification: (item as any).规格 || null,
          thickness: (item as any).厚度 || null,
          quantity: parseFloat((item as any).件数 || 0),
          weight: parseFloat((item as any).重量 || 0),
          tax_price: parseFloat((item as any).含税价 || 0),
          net_price: parseFloat((item as any).不含税价 || 0),
          uploader: "AI识别",
          source: "qwen-vl-max",
          extra_data: item as any,
        };
        await prisma.productprice.create({ data: record });
        inserted++;
      }
    }

    return NextResponse.json({
      ok: true,
      type: "ai",
      message: `✅ 成功识别并入库 ${inserted} 条记录。`,
      total: parsedData.length,
    });
  } catch (error: any) {
    console.error("❌ Upload Error:", error);
    return NextResponse.json({ error: (error as Error).message || "服务器异常" }, { status: 500 });
  }
}
