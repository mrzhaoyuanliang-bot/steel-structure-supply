// src/app/api/products/[slug]/route.ts
import { NextResponse } from "next/server";
import { getDB } from "@/lib/db";

type AnyRow = Record<string, unknown>;

/**
 * ⭐ 增强型图片列表清洗函数
 * 目的：彻底过滤掉数据库中的 "thumb", "null" 等脏数据
 */
function normalizeGallery(rawGallery: unknown): string[] {
  let list: unknown = [];

  // 1. 初始解析：处理数组、JSON 字符串或逗号分隔字符串
  if (Array.isArray(rawGallery)) {
    list = rawGallery;
  } else if (typeof rawGallery === "string" && rawGallery.trim()) {
    const trimmed = rawGallery.trim();
    if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
      try {
        list = JSON.parse(trimmed) as unknown;
      } catch {
        list = [];
      }
    } else {
      // 处理类似 "image1.jpg,thumb,image2.webp" 的情况
      list = trimmed.split(",").map((s) => s.trim());
    }
  }

  // 2. 严格过滤
  const badStrings = ["thumb", "undefined", "null", "none", "nil", "-", "placeholder"];

  if (!Array.isArray(list)) return [];

  return list
    .filter((x): x is string => typeof x === "string" && x.trim() !== "")
    .map((x) => x.trim())
    .filter((x) => {
      const lower = x.toLowerCase();
      const isNotBad = !badStrings.includes(lower);
      const isPath = x.startsWith("/") || x.startsWith("http");
      const hasExt = /\.(jpg|jpeg|png|webp|gif|avif)$/i.test(x);
      return isNotBad && isPath && hasExt;
    });
}

function pick<T = unknown>(row: AnyRow, keys: string[], fallback: T): T {
  for (const k of keys) {
    const v = row?.[k];
    if (v !== undefined && v !== null && v !== "") return v as T;
  }
  return fallback;
}

/** ✅ 兼容大小写/历史表名：优先 Product，失败回退 product */
async function safeSelectOne(
  db: { query: (sql: string, params: unknown[]) => Promise<unknown> },
  sqlProduct: string,
  sqlLower: string,
  params: unknown[]
) {
  try {
    const result = (await db.query(sqlProduct, params)) as unknown;
    const rows = Array.isArray(result) ? result[0] : null;
    if (Array.isArray(rows) && rows.length) return rows[0] as AnyRow;
  } catch {}
  try {
    const result2 = (await db.query(sqlLower, params)) as unknown;
    const rows2 = Array.isArray(result2) ? result2[0] : null;
    if (Array.isArray(rows2) && rows2.length) return rows2[0] as AnyRow;
  } catch {}
  return null;
}

/** ✅ 把各种 slug key 解析成 { id?, slug? }，支持：33 / p-33 / product-33 / -33 / --33 / ---33 */
function parseKeyToIdOrSlug(raw: string): { id: number | null; slug: string | null } {
  const key = (raw || "").trim();
  if (!key) return { id: null, slug: null };

  // 1) p-33 / product-33
  const m1 = key.match(/^(?:p-|product-)(\d+)$/i);
  if (m1) return { id: Number(m1[1]), slug: null };

  // 2) 纯数字：33
  if (/^\d+$/.test(key)) return { id: Number(key), slug: null };

  // 3) 兼容所有 -+数字：-33 / --33 / ---33
  const m2 = key.match(/^-+(\d+)$/);
  if (m2) return { id: Number(m2[1]), slug: null };

  // 4) 其他：当 slug 处理
  return { id: null, slug: key };
}

