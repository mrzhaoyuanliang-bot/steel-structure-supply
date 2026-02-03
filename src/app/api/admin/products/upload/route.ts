// src/app/api/admin/products/upload/route.ts
import { NextResponse } from "next/server";
import { Buffer } from "buffer";
import path from "path";
import fs from "fs/promises";
import crypto from "crypto";
import { getUploadsRoot } from "@/utils/storage";

export const runtime = "nodejs";

// 上传目录：public/uploads/general
const UPLOAD_DIR = path.join(getUploadsRoot(), "general");

const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/svg+xml",
  "application/pdf",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain",
]);

function safeExtFromMime(mime: string) {
  const map: Record<string, string> = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
    "image/svg+xml": ".svg",
    "application/pdf": ".pdf",
    "application/vnd.ms-excel": ".xls",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
    "text/plain": ".txt",
  };
  return map[mime] || "";
}

function sanitizeBaseName(name: string) {
  const base = path.basename(name || "upload").replace(/\s+/g, "_");
  return base.replace(/[^a-zA-Z0-9._-]/g, "");
}

async function ensureDir() {
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
}

/**
 * 保存文件到 public/uploads/general
 * 返回：/uploads/general/filename.ext
 */
async function saveFileLocal(file: File) {
  if (!file || !(file instanceof File) || file.size <= 0) return null;

  const mime = file.type || "";
  // 你也可以把这行改成：if (mime && !ALLOWED_MIME.has(mime)) ...（允许 mime 为空）
  if (mime && !ALLOWED_MIME.has(mime)) {
    throw new Error(`不支持的文件类型：${mime}`);
  }

  await ensureDir();

  const bytes = Buffer.from(await file.arrayBuffer());

  const original = sanitizeBaseName(file.name);
  const originalExt = path.extname(original);
  const ext = originalExt || safeExtFromMime(mime) || "";
  const baseNoExt = originalExt ? path.basename(original, originalExt) : original;

  const stamp = Date.now();
  const rand = crypto.randomBytes(6).toString("hex");
  const filename = `${stamp}_${rand}_${baseNoExt}${ext}`;

  const absPath = path.join(UPLOAD_DIR, filename);
  await fs.writeFile(absPath, bytes);

  return `/uploads/general/${filename}`;
}

export async function POST(req: Request) {
  try {
    // TODO: 权限校验（建议至少限制管理员）
    const form = await req.formData();
    const file = form.get("file") as File | null;

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ ok: false, msg: "未收到有效文件" }, { status: 400 });
    }

    const url = await saveFileLocal(file);
    if (!url) {
      return NextResponse.json({ ok: false, msg: "上传失败：文件为空" }, { status: 400 });
    }

    return NextResponse.json({ ok: true, url });
  } catch (err) {
    console.error("❌ Upload API error:", err);
    return NextResponse.json(
      { ok: false, msg: err instanceof Error ? err.message : "上传失败" },
      { status: 500 }
    );
  }
}
