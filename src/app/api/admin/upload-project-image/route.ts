// src/app/api/admin/upload-project-image/route.ts
import { NextResponse } from "next/server";
import path from "path";
import fs from "fs";
import { promises as fsp } from "fs";
import sharp from "sharp";
import { getUploadsRoot } from "@/utils/storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

type UploadType = "covers" | "gallery";

const ROOT_DIR = path.join(getUploadsRoot(), "projects");
const COVER_DIR = path.join(ROOT_DIR, "covers");
const GALLERY_DIR = path.join(ROOT_DIR, "gallery");

function ensureDirs() {
  if (!fs.existsSync(ROOT_DIR)) fs.mkdirSync(ROOT_DIR, { recursive: true });
  if (!fs.existsSync(COVER_DIR)) fs.mkdirSync(COVER_DIR, { recursive: true });
  if (!fs.existsSync(GALLERY_DIR)) fs.mkdirSync(GALLERY_DIR, { recursive: true });
}

function pickType(input: unknown): UploadType {
  const s = String(input || "")
    .trim()
    .toLowerCase();
  return s === "covers" ? "covers" : "gallery";
}

function safeBaseName(name: string) {
  // 只保留安全字符，避免路径穿越/奇怪字符
  const base = (name || "image")
    .replace(/\\/g, "/")
    .split("/")
    .pop()!
    .replace(/\s+/g, "_")
    .replace(/[^a-zA-Z0-9._-]/g, "_");

  // 防止空名
  return base.length ? base : "image";
}

function extFromMimeOrName(mime: string, filename: string) {
  const m = (mime || "").toLowerCase();
  if (m === "image/jpeg") return ".jpg";
  if (m === "image/png") return ".png";
  if (m === "image/webp") return ".webp";
  if (m === "image/gif") return ".gif";

  // fallback: 从文件名取扩展名
  const ext = path.extname(filename || "").toLowerCase();
  if ([".jpg", ".jpeg", ".png", ".webp", ".gif"].includes(ext))
    return ext === ".jpeg" ? ".jpg" : ext;

  // 最后兜底
  return ".png";
}

export async function POST(req: Request) {
  try {
    ensureDirs();

    const formData = await req.formData();

    const file = formData.get("file") as File | null;
    if (!file) {
      return NextResponse.json({ ok: false, error: "未检测到上传文件 file" }, { status: 400 });
    }

    const type = pickType(formData.get("type"));
    const dir = type === "covers" ? COVER_DIR : GALLERY_DIR;

    // 基本类型校验（只允许图片）
    const mime = String(file.type || "").toLowerCase();
    const filename0 = safeBaseName(file.name || "image");
    const ext = extFromMimeOrName(mime, filename0);

    const isImage =
      mime.startsWith("image/") ||
      [".jpg", ".jpeg", ".png", ".webp", ".gif"].includes(path.extname(filename0).toLowerCase());

    if (!isImage) {
      return NextResponse.json(
        { ok: false, error: "仅支持图片上传（jpg/png/webp/gif）" },
        { status: 400 }
      );
    }

    // 读取并保存
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // 可选：简单大小限制（例如 8MB）
    const MAX = 8 * 1024 * 1024;
    if (buffer.length > MAX) {
      return NextResponse.json({ ok: false, error: "图片过大（最大 8MB）" }, { status: 400 });
    }

    const stamp = Date.now();
    const rand = Math.random().toString(16).slice(2, 8);
    const baseNoExt = safeBaseName(filename0).replace(path.extname(filename0), "");
    const finalName = `${stamp}_${rand}_${baseNoExt}${ext}`;
    const filePath = path.join(dir, finalName);

    await fsp.writeFile(filePath, buffer);

    // 生成缩略图（仅对封面图）
    let thumbUrl: string | undefined;
    if (type === "covers" && mime.startsWith("image/")) {
      try {
        const baseNoExt = safeBaseName(filename0).replace(path.extname(filename0), "");
        const thumbFilename = `thumb_${baseNoExt}.webp`;
        const thumbPath = path.join(dir, thumbFilename);

        await sharp(buffer)
          .resize(640, null, {
            withoutEnlargement: true,
            fit: "inside",
          })
          .rotate()
          .webp({ quality: 70 })
          .toFile(thumbPath);

        thumbUrl = `/uploads/projects/${type}/${thumbFilename}`;
        console.log("🖼️ 项目封面缩略图已生成:", thumbUrl);
      } catch (thumbError) {
        console.warn("⚠️ 项目封面缩略图生成失败:", thumbError);
      }
    }

    // 返回可直接用于 <Image src="..."> 的路径
    const url = `/uploads/projects/${type}/${finalName}`;

    return NextResponse.json({
      ok: true,
      type,
      filename: finalName,
      url,
      thumbUrl, // 仅封面图会有缩略图
    });
  } catch (error) {
    console.error("❌ upload-project-image error:", error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "服务器异常" },
      { status: 500 }
    );
  }
}
