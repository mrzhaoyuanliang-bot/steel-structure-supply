// ✅ 文件路径：src/app/api/admin/ocr-table/route.ts
import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import formidable from "formidable";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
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

    const data = await res.json();

    // ===== 提取 CSV 或表格结构 =====
    const csv = ((data as any).result as any).tables?.[0]?.csv || "";
    const table = ((data as any).result as any).tables?.[0]?.cells || [];

    return NextResponse.json({
      success: true,
      fileUrl,
      csv,
      table,
      message: "价格表识别成功",
    });
  } catch (err: any) {
    console.error("OCR Table Error:", err);
    return NextResponse.json(
      {
        error: String(err) || "价格表识别失败",
      },
      { status: 500 }
    );
  }
}
