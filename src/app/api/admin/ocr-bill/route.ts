// ✅ 文件路径：src/app/api/admin/ocr-bill/route.ts
import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import formidable from "formidable";

export const runtime = "nodejs"; // ✅ 必须用 Node 环境执行

export async function POST(req: Request) {
  try {
    // ===== 1️⃣ 解析上传的文件 =====
    const form = formidable({ multiples: false });
    const uploadDir = path.join(process.cwd(), "public/uploads");
    if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

    const [, files] = await new Promise<[unknown, unknown]>((resolve, reject) => {
      form.parse(req as any, (err, fields, files) => {
        if (err) reject(err);
        else resolve([fields, files]);
      });
    });

    const file = (files as any).file?.[0] || (files as any).file;
    if (!file) return NextResponse.json({ error: "未检测到上传文件" }, { status: 400 });

    const filePath = (file as any).filepath || (file as any).anypath;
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

    const data = await res.json();

    // ===== 3️⃣ 提取结构化字段 =====
    const amount = parseFloat(((data as any).result as any).amount || 0);
    const date = ((data as any).result as any).date || new Date().toISOString().split("T")[0];
    const category = amount >= 0 ? "收入" : "支出";

    const result = {
      category,
      amount: Math.abs(amount),
      currency: "CNY",
      record_date: date,
      remark: ((data as any).result as any).note || "AI识别票据",
      file_url: fileUrl,
      source: "AliyunOCR",
    };

    return NextResponse.json({ success: true, result });
  } catch (err: any) {
    console.error("OCR Bill Error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err instanceof Error
              ? err.message
              : String(err)
            : (err instanceof Error ? err.message : String(err)) || "票据识别失败",
      },
      { status: 500 }
    );
  }
}
