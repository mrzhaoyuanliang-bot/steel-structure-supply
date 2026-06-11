// src/app/api/admin/products/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { PRODUCT_CATALOG } from "@/lib/productCatalog";
import { buildProductDescription } from "@/lib/content/productDescription";
import { buildProductDescriptionPrompt } from "@/lib/content/productDescription";
import { callQwenChat } from "@/lib/ai/qwen";
import { buildProductSlugBase, ensureUniqueProductSlug } from "@/lib/seo/productSlug";
import crypto from "crypto";
import path from "path";
import fs from "fs/promises";
import { Buffer } from "buffer";
import sharp from "sharp";
import { getUploadsRoot } from "@/utils/storage";

export const runtime = "nodejs";

/* ------------------------------
   拼音生成工具（无需外部库）
------------------------------ */
function toPinyinSimple(input: string) {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\w]/g, "")
    .toLowerCase();
}

/* ------------------------------
   ✅ 统一上传目录：main + gallery
------------------------------ */
const MAIN_DIR = path.join(getUploadsRoot(), "products", "main");
const GALLERY_DIR = path.join(getUploadsRoot(), "products", "gallery");

async function ensureDir(dir: string) {
  await fs.mkdir(dir, { recursive: true });
}

function sanitizeBaseName(name: string) {
  const base = path.basename(name || "upload").replace(/\s+/g, "_");
  return base.replace(/[^a-zA-Z0-9._-]/g, "");
}

async function writeOptimizedImage(
  bytes: Buffer,
  absPath: string,
  extLower: string,
  maxWidth: number
) {
  try {
    const img = sharp(bytes).rotate().resize(maxWidth, null, {
      withoutEnlargement: true,
      fit: "inside",
    });

    if (extLower === ".jpg" || extLower === ".jpeg") {
      await img.jpeg({ quality: 80, mozjpeg: true }).toFile(absPath);
    } else if (extLower === ".png") {
      await img.png({ compressionLevel: 9 }).toFile(absPath);
    } else if (extLower === ".webp") {
      await img.webp({ quality: 75 }).toFile(absPath);
    } else {
      await fs.writeFile(absPath, bytes);
    }
  } catch {
    await fs.writeFile(absPath, bytes);
  }
}

async function verifyLocalFileSaved(absPath: string) {
  const stat = await fs.stat(absPath);
  if (!stat.isFile() || stat.size <= 0) {
    throw new Error("图片写入失败");
  }
}

/**
 * 保存文件到本地 public/uploads/products/...
 * 返回：{ url: string }
 */
