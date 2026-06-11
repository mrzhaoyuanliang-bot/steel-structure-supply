// src/app/api/admin/products/[slug]/route.ts
import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
// import fs from "fs"; // <-- 不再需要
// import path from "path"; // <-- 不再需要

import { prisma } from "@/lib/prisma";
import { PRODUCT_CATALOG } from "@/lib/productCatalog";
import { uploadFileToOSS } from "@/utils/storage"; // ✅ 导入本地上传工具
import { deleteFileFromOSS } from "@/utils/storage";
import { buildProductDescription } from "@/lib/content/productDescription";
import { buildProductDescriptionPrompt } from "@/lib/content/productDescription";
import { callQwenChat } from "@/lib/ai/qwen";
import { buildProductSlugBase, ensureUniqueProductSlug } from "@/lib/seo/productSlug";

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

function resolveCatalogProduct(input: {
  name?: string | null;
  productType?: string | null;
  category?: string | null;
}) {
  const category = String(input.category || "").trim();
  if (category) {
    const byCategoryCode = PRODUCT_CATALOG.find((item) => item.code === category);
    if (byCategoryCode) return byCategoryCode;
  }

  const productType = String(input.productType || "").trim();
  if (productType) {
    const byCode = PRODUCT_CATALOG.find((item) => item.code === productType);
    if (byCode) return byCode;
  }

  const name = String(input.name || "").trim();
  if (name) {
    return (
      PRODUCT_CATALOG.find((item) => item.label === name) ||
      PRODUCT_CATALOG.find((item) => name.includes(item.label)) ||
      null
    );
  }

  return null;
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
    let data: Record<string, unknown> = {};

    // multipart 表单
    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const shouldRemoveMainImage = formData.get("remove_main_image") === "1";

      data = {
        name: getStringFromForm(formData, "name", product.name),
        category: getStringFromForm(formData, "category", product.category),
        spec: getStringFromForm(formData, "spec", product.spec || ""),
        material: getStringFromForm(formData, "material", product.material || ""),
        standard: getStringFromForm(formData, "standard", product.standard || ""),
        origin: getStringFromForm(formData, "origin", product.origin || ""),
        features: getStringFromForm(formData, "features", product.features || ""),
        description: getStringFromForm(formData, "description", product.description || ""),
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
      } else if (shouldRemoveMainImage) {
        data.main_image = "/images/default-product.webp";
        data.main_image_thumb = "/images/default-product.webp";
      } else {
        // 如果没有上传新主图，但用户可能在编辑时清空了main_image，需要规范化现有路径
        const dataMainImage = getStringValue(data.main_image);
        if (dataMainImage) {
          data.main_image = normalizePath(dataMainImage);
        }
        const dataMainThumb = getStringValue(data.main_image_thumb);
        if (dataMainThumb) {
          data.main_image_thumb = normalizePath(dataMainThumb);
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
      const json = (await req.json()) as Record<string, unknown>;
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
    const finalMainImage = normalizePath(getStringValue(data.main_image) || product.main_image);
    let finalThumb = normalizePath(
      getStringValue(data.main_image_thumb) || product.main_image_thumb
    );
    if (!finalThumb && finalMainImage) {
      finalThumb = finalMainImage; // thumb为空时使用main_image
    }

    const descriptionRaw = String(data.description ?? "").trim();
    let finalDescription = descriptionRaw;
    if (!finalDescription && !product.description) {
      try {
        const prompt = buildProductDescriptionPrompt({
          id,
          name: (data.name as string) || product.name,
          spec: (data.spec as string) || product.spec,
          material: (data.material as string) || product.material,
          standard: (data.standard as string) || product.standard,
          origin: (data.origin as string) || product.origin,
          features: (data.features as string) || product.features,
          productType: product.productType || null,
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
          name: (data.name as string) || product.name,
          spec: (data.spec as string) || product.spec,
          material: (data.material as string) || product.material,
          standard: (data.standard as string) || product.standard,
          origin: (data.origin as string) || product.origin,
          features: (data.features as string) || product.features,
          productType: product.productType || null,
        });
      }
    }
    finalDescription = clampDescription(finalDescription);

    const nextName = (data.name as string) || product.name;
    const nextSpec = (data.spec as string) || product.spec;
    const nextMaterial = (data.material as string) || product.material;
    const nextStandard = (data.standard as string) || product.standard;
    const catalogMatch = resolveCatalogProduct({
      name: nextName,
      productType: (data.productType as string | undefined) || null,
      category: (data.category as string | undefined) || null,
    });
    const nextProductType = catalogMatch?.code || product.productType || null;
    const nextCategory = catalogMatch?.category || product.category;
    const nextSpecJson = (data.spec_json ?? product.spec_json) as Prisma.InputJsonValue;
    const nextGallery = (data.gallery ?? product.gallery) as Prisma.InputJsonValue;

    const previousSlug = String(product.slug || "").trim();
    const hasCoreSlugChange =
      String(nextName || "").trim() !== String(product.name || "").trim() ||
      String(nextSpec || "").trim() !== String(product.spec || "").trim() ||
      String(nextProductType || "").trim() !== String(product.productType || "").trim();

    let nextSlug = previousSlug;
    if (hasCoreSlugChange || !previousSlug) {
      const slugBase = buildProductSlugBase({
        name: nextName,
        category: nextCategory,
        spec: nextSpec,
        material: nextMaterial,
        standard: nextStandard,
        productType: nextProductType,
      });
      nextSlug = await ensureUniqueProductSlug(slugBase, async (candidate) => {
        const hit = await prisma.product.findFirst({
          where: { slug: candidate, NOT: { id } },
          select: { id: true },
        });
        return !!hit;
      });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.product.update({
        where: { id },
        data: {
          slug: nextSlug,
          name: nextName,
          category: nextCategory,
          spec: nextSpec,
          spec_json: nextSpecJson,
          material: nextMaterial,
          standard: nextStandard,
          productType: nextProductType,
          origin: (data.origin as string) || product.origin,
          features: (data.features as string) || product.features,
          description: finalDescription,
          main_image: finalMainImage,
          main_image_thumb: finalThumb,
          gallery: nextGallery,
        },
      });

      if (hasCoreSlugChange && previousSlug && previousSlug !== nextSlug) {
        await tx.productslugredirect.upsert({
          where: { oldSlug: previousSlug },
          create: {
            productId: id,
            oldSlug: previousSlug,
            newSlug: nextSlug,
          },
          update: {
            productId: id,
            newSlug: nextSlug,
          },
        });

        await tx.productslugredirect.updateMany({
          where: { productId: id, newSlug: previousSlug },
          data: { newSlug: nextSlug },
        });
      }

      return row;
    });

    return NextResponse.json({ ok: true, item: updated, msg: "更新成功" });
  } catch (err: unknown) {
    console.error("❌ PUT /admin/products/[slug] error:", err);
    return NextResponse.json({ ok: false, msg: getErrorMessage(err) }, { status: 500 });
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
    extractGallery(product.gallery).forEach((p) => imagesToDelete.add(p));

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
  } catch (err: unknown) {
    console.error("❌ DELETE /admin/products/[slug] error:", err);
    return NextResponse.json({ ok: false, msg: getErrorMessage(err) }, { status: 500 });
  }
}

function getStringFromForm(formData: FormData, key: string, fallback: string): string {
  const value = formData.get(key);
  return String(value ?? fallback).trim();
}

function getStringValue(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const s = String(value).trim();
  return s ? s : null;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message || "服务器错误";
  if (typeof error === "string") return error;
  return "服务器错误";
}
