// src/app/api/admin/products/[slug]/route.ts
import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";
// import fs from "fs"; // <-- 不再需要
// import path from "path"; // <-- 不再需要

import { uploadFileToOSS } from "@/utils/storage"; // ✅ 导入本地上传工具
import { deleteFileFromOSS } from "@/utils/storage";
import sharp from "sharp";
import path from "path";
import fs from "fs/promises";
import crypto from "crypto";
import { buildProductDescription } from "@/lib/content/productDescription";
import { buildProductDescriptionPrompt } from "@/lib/content/productDescription";
import { callQwenChat } from "@/lib/ai/qwen";

const prisma = new PrismaClient();

async function verifyLocalFileSaved(absPath: string) {
  const stat = await fs.stat(absPath);
  if (!stat.isFile() || stat.size <= 0) {
    throw new Error("图片写入失败");
  }
}

// --------------------------------------------------
// ✅ 替换旧的 saveFile：文件上传到本地存储的新逻辑
// --------------------------------------------------
async function saveFileToLocal(file: File, uploadType: "main" | "gallery" = "main") {
  const bytes = await file.arrayBuffer();
  const buffer = Buffer.from(bytes);

  // 本地存储的目标目录
  const uploadDir = `uploads/products/${uploadType}`;

  // 调用我们封装的本地工具函数
  const localUrl = await uploadFileToOSS(buffer, file.name, uploadDir);

  return localUrl;
}

function clampDescription(s: string, minLen = 150, maxLen = 300) {
  const t = String(s || "").trim();
  if (!t) return "";
  if (t.length > maxLen) return `${t.slice(0, Math.max(0, maxLen - 3))}...`;
  if (t.length >= minLen) return t;
  return t;
}

// 🖼️ 为主图生成缩略图的函数
async function generateThumbForMainImage(
  buffer: Buffer,
  originalName: string,
  uploadDir: string
): Promise<string | null> {
  try {
    const baseName = path.basename(originalName, path.extname(originalName));
    const thumbFilename = `thumb_${baseName}.webp`;

    // 确保目录存在
    const fullDir = path.join(process.cwd(), "public", uploadDir);
    await fs.mkdir(fullDir, { recursive: true });

    const thumbPath = path.join(fullDir, thumbFilename);

    await sharp(buffer)
      .resize(640, null, {
        withoutEnlargement: true,
        fit: "inside",
      })
      .rotate()
      .webp({ quality: 70 })
      .toFile(thumbPath);

    await verifyLocalFileSaved(thumbPath);

    const thumbUrl = `/${uploadDir}/${thumbFilename}`;
    console.log("🖼️ 主图缩略图已生成:", thumbUrl);
    return thumbUrl;
  } catch (thumbError) {
    console.warn("⚠️ 主图缩略图生成失败:", thumbError);
    return null;
  }
}

async function generateThumbByUrl(buffer: Buffer, rawUrl: string, maxWidth: number) {
  try {
    const cleanUrl = String(rawUrl || "").split("?")[0].split("#")[0];
    if (!cleanUrl.startsWith("/")) return null;

    const rel = cleanUrl.replace(/^\/+/, "");
    const abs = path.join(process.cwd(), "public", rel);
    const dir = path.dirname(abs);
    await fs.mkdir(dir, { recursive: true });

    const ext = path.extname(abs);
    const base = path.basename(abs, ext);
    if (!base) return null;

    const thumbFilename = `thumb_${base}.webp`;
    const thumbPath = path.join(dir, thumbFilename);

    await sharp(buffer)
      .resize(maxWidth, null, {
        withoutEnlargement: true,
        fit: "inside",
      })
      .rotate()
      .webp({ quality: 70 })
      .toFile(thumbPath);

    await verifyLocalFileSaved(thumbPath);

    const urlDir = cleanUrl.slice(0, cleanUrl.length - path.basename(cleanUrl).length);
    return `${urlDir}${thumbFilename}`;
  } catch (e) {
    console.warn("⚠️ 附图缩略图生成失败:", e);
    return null;
  }
}

/* --------------------------------------------------
 * 解析路径里的 “slug 或 id”
 * -------------------------------------------------- */
function parseSlugOrId(raw: string) {
  if (!raw) return { id: null as number | null, slug: null as string | null };

  const trimmed = raw.trim();

  // 纯数字：直接按 id
  if (/^\d+$/.test(trimmed)) {
    return { id: Number(trimmed), slug: null };
  }

  // product-16 / p-16 这样的兼容形式
  const m = trimmed.match(/^(?:product-|p-)(\d+)$/i);
  if (m) {
    return { id: Number(m[1]), slug: null };
  }

  // 其他当作 slug
  return { id: null, slug: trimmed };
}

/**
 * 规范化图片路径：确保非http开头的路径以 / 开头
 */
function normalizePath(imagePath: string | null | undefined): string | null {
  if (!imagePath) return null;
  const path = String(imagePath).trim();
  if (!path) return null;
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  return path.startsWith("/") ? path : `/${path}`;
}