async function saveFileLocal(file: File, uploadType: "main" | "gallery") {
  if (!file || !(file instanceof File) || file.size <= 0) return null;

  const bytes = Buffer.from(await file.arrayBuffer());
  const original = sanitizeBaseName(file.name);
  const ext = path.extname(original) || "";
  const baseNoExt = ext ? path.basename(original, ext) : original;

  const stamp = Date.now();
  const rand = crypto.randomBytes(6).toString("hex");
  const filename = `${stamp}_${rand}_${baseNoExt}${ext}`;

  const dir = uploadType === "main" ? MAIN_DIR : GALLERY_DIR;
  await ensureDir(dir);

  const absPath = path.join(dir, filename);
  const extLower = ext.toLowerCase();
  const isRasterImage =
    file.type.startsWith("image/") && !file.type.includes("svg") && !file.type.includes("gif");
  const maxWidth = uploadType === "main" ? 1920 : 1600;

  if (isRasterImage) {
    await writeOptimizedImage(bytes, absPath, extLower, maxWidth);
  } else {
    await fs.writeFile(absPath, bytes);
  }

  await verifyLocalFileSaved(absPath);

  const url =
    uploadType === "main"
      ? `/uploads/products/main/${filename}`
      : `/uploads/products/gallery/${filename}`;

  // ✅ 不再生成缩略图（统一使用主图）
  return { url };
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

function toStr(v: unknown) {
  return (v ? String(v) : "").toString().trim();
}

function clampDescription(s: string, minLen = 150, maxLen = 300) {
  const t = String(s || "").trim();
  if (!t) return "";
  if (t.length > maxLen) return `${t.slice(0, Math.max(0, maxLen - 3))}...`;
  if (t.length >= minLen) return t;
  return t;
}

function isEmptyCode(v: unknown) {
  const s = toStr(v);
  return !s || s.toLowerCase() === "null" || s.toLowerCase() === "undefined";
}

/**
 * ✅ 默认标准映射（只用你库里已存在的 code；不存在则不写）
 * 你后续想更精细（比如 pipe_% → 3091 / 方管 → 6728），可以在这里扩展
 */
function pickDefaultStandardCode(productType: string | null, category: string | null) {
  const pt = toStr(productType);
  const cat = toStr(category);

  // ---- 可选：对管材再细分（仍然只用你库里已有 code）----
  if (pt.startsWith("pipe_")) return "GB/T 3091-2015";

  // ---- 按 category 兜底 ----
  if (cat === "带钢") return "GB/T 3524-2015";
  if (cat === "板卷") return "GB/T 2518-2019";
  if (cat === "管材") return "GB/T 6728-2017";
  if (cat === "型钢") return "GB/T 700-2006";

  // 项目/其他：不自动填
  return null;
}

async function ensureStandardExists(code: string | null) {
  const c = toStr(code);
  if (!c) return null;

  try {
    // Prisma model 名通常是 ProductStandard => prisma.productStandard
    const hit = await prisma.productStandard.findUnique({
      where: { code: c },
      select: { code: true },
    });
    return hit?.code || null;
  } catch {
    // 如果你 prisma client 里叫 product_standard 或大小写不一致，这里会报错；
    // 但你现在 schema 已给出 ProductStandard，所以一般没问题。
    return null;
  }
}

/* ====================================
   GET：读取产品列表（带分页、搜索、排序、缓存）
=================================== */
const CACHE_TIMEOUT = 60 * 1000; // 1分钟缓存
const countCache = new Map<string, { count: number; timestamp: number }>();

function getCountFromCache(key: string): number | null {
  const cached = countCache.get(key);
  if (!cached) return null;

  if (Date.now() - cached.timestamp > CACHE_TIMEOUT) {
    countCache.delete(key);
    return null;
  }

  return cached.count;
}

function setCountCache(key: string, count: number): void {
  countCache.set(key, { count, timestamp: Date.now() });

  if (countCache.size > 50) {
    const now = Date.now();
    for (const [k, v] of countCache.entries()) {
      if (now - v.timestamp > CACHE_TIMEOUT) {
        countCache.delete(k);
      }
    }
  }
}

export async function GET(req: Request) {
  try {
    const startTime = Date.now();
    // 解析 URL 参数
    const { searchParams } = new URL(req.url);
    const page = Math.max(1, parseInt(searchParams.get("page") || "1"));
    const pageSize = Math.max(1, Math.min(100, parseInt(searchParams.get("pageSize") || "20")));
    const skip = (page - 1) * pageSize;
    const search = (searchParams.get("search") || "").trim().toLowerCase();
    const sort = searchParams.get("sort") || "createdAt";
    const order = searchParams.get("order") || "desc";
    const categoryFilter = (searchParams.get("category") || "all").trim();
    const dataFilter = (searchParams.get("dataFilter") || "all").trim();

    const categoryWhere = (() => {
      if (categoryFilter === "main") return { category: { in: ["带钢", "板卷"] } };
      if (categoryFilter === "pipe") return { category: "管材" };
      if (categoryFilter === "profile") return { category: "型钢" };
      if (categoryFilter === "project") return { category: "项目" };
      if (categoryFilter === "other") {
        return { NOT: { category: { in: ["带钢", "板卷", "管材", "型钢", "项目"] } } };
      }
      return null;
    })();

    const dataWhere = (() => {
      if (dataFilter === "missingImage") {
        return {
          OR: [
            { main_image: null },
            { main_image: "" },
            { main_image: "/images/default-product.webp" },
          ],
        };
      }
      if (dataFilter === "missingSpec") {
        return { OR: [{ spec: null }, { spec: "" }] };
      }
      if (dataFilter === "missingDescription") {
        return { OR: [{ description: null }, { description: "" }] };
      }
      return null;
    })();

    // 构建 where 子句（搜索条件）
    const searchWhere = search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" as const } },
            { category: { contains: search, mode: "insensitive" as const } },
            { spec: { contains: search, mode: "insensitive" as const } },
            { material: { contains: search, mode: "insensitive" as const } },
            { origin: { contains: search, mode: "insensitive" as const } },
          ],
        }
      : {};

    const andConditions = [searchWhere, categoryWhere, dataWhere].filter(Boolean);
    const where = andConditions.length ? { AND: andConditions } : {};

    // 构建排序条件
    const orderBy: Record<string, "asc" | "desc"> = {};
    if (sort === "name") {
      orderBy.name = order as "asc" | "desc";
    } else if (sort === "spec") {
      orderBy.spec = order as "asc" | "desc";
    } else {
      orderBy.createdAt = order as "asc" | "desc";
    }

    // 缓存 key
    const cacheKey = `products_count:${search}:${sort}:${order}:${categoryFilter}:${dataFilter}`;
    let total = getCountFromCache(cacheKey);

    if (total === null) {
      total = await prisma.product.count({ where });
      setCountCache(cacheKey, total);
    }

    // 查询当前页数据
    const items = await prisma.product.findMany({
      skip,
      take: pageSize,
      where,
      orderBy,
      select: {
        id: true,
        name: true,
        category: true,
        spec: true,
        spec_json: true,
        material: true,
        standard: true,
        standardCode: true,
        origin: true,
        features: true,
        price: true,
        price_no_tax: true,
        unit: true,
        main_image: true,
        main_image_thumb: true,
        gallery: true,
        productType: true,
        base_price_id: true,
        updatedAt: true,
        createdAt: true,
      },
    });

    const duration = Date.now() - startTime;
    if (duration > 500) {
      console.warn(`⚠️ 慢查询警告 [products_list]: ${duration}ms`);
    }

    return NextResponse.json({
      ok: true,
      items,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    });
  } catch (err) {
    console.error("❌ GET products error:", err);
    return NextResponse.json(
      { ok: false, items: [], total: 0, page: 1, pageSize: 20, totalPages: 0 },
      { status: 500 }
    );
  }
}

