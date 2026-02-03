// src/app/api/admin/files/upload/route.ts
import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import sharp from "sharp";
import { getUploadsRoot } from "@/utils/storage";

// ✅ Next.js App Router 新规范
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

// ✅ 上传保存路径
const uploadDir = getUploadsRoot();
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

export async function POST(req: Request) {
  try {
    // ✅ 解析上传文件
    const formData = await req.formData();
    const file = formData.get("file") as File;
    const folder = (formData.get("folder") as string) || "general";

    if (!file) {
      return NextResponse.json({ ok: false, error: "未检测到上传文件" }, { status: 400 });
    }

    // ✅ 创建文件夹（如果不存在）
    const folderDir = path.join(uploadDir, folder);
    if (!fs.existsSync(folderDir)) {
      fs.mkdirSync(folderDir, { recursive: true });
    }

    // ✅ 保存文件
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // 生成唯一文件名
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 8);
    const fileExt = path.extname(file.name);
    const filename = `${timestamp}_${random}${fileExt}`;
    const relativePath = `/uploads/${folder}/${filename}`;
    const filePath = path.join(folderDir, filename);

    const extLower = fileExt.toLowerCase();
    const isRasterImage =
      file.type.startsWith("image/") && !file.type.includes("svg") && !file.type.includes("gif");

    if (isRasterImage) {
      try {
        const img = sharp(buffer).rotate().resize(1920, null, {
          withoutEnlargement: true,
          fit: "inside",
        });

        if (extLower === ".jpg" || extLower === ".jpeg") {
          await img.jpeg({ quality: 80, mozjpeg: true }).toFile(filePath);
        } else if (extLower === ".png") {
          await img.png({ compressionLevel: 9 }).toFile(filePath);
        } else if (extLower === ".webp") {
          await img.webp({ quality: 75 }).toFile(filePath);
        } else {
          fs.writeFileSync(filePath, buffer);
        }
      } catch {
        fs.writeFileSync(filePath, buffer);
      }
    } else {
      fs.writeFileSync(filePath, buffer);
    }
    console.log("📁 图片已保存:", relativePath);

    // 🖼️ 生成缩略图（仅对图片文件）
    let thumbUrl: string | null = null;
    if (isRasterImage) {
      try {
        const baseName = path.basename(filename, fileExt);
        const thumbFilename = `thumb_${baseName}.webp`;
        const thumbPath = path.join(folderDir, thumbFilename);
        const thumbWidth = folder === "covers" ? 640 : 360;

        await sharp(buffer)
          .resize(thumbWidth, null, {
            withoutEnlargement: true,
            fit: "inside",
          })
          .rotate() // 自动纠正方向
          .webp({ quality: 70 })
          .toFile(thumbPath);

        thumbUrl = `/uploads/${folder}/${thumbFilename}`;
        console.log("🖼️ 缩略图已生成:", thumbUrl);
      } catch (thumbError) {
        console.warn("⚠️ 缩略图生成失败:", thumbError);
        // 缩略图生成失败不影响主流程
      }
    }

    // ✅ 返回标准的图片上传响应
    return NextResponse.json({
      ok: true,
      url: relativePath,
      thumbUrl: thumbUrl,
      filename: filename,
      size: file.size,
      type: file.type,
    });
  } catch (error) {
    console.error("❌ Image Upload Error:", error);
    const errorMessage = error instanceof Error ? error.message : "上传失败";
    return NextResponse.json(
      {
        ok: false,
        error: errorMessage,
      },
      { status: 500 }
    );
  }
}