// ✅ 公共查询函数：优先用 id，没 id 再用 slug
async function findProductBySlugOrId(raw: string) {
  const { id, slug } = parseSlugOrId(raw);

  // ⭐ 优先 ID
  if (id) {
    return prisma.product.findUnique({
      where: { id },
      include: {
        quote: { orderBy: { createdAt: "desc" }, take: 1 },
        productprice: {
          orderBy: { createdAt: "desc" },
          take: 50,
        },
      },
    });
  }

  // ⭐ slug
  if (slug) {
    return prisma.product.findUnique({
      where: { slug },
      include: {
        quote: { orderBy: { createdAt: "desc" }, take: 1 },
        productprice: {
          orderBy: { createdAt: "desc" },
          take: 50,
        },
      },
    });
  }

  return null;
}

function extractGallery(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((v) => String(v || "").trim()).filter(Boolean);
  }
  if (typeof value === "string") {
    const raw = value.trim();
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((v) => String(v || "").trim()).filter(Boolean);
      }
    } catch {
      // fallthrough
    }
    return raw
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean);
  }
  return [];
}

/* =========================================
 * GET /api/admin/products/[slug] (不变)
 * ======================================= */
export async function GET(req: Request, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;

    const product = await findProductBySlugOrId(slug);

    if (!product) {
      return NextResponse.json({ ok: false, message: "未找到该产品" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, item: product });
  } catch (err) {
    console.error("后台产品详情接口错误:", err);
    return NextResponse.json({ ok: false, message: "服务器错误" }, { status: 500 });
  }
}

/* =========================================
 * PUT /api/admin/products/[slug]
 * 表单更新（支持图片、兼容 id / slug + spec_json）
 * ======================================= */
export async function PUT(req: Request, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;

    const product = await findProductBySlugOrId(slug);
    if (!product) {
      return NextResponse.json({ ok: false, msg: "要更新的产品不存在" }, { status: 404 });
    }

    const id = product.id;
    const contentType = req.headers.get("content-type") || "";
    let data: any = {};

    // multipart 表单
    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();

      data = {
        name: String(formData.get("name") || product.name),
        category: String(formData.get("category") || product.category),
        spec: String(formData.get("spec") || product.spec || ""),
        material: String(formData.get("material") || product.material || ""),
        standard: String(formData.get("standard") || product.standard || ""),
        origin: String(formData.get("origin") || product.origin || ""),
        features: String(formData.get("features") || product.features || ""),
        description: String(formData.get("description") || product.description || ""),
      };

      const specJsonRaw = formData.get("spec_json");
      if (specJsonRaw) {
        try {
          data.spec_json = JSON.parse(String(specJsonRaw));
        } catch (e) {
          console.warn("⚠️ spec_json 解析失败：", e);
          data.spec_json = product.spec_json;
        }
      }

      // ✅ 改动点 1: 主图上传使用 saveFileToLocal（不再生成缩略图）
      const mainFile = formData.get("mainImage");
      if (mainFile instanceof File && mainFile.size > 0) {
        // 保存原图并规范化路径
        const rawMainImagePath = await saveFileToLocal(mainFile, "main");
        data.main_image = normalizePath(rawMainImagePath);
        data.main_image_thumb = data.main_image; // ✅ 不再生成缩略图
      } else {
        // 如果没有上传新主图，但用户可能在编辑时清空了main_image，需要规范化现有路径
        if (data.main_image) {
          data.main_image = normalizePath(data.main_image);
        }
        if (data.main_image_thumb) {
          data.main_image_thumb = normalizePath(data.main_image_thumb);
        }
      }

      // ✅ 改动点 2: 附图上传使用 saveFileToLocal + 规范化路径
      const keepRaw = formData.get("gallery_keep");
      const hasKeepField = formData.has("gallery_keep");
      let keepGallery: string[] = [];
      if (keepRaw) {
        try {
          const parsed = JSON.parse(String(keepRaw));
          if (Array.isArray(parsed)) {
            keepGallery = parsed
              .map((v) => normalizePath(String(v)))
              .filter((v): v is string => !!v);
          }
        } catch (e) {
          console.warn("⚠️ gallery_keep 解析失败：", e);
        }
      }

      const galleryFiles = formData.getAll("gallery");
      const galleryPaths: string[] = [];
      for (const f of galleryFiles) {
        if (f instanceof File && f.size > 0) {
          const rawPath = await saveFileToLocal(f, "gallery");
          const normalizedPath = normalizePath(rawPath);
          if (normalizedPath) galleryPaths.push(normalizedPath);
        }
      }
      if (hasKeepField) {
        data.gallery = [...keepGallery, ...galleryPaths];
      } else if (galleryPaths.length) {
        data.gallery = galleryPaths;
      }
    } else {
      // JSON 更新 (不变)
      const json = await req.json();
      data = json || {};

      if (typeof data.spec_json === "string") {
        try {
          data.spec_json = JSON.parse(data.spec_json);
        } catch {
          data.spec_json = product.spec_json;
        }
      }
    }

    // 确保图片路径规范化且thumb有兜底
    const finalMainImage = normalizePath(data.main_image || product.main_image);
    let finalThumb = normalizePath(data.main_image_thumb || product.main_image_thumb);
    if (!finalThumb && finalMainImage) {
      finalThumb = finalMainImage; // thumb为空时使用main_image
    }

    const descriptionRaw = String(data.description ?? "").trim();
    let finalDescription = descriptionRaw;
    if (!finalDescription && !product.description) {
      try {
        const prompt = buildProductDescriptionPrompt({
          id,
          name: data.name || (product.name as any),
          spec: data.spec || (product.spec as any),
          material: data.material || (product.material as any),
          standard: data.standard || (product.standard as any),
          origin: data.origin || (product.origin as any),
          features: data.features || (product.features as any),
          productType: (product as any).productType || null,
        });
        finalDescription = await callQwenChat(
          [
            { role: "system", content: "你是钢材行业内容编辑，输出对外详情描述。" },
            { role: "user", content: prompt },
          ],
          { temperature: 0.7, maxTokens: 800 }
        );
      } catch (e) {
        console.warn("⚠️ AI 描述生成失败，使用本地模板：", e);
        finalDescription = buildProductDescription({
          id,
          name: data.name || (product.name as any),
          spec: data.spec || (product.spec as any),
          material: data.material || (product.material as any),
          standard: data.standard || (product.standard as any),
          origin: data.origin || (product.origin as any),
          features: data.features || (product.features as any),
          productType: (product as any).productType || null,
        });
      }
    }
    finalDescription = clampDescription(finalDescription);

    const updated = await prisma.product.update({
      where: { id },
      data: {
        name: data.name || (product.name as any),
        category: data.category || (product.category as any),
        spec: data.spec || (product.spec as any),
        spec_json: data.spec_json || (product.spec_json as any),
        material: data.material || (product.material as any),
        standard: data.standard || (product.standard as any),
        origin: data.origin || (product.origin as any),
        features: data.features || (product.features as any),
        description: finalDescription,
        main_image: finalMainImage,
        main_image_thumb: finalThumb,
        gallery: data.gallery || (product.gallery as any),
      },
    });

    return NextResponse.json({ ok: true, item: updated, msg: "更新成功" });
  } catch (err: any) {
    console.error("❌ PUT /admin/products/[slug] error:", err);
    return NextResponse.json({ ok: false, msg: err.message }, { status: 500 });
  }
}

