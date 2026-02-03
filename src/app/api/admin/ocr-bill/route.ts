// ✅ 文件路径：src/app/api/admin/ocr-bill/route.ts
import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { getUploadsRoot } from "@/utils/storage";
import formidable from "formidable";
import type { IncomingMessage } from "http";

export const runtime = "nodejs"; // ✅ 必须用 Node 环境执行

type LooseRecord = Record<string, unknown>;
type FormFiles = Record<string, formidable.File | formidable.File[] | undefined>;

const asRecord = (value: unknown): LooseRecord | null =>
  value && typeof value === "object" ? (value as LooseRecord) : null;

const getFilePath = (file: formidable.File) => {
  const fileRecord = asRecord(file) || {};
  const anypath = typeof fileRecord.anypath === "string" ? fileRecord.anypath : "";
  return file.filepath || anypath || "";
};

export async function POST(req: Request) {
  try {
    // ===== 1️⃣ 解析上传的文件 =====
    const form = formidable({ multiples: false });
    const uploadDir = getUploadsRoot();
    if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

    const [, files] = await new Promise<[unknown, FormFiles]>((resolve, reject) => {
      form.parse(req as unknown as IncomingMessage, (err, fields, files) => {
        if (err) reject(err);
        else resolve([fields, files]);
      });
    });

    const fileEntry = files.file;
    const file = Array.isArray(fileEntry) ? fileEntry[0] : fileEntry;
    if (!file) return NextResponse.json({ error: "未检测到上传文件" }, { status: 400 });

    const filePath = getFilePath(file);
    const fileName = path.basename(file.originalFilename || filePath);
    const fileUrl = `/uploads/${fileName}`;

    // ===== 2️⃣ 调用阿里云 OCR 识别 =====
    const res = await fetch("https://ocr-api.cn-shanghai.aliyuncs.com/ocrservice/ocr_bills", {
      method: "POST",
      headers: {
        Authorization: `APPCODE ${process.env.ALIYUN_APP_CODE}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        image_url: `${process.env.NEXT_PUBLIC_SITE_URL}${fileUrl}`,
        type: "financial_receipt",
      }),
    });

    const data = (await res.json()) as unknown;

    // ===== 3️⃣ 提取结构化字段 =====
    const dataRecord = asRecord(data);
    const resultRecord = asRecord(dataRecord?.result);
    const amount = parseFloat(String(resultRecord?.amount || 0));
    const date =
      (typeof resultRecord?.date === "string" && resultRecord.date) ||
      new Date().toISOString().split("T")[0];
    const category = amount >= 0 ? "收入" : "支出";

    const result = {
      category,
      amount: Math.abs(amount),
      currency: "CNY",
      record_date: date,
      remark: (typeof resultRecord?.note === "string" && resultRecord.note) || "AI识别票据",
      file_url: fileUrl,
      source: "AliyunOCR",
    };

    return NextResponse.json({ success: true, result });
  } catch (err) {
    console.error("OCR Bill Error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : typeof err === "string" ? err : "票据识别失败",
      },
      { status: 500 }
    );
  }
}
