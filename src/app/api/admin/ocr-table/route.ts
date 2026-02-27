// ✅ 文件路径：src/app/api/admin/ocr-table/route.ts
import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { getUploadsRoot } from "@/utils/storage";
import formidable from "formidable";
import type { IncomingMessage } from "http";

export const runtime = "nodejs";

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

    // ===== 调用阿里云表格识别API =====
    const res = await fetch("https://ocr-api.cn-shanghai.aliyuncs.com/ocrservice/ocr_table", {
      method: "POST",
      headers: {
        Authorization: `APPCODE ${process.env.ALIYUN_APP_CODE}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        image_url: `${process.env.NEXT_PUBLIC_SITE_URL}${fileUrl}`,
        return_format: "csv",
      }),
    });

    const data = (await res.json()) as unknown;

    // ===== 提取 CSV 或表格结构 =====
    const dataRecord = asRecord(data);
    const resultRecord = asRecord(dataRecord?.result);
    const tables = Array.isArray(resultRecord?.tables) ? resultRecord?.tables : [];
    const firstTable = asRecord(tables[0]);
    const csv = typeof firstTable?.csv === "string" ? firstTable.csv : "";
    const table = Array.isArray(firstTable?.cells) ? firstTable.cells : [];

    return NextResponse.json({
      success: true,
      fileUrl,
      csv,
      table,
      message: "价格表识别成功",
    });
  } catch (err) {
    console.error("OCR Table Error:", err);
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "价格表识别失败",
      },
      { status: 500 }
    );
  }
}