export async function GET(req: Request, context: { params: Promise<{ slug: string }> }) {
  const db = await getDB();

  try {
    const { slug: raw } = await context.params;
    const parsed = parseKeyToIdOrSlug(raw);

    if (!parsed.id && !parsed.slug) {
      return NextResponse.json({ ok: false, message: "参数错误" }, { status: 400 });
    }

    // ✅ 补齐执行标准：连 product_standard 拿到 slug/title
    const SELECT_FIELDS = `
      p.id,
      p.slug,
      p.name,
      p.spec,
      p.category,
      p.material,
      p.origin,
      p.description,
      p.main_image,
      p.main_image_thumb,
      p.gallery,
      p.standard,
      p.standardCode,
      s.slug AS standardSlug,
      s.title AS standardTitle,
      s.code AS standardCodeRef
    `;

    // ✅ 注意：不同库里表名可能是 Product / product
    const FROM_JOIN_PRODUCT = `
      FROM Product p
      LEFT JOIN product_standard s ON s.code = p.standardCode
    `;
    const FROM_JOIN_LOWER = `
      FROM product p
      LEFT JOIN product_standard s ON s.code = p.standardCode
    `;

    let product: AnyRow | null = null;

    // 1) id 查询
    if (parsed.id) {
      product = await safeSelectOne(
        db,
        `SELECT ${SELECT_FIELDS} ${FROM_JOIN_PRODUCT} WHERE p.id = ? LIMIT 1`,
        `SELECT ${SELECT_FIELDS} ${FROM_JOIN_LOWER} WHERE p.id = ? LIMIT 1`,
        [parsed.id]
      );
    }

    // 2) slug 查询
    if (!product && parsed.slug) {
      product = await safeSelectOne(
        db,
        `SELECT ${SELECT_FIELDS} ${FROM_JOIN_PRODUCT} WHERE p.slug = ? LIMIT 1`,
        `SELECT ${SELECT_FIELDS} ${FROM_JOIN_LOWER} WHERE p.slug = ? LIMIT 1`,
        [parsed.slug]
      );
    }

    // 3) name / category 兜底（兼容你旧逻辑）
    if (!product && parsed.slug) {
      product = await safeSelectOne(
        db,
        `SELECT ${SELECT_FIELDS} ${FROM_JOIN_PRODUCT} WHERE p.name = ? OR p.category = ? LIMIT 1`,
        `SELECT ${SELECT_FIELDS} ${FROM_JOIN_LOWER} WHERE p.name = ? OR p.category = ? LIMIT 1`,
        [parsed.slug, parsed.slug]
      );
    }

    if (!product) {
      return NextResponse.json({ ok: false, message: "产品不存在" }, { status: 404 });
    }

    // ⭐ 图片清洗
    const gallery = normalizeGallery(product.gallery);
    const mainImage = pick<string | null>(product, ["main_image"], null);
    const mainImageThumb = pick<string | null>(product, ["main_image_thumb"], null);
    const cleanMainImage = mainImage && isLooksLikeImage(mainImage) ? mainImage : null;
    const cleanMainImageThumb =
      mainImageThumb && isLooksLikeImage(mainImageThumb) ? mainImageThumb : null;

    // ✅ 执行标准：优先用标准表 title，其次用 product.standard，再其次用 code
    const standardCode = pick<string | null>(product, ["standardCodeRef", "standardCode"], null);
    const standardSlug = pick<string | null>(product, ["standardSlug"], null);
    const standardTitle = pick<string | null>(product, ["standardTitle"], null);
    const standardText =
      standardTitle || pick<string | null>(product, ["standard"], null) || standardCode || null;

    return NextResponse.json({
      ok: true,
      item: {
        id: product.id,
        slug: pick<string | null>(product, ["slug"], null),
        name: pick<string>(product, ["name"], ""),
        spec: pick<string | null>(product, ["spec"], null),
        category: pick<string | null>(product, ["category"], null),
        material: pick<string | null>(product, ["material"], null),
        origin: pick<string | null>(product, ["origin"], null),
        description: pick<string | null>(product, ["description"], null),
        main_image: cleanMainImage,
        main_image_thumb: cleanMainImageThumb,
        gallery,

        // ✅ 执行标准（给详情页卡片用）
        standardCode,
        standardSlug,
        standardTitle,
        standardText,
      },
    });
  } catch (err) {
    console.error("❌ /api/products/[slug] GET error:", err);
    return NextResponse.json({ ok: false, message: "服务器错误" }, { status: 500 });
  } finally {
    try {
      await db.end();
    } catch {}
  }
}

/** 辅助校验函数 */
function isLooksLikeImage(s: string) {
  const lower = (s || "").toLowerCase();
  const bad = ["thumb", "undefined", "null", "none", "-"];
  return (
    (s.startsWith("/") || s.startsWith("http")) &&
    !bad.includes(lower) &&
    /\.(jpg|jpeg|png|webp|gif|avif)$/i.test(s)
  );
}
