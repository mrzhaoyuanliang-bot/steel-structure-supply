// src/utils/storage.ts
/**
 * 本地文件上传工具（已移除 OSS 依赖）
 * 使用本地 /uploads 静态目录
 */

import fs from "fs";
import path from "path";
import sharp from "sharp";

export function getUploadsRoot(): string {
  const envRoot = process.env.UPLOADS_ROOT;
  if (envRoot && envRoot.trim()) return envRoot.trim();
  return path.join(process.cwd(), "public", "uploads");
}

function normalizeUploadDir(uploadDir: string): string {
  let dir = uploadDir.trim().replace(/^\/+/, "");
  if (!dir || dir === "uploads") return "";
  if (dir.startsWith("uploads/")) dir = dir.slice("uploads/".length);
  return dir;
}

function resolveUploadsPath(filePath: string): string | null {
  if (!filePath.startsWith("/uploads/")) return null;
  const rel = filePath.replace(/^\/uploads\//, "");
  return path.join(getUploadsRoot(), rel);
}

// --------------------------------------------------
// 1. 上传核心函数（本地）
// --------------------------------------------------
export async function uploadFileToOSS(
  buffer: Buffer,
  originalFilename: string,
  uploadDir: string = "uploads"
): Promise<string> {
  // 确保上传目录存在
  const normalizedDir = normalizeUploadDir(uploadDir);
  const fullUploadDir = path.join(getUploadsRoot(), normalizedDir);
  if (!fs.existsSync(fullUploadDir)) {
    fs.mkdirSync(fullUploadDir, { recursive: true });
  }

  // 生成唯一文件名
  const ext = originalFilename.split(".").pop() || "bin";
  const uniqueFilename = `${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
  const filePath = path.join(fullUploadDir, uniqueFilename);

  try {
    const extLower = `.${ext}`.toLowerCase();
    const isRasterImage = [".jpg", ".jpeg", ".png", ".webp"].includes(extLower);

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
        } else {
          await img.webp({ quality: 75 }).toFile(filePath);
        }
      } catch {
        fs.writeFileSync(filePath, buffer);
      }
    } else {
      fs.writeFileSync(filePath, buffer);
    }
    const relPath = `/uploads/${normalizedDir ? `${normalizedDir}/` : ""}${uniqueFilename}`;
    try {
      const stat = fs.statSync(filePath);
      if (!stat.isFile() || stat.size <= 0) {
        throw new Error("saved file invalid");
      }
    } catch (verifyErr) {
      console.error("❌ 本地文件落盘校验失败:", verifyErr);
      throw new Error("文件上传失败。");
    }

    console.log("✅ 文件已保存到本地:", uniqueFilename);
    return relPath;
  } catch (error: unknown) {
    console.error("❌ 本地文件保存失败:", error);
    throw new Error("文件上传失败。");
  }
}

// --------------------------------------------------
// 2. 删除核心函数（本地）
// --------------------------------------------------
export async function deleteFileFromOSS(filePath: string): Promise<void> {
  try {
    if (filePath.startsWith("/uploads/") || filePath.startsWith("/images/")) {
      const fullPath = filePath.startsWith("/uploads/")
        ? resolveUploadsPath(filePath)
        : path.join(process.cwd(), "public", filePath);
      if (!fullPath) return;
      if (fs.existsSync(fullPath)) {
        fs.unlinkSync(fullPath);
        console.log("✅ 本地文件已删除:", filePath);
      }
    }
  } catch (error) {
    console.warn(`⚠️ Warning: Failed to delete local file ${filePath}`, error);
  }
}

// --------------------------------------------------
// 3. URL 处理（本地资源直接返回）
// --------------------------------------------------
function isLocalPublicAsset(u: string) {
  // Next public 资源
  if (u.startsWith("/images/")) return true;

  // 本地静态目录
  if (u.startsWith("/uploads/")) return true;

  // 线上静态目录（比如 https://gangxintong.com/uploads/xxx）
  try {
    const url = new URL(u);
    if (url.pathname.startsWith("/uploads/")) return true;
    if (url.pathname.startsWith("/images/")) return true;
  } catch {
    // ignore
  }

  return false;
}

/**
 * 本地资源直接返回原 URL（无需签名）
 */
export async function signUrlFromOssUrl(url: string, expires: number = 3600): Promise<string> {
  void expires;
  if (isLocalPublicAsset(url)) return url;
  return url;
}