/* =========================================
 * DELETE /api/admin/products/[slug] (安全删除)
 * ======================================= */
export async function DELETE(req: Request, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;

    const product = await findProductBySlugOrId(slug);
    if (!product) {
      return NextResponse.json({ ok: false, msg: "要删除的产品不存在" }, { status: 404 });
    }

    const productId = product.id;

    // 检查是否存在关联数据
    const [favoritesCount, quotesCount, pricesCount, alertsCount, financeCount] = await Promise.all(
      [
        prisma.favorite.count({ where: { productId } }),
        prisma.quote.count({ where: { productId } }),
        prisma.productprice.count({ where: { productId } }),
        prisma.pricealert.count({ where: { productId } }),
        prisma.financerecord.count({ where: { productId } }),
      ]
    );

    const hasRelatedData =
      favoritesCount > 0 ||
      quotesCount > 0 ||
      pricesCount > 0 ||
      alertsCount > 0 ||
      financeCount > 0;

    if (hasRelatedData) {
      // 构建详细的关联数据信息
      const relatedInfo = [];
      if (favoritesCount > 0) relatedInfo.push(`收藏记录 ${favoritesCount} 条`);
      if (quotesCount > 0) relatedInfo.push(`报价记录 ${quotesCount} 条`);
      if (pricesCount > 0) relatedInfo.push(`价格记录 ${pricesCount} 条`);
      if (alertsCount > 0) relatedInfo.push(`价格预警 ${alertsCount} 条`);
      if (financeCount > 0) relatedInfo.push(`财务记录 ${financeCount} 条`);

      return NextResponse.json(
        {
          ok: false,
          msg: `该产品存在关联数据，无法删除：${relatedInfo.join("、")}。如需删除，请先清理相关数据或联系管理员。`,
          hasRelatedData: true,
          relatedCounts: {
            favorites: favoritesCount,
            quotes: quotesCount,
            prices: pricesCount,
            alerts: alertsCount,
            finance: financeCount,
          },
        },
        { status: 400 }
      );
    }

    const imagesToDelete = new Set<string>();
    if (product.main_image) imagesToDelete.add(String(product.main_image));
    if (product.main_image_thumb) imagesToDelete.add(String(product.main_image_thumb));
    extractGallery((product as any).gallery).forEach((p) => imagesToDelete.add(p));

    // 安全删除产品（无关联数据）
    await prisma.product.delete({ where: { id: productId } });

    // 删除本地图片（仅 /uploads 与 /images）
    for (const p of imagesToDelete) {
      try {
        await deleteFileFromOSS(p);
      } catch (e) {
        console.warn("⚠️ 删除图片失败:", p, e);
      }
    }

    return NextResponse.json({ ok: true, msg: "删除成功" });
  } catch (err: any) {
    console.error("❌ DELETE /admin/products/[slug] error:", err);
    return NextResponse.json({ ok: false, msg: err.message }, { status: 500 });
  }
}