/* ====================================
   POST：发布产品（本地上传 + 事务）
   ✅ 自动补 standardCode（若未填）
==================================== */
export async function POST(req: Request) {
  try {
    const form = await req.formData();

    const name = toStr(form.get("name"));
    const spec = toStr(form.get("spec"));
    const material = toStr(form.get("material"));
    const standard = toStr(form.get("standard")); // 你原来保留的“文字字段”，可继续保存
    const origin = toStr(form.get("origin"));
    const features = toStr(form.get("features"));
    const description = toStr(form.get("description"));
    const price = form.get("price") ? Number(form.get("price")) : null;
    const price_no_tax = form.get("price_no_tax") ? Number(form.get("price_no_tax")) : null;
    const unit = toStr(form.get("unit") || "元/吨");

    // ✅ 新增：支持从后台直接传 standardCode（可选）
    const incomingStandardCode = toStr(form.get("standardCode") || form.get("standard_code"));

    if (!name) {
      return NextResponse.json({ ok: false, msg: "产品名称必填" }, { status: 400 });
    }

    // 识别 productType / category（保持你原逻辑：用 name 匹配词典 label）
    const catalogMatch =
      PRODUCT_CATALOG.find((i) => i.label === name) ||
      PRODUCT_CATALOG.find((i) => name.includes(i.label));

    if (!catalogMatch) {
      return NextResponse.json({ ok: false, msg: `未识别产品：${name}` }, { status: 400 });
    }

    const productType = catalogMatch.code;
    const category = catalogMatch.category;

    let spec_json: unknown = null;
    if (form.get("spec_json")) {
      try {
        spec_json = JSON.parse(String(form.get("spec_json")));
      } catch {
        spec_json = null;
      }
    }
    const specJsonValue: Prisma.InputJsonValue | null =
      spec_json === null ? null : (spec_json as Prisma.InputJsonValue);

    // 主图上传（本地）
    let main_image = normalizePath("/images/default-product.webp");
    let main_image_thumb: string | null = null;
    const mainFile = form.get("mainImage");
    if (mainFile instanceof File && mainFile.size > 0) {
      const result = await saveFileLocal(mainFile, "main");
      if (result) {
        main_image = normalizePath(result.url);
        main_image_thumb = main_image; // ✅ 不再生成缩略图，直接使用主图
      }
    }

    // 附图上传（本地）
    const gallery: string[] = [];
    for (const f of form.getAll("gallery")) {
      if (f instanceof File && f.size > 0) {
        const result = await saveFileLocal(f, "gallery");
        if (result) {
          const normalizedGalleryPath = normalizePath(result.url);
          if (normalizedGalleryPath) gallery.push(normalizedGalleryPath);
        }
      }
    }

    // 自动识别基础价（保持原逻辑：strip_hot）
    let base_price_id: number | null = null;
    if (productType === "strip_hot") {
      const originText = toStr(form.get("origin"));
      const originPy = toPinyinSimple(originText);

      const bases = await prisma.productbaseprice.findMany({
        where: { productType: "strip_hot" },
      });

      let matched: { id: number } | null = null;
      for (const b of bases) {
        const factory = b.factory || "";
        const factoryPy = toPinyinSimple(factory);

        if (
          factory.includes(originText) ||
          originText.includes(factory) ||
          factoryPy.includes(originPy) ||
          originPy.includes(factoryPy)
        ) {
          matched = b;
          break;
        }
      }
      base_price_id = matched?.id ?? null;
    }

    // ✅ 关键：standardCode 自动补全（只写存在于 product_standard 的 code）
    let standardCode: string | null = null;
    if (!isEmptyCode(incomingStandardCode)) {
      standardCode = await ensureStandardExists(incomingStandardCode);
    }
    if (!standardCode) {
      const def = pickDefaultStandardCode(productType, category);
      standardCode = await ensureStandardExists(def);
    }

    let preparedDescription = description;
    if (!preparedDescription) {
      try {
        const prompt = buildProductDescriptionPrompt({
          id: 0,
          name,
          spec,
          material,
          standard,
          origin,
          features,
          productType,
        });
        preparedDescription = await callQwenChat(
          [
            {
              role: "system",
              content: "你是钢材行业内容编辑，输出对外详情描述。",
            },
            { role: "user", content: prompt },
          ],
          { temperature: 0.7, maxTokens: 800 }
        );
      } catch (e) {
        console.warn("⚠️ AI 描述生成失败，使用本地模板：", e);
        preparedDescription = buildProductDescription({
          id: 0,
          name,
          spec,
          material,
          standard,
          origin,
          features,
          productType,
        });
      }
    }
    const finalDescription = clampDescription(preparedDescription);

    const createdProduct = await prisma.$transaction(
      async (tx) => {
        const temp = await tx.product.create({
          data: {
            name,
            slug: `CREATE_TEMP_SLUG_${Date.now()}`,
            category,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        });

        const slugBase = buildProductSlugBase({
          name,
          category,
          spec,
          material,
          standard,
          productType,
        });
        const finalSlug = await ensureUniqueProductSlug(slugBase, async (candidate) => {
          const hit = await tx.product.findUnique({
            where: { slug: candidate },
            select: { id: true },
          });
          return !!hit;
        });

        // 确保主图路径规范
        const normalizedMainImage = normalizePath(main_image);
        const normalizedThumb = normalizePath(main_image_thumb) || normalizedMainImage;

        const finalProduct = await tx.product.update({
          where: { id: temp.id },
          data: {
            slug: finalSlug,
            name,
            spec,
            spec_json: specJsonValue,
            material,
            standard, // 继续保存文字字段
            standardCode, // ✅ 新增：结构化标准（关联 product_standard）
            origin,
            features,
            description: finalDescription,
            price,
            price_no_tax,
            unit,
            main_image: normalizedMainImage,
            main_image_thumb: normalizedThumb,
            gallery,
            productType,
            category,
            base_price_id,
            updatedAt: new Date(),
          },
        });

        return finalProduct;
      },
      { timeout: 15000 }
    );

    return NextResponse.json({ ok: true, msg: "发布成功", item: createdProduct });
  } catch (err) {
    console.error("❌ POST products error:", err);
    const errorMessage =
      err instanceof Error ? (err instanceof Error ? err.message : String(err)) : "未知服务器错误";
    return NextResponse.json({ ok: false, msg: `Server error: ${errorMessage}` }, { status: 500 });
  }
}
