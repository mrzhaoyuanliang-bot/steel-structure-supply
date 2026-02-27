// src/app/api/admin/upload/route.ts
import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { Prisma, PrismaClient } from "@prisma/client";
import { read, utils } from "xlsx";
import { getUploadsRoot } from "@/utils/storage";

const prisma = new PrismaClient();

// ✅ Next.js App Router 新规范
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

// ✅ 上传保存路径
const uploadDir = getUploadsRoot();
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

type LooseRecord = Record<string, unknown>;

const asRecord = (value: unknown): LooseRecord | null =>
  value && typeof value === "object" ? (value as LooseRecord) : null;

const pickField = (obj: unknown, ...keys: string[]): unknown => {
  const record = asRecord(obj);
  if (!record) return null;
  for (const key of keys) {
    if (key in record) return record[key];
  }
  return null;
};

const toNumber = (value: unknown, fallback = 0) => {
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) ? num : fallback;
};

const toStringOrNull = (value: unknown): string | null => {
  if (value == null) return null;
  const str = String(value).trim();
  return str ? str : null;
};

const toStringOrDefault = (value: unknown, fallback: string): string => {
  const str = toStringOrNull(value);
  return str ?? fallback;
};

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
        const row = asRecord(item);
        const record = {
          factory: toStringOrDefault(pickField(row, "厂家", "厂商"), "未知厂家"),
          product_name: toStringOrNull(pickField(row, "品种", "名称")),
          specification: toStringOrNull(pickField(row, "规格")),
          thickness: toStringOrNull(pickField(row, "厚度")),
          quantity: toNumber(pickField(row, "件数")),
          weight: toNumber(pickField(row, "重量")),
          tax_price: toNumber(pickField(row, "含税价")),
          net_price: toNumber(pickField(row, "不含税价")),
          uploader: "Excel导入",
          source: "upload-excel",
          extra_data: (row || item) as Prisma.InputJsonValue,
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

    const qwenData = (await qwenRes.json()) as unknown;
    console.log("🧩 模型响应：", JSON.stringify(qwenData, null, 2));

    const qwenRecord = asRecord(qwenData);
    const outputText = qwenRecord?.output_text;
    const choices = Array.isArray(qwenRecord?.choices) ? qwenRecord?.choices : [];
    const outputChoices = Array.isArray(asRecord(qwenRecord?.output)?.choices)
      ? (asRecord(qwenRecord?.output)?.choices as unknown[])
      : [];
    const choiceContent = asRecord(choices[0])?.message
      ? asRecord(asRecord(choices[0])?.message)?.content
      : null;
    const outputChoiceContent = asRecord(outputChoices[0])?.message
      ? asRecord(asRecord(outputChoices[0])?.message)?.content
      : null;

    const aiText =
      (typeof outputText === "string" ? outputText : null) ||
      (typeof choiceContent === "string" ? choiceContent : null) ||
      (typeof outputChoiceContent === "string" ? outputChoiceContent : null) ||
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
        const row = asRecord(item);
        const record = {
          product_name: toStringOrNull(pickField(row, "品种", "名称")),
          factory: toStringOrDefault(pickField(row, "厂家"), "未知厂家"),
          specification: toStringOrNull(pickField(row, "规格")),
          thickness: toStringOrNull(pickField(row, "厚度")),
          quantity: toNumber(pickField(row, "件数")),
          weight: toNumber(pickField(row, "重量")),
          tax_price: toNumber(pickField(row, "含税价")),
          net_price: toNumber(pickField(row, "不含税价")),
          uploader: "AI识别",
          source: "qwen-vl-max",
          extra_data: (row || item) as Prisma.InputJsonValue,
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
  } catch (error) {
    console.error("❌ Upload Error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "服务器异常" },
      { status: 500 }
    );
  }
}
