// src/app/(site)/page.tsx

import type { Metadata } from "next";
import { cache } from "react";
import HomeClient from "@/app/HomeClient";
import { getDB } from "@/lib/db";
import { BASE_PRICE_PRODUCTS, PRODUCT_CATALOG } from "@/lib/productCatalog";
import { parseSpecWT } from "@/lib/pricing/unifiedSnapshot";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

type AnyRow = Record<string, any>;

async function safeQuery(db: any, sql: string, params: any[] = []) {
  try {
    const connection = db as {
      query: (sql: string, params: any[]) => Promise<[any[], any]>;
    };
    const [rows]: any[] = await connection.query(sql, params);
    return (rows || []) as AnyRow[];
  } catch {
    return [] as AnyRow[];
  }
}

/** ✅ Product 表名兼容：优先 Product，空则回退 product */
async function safeQueryProduct(db: any, sqlProduct: string, params: any[] = []) {
  const rows1 = await safeQuery(db, sqlProduct, params);
  if (rows1.length > 0) return rows1;

  const sqlLower = sqlProduct.replace(/\bProduct\b/g, "product");
  if (sqlLower === sqlProduct) return rows1;
  return await safeQuery(db, sqlLower, params);
}

const getCachedSettings = cache(async () => {
  const db = await getDB();
  const rows =
    (await safeQuery(db, "SELECT * FROM SiteSettings ORDER BY id DESC LIMIT 1")) ||
    (await safeQuery(db, "SELECT * FROM site_settings ORDER BY id DESC LIMIT 1"));
  return rows?.[0] || {};
});

const getCachedBanners = cache(async (limit = 6) => {
  const db = await getDB();
  let rows = await safeQuery(
    db,
    `SELECT image_url, title, link_url FROM Banner ORDER BY id DESC LIMIT ${limit}`
  );
  if (rows.length === 0) {
    rows = await safeQuery(
      db,
      `SELECT image_url, title, link_url FROM banners ORDER BY id DESC LIMIT ${limit}`
    );
  }
  return rows;
});

function pick<T = any>(row: AnyRow, keys: string[], fallback: T) {
  for (const k of keys) {
    const v = row?.[k];
    if (v !== undefined && v !== null && v !== "") return v as T;
  }
  return fallback;
}

function toNumber(v: any, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function passthroughUrl(u: string | null | undefined) {
  // ✅ OSS 已弃用：这里不做签名、不做改写，原样透传
  return u || null;
}

function buildAutoKeywords(companyName: string) {
  const geo = ["天津", "静海", "大邱庄", "河北", "华北", "唐山", "沧州", "胜芳", "霸州"];
  const intents = ["价格", "报价", "今日价格", "今日行情", "厂家报价", "现货规格表", "含税价"];

  const baseProducts = BASE_PRICE_PRODUCTS.map((p) => p.label);
  const allCatalogLabels = PRODUCT_CATALOG.map((p) => p.label);

  const core = [
    companyName,
    `${companyName} 钢材`,
    "钢材价格查询",
    "钢材报价平台",
    "厂家直发钢材",
    "今日钢材价格表",
  ];

  const autoKeywords: string[] = [...core];

  geo.forEach((g) => {
    baseProducts.forEach((p) => {
      intents.slice(0, 3).forEach((i) => {
        autoKeywords.push(`${g}${p}${i}`);
      });
    });
  });

  const catalogTail = allCatalogLabels.slice(0, 30).map((x) => `${x}价格`);
  return Array.from(new Set([...autoKeywords, ...catalogTail])).slice(0, 120);
}

function getSiteBaseUrl() {
  const raw = process.env.NEXT_PUBLIC_BASE_URL || "https://www.gangxintong.com";
  try {
    return new URL(raw);
  } catch {
    return new URL("https://www.gangxintong.com");
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getCachedSettings();
  const banners = await getCachedBanners(1);

  const ogImage = passthroughUrl(
    pick<string | null>((banners?.[0] as any) || {}, ["image_url"], null)
  );

  const companyName: string =
    (settings as any)?.company_name || (settings as any)?.site_name || "天津市钢信通商贸有限公司";

  const title =
    (settings as any)?.seo_title || `${companyName}｜钢材价格查询·厂家直发·带钢/管材/型钢`;
  const description =
    (settings as any)?.seo_desc ||
    (settings as any)?.slogan ||
    "钢材价格与库存中控平台：厂家直发、真实报价、支持含税/不含税，提供带钢、镀锌带钢、管材、型钢等产品的智能查价与行情快照。";

  const keywords =
    ((settings as any)?.seo_keywords && String((settings as any).seo_keywords).trim()) ||
    buildAutoKeywords(companyName).join("，");

  const baseUrl = getSiteBaseUrl();

  return {
    metadataBase: baseUrl,
    title,
    description,
    keywords,
    alternates: { canonical: "/" },
    robots: { index: true, follow: true },
    openGraph: {
      type: "website",
      url: baseUrl.toString(),
      title,
      description,
      images: ogImage ? [{ url: ogImage }] : undefined,
    },
  };
}

// ------------------------------
// ✅ 首页快照排序策略（修正版）
// ------------------------------
function asNum(v: any): number | null {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
function modeThickness(list: number[]) {
  const m = new Map<string, number>();
  for (const t of list) {
    const k = String(t);
    m.set(k, (m.get(k) || 0) + 1);
  }
  let bestT: number | null = null;
  let bestC = -1;
  for (const [k, c] of m.entries()) {
    const t = Number(k);
    if (c > bestC) {
      bestC = c;
      bestT = t;
    }
  }
  return bestT;
}
function maxThickness(list: number[]) {
  let mx: number | null = null;
  for (const t of list) {
    if (!Number.isFinite(t)) continue;
    if (mx == null || t > mx) mx = t;
  }
  return mx;
}
function safeMat(v: any) {
  return String(v ?? "")
    .trim()
    .toUpperCase();
}

// ✅ 兼容 unified snapshot 的 key 字段（不同链路可能叫不同名字）
function pickSnapshotKey(row: any): string {
  const k = String(
    (row as any)?.key ??
      (row as any)?.k ??
      (row as any)?.rowKey ??
      (row as any)?.row_key ??
      (row as any)?.favoriteKey ??
      (row as any)?.favorite_key ??
      (row as any)?.keyValue ??
      (row as any)?.key_value ??
      ""
  ).trim();
  return k;
}

/**
 * ✅ 从任何快照行提取 width/thickness：
 * - 优先用行上的 width/thickness 字段
 * - 再用 parseSpecWT（适合 “145×1.2” 这类）
 * - 再兜底解析多段 “80×40×20×2.5”（取首段=width，末段=thickness）
 */
function parseWTAny(row: any): { width: number | null; thickness: number | null } {
  const w0 = (row as any)?.width ?? (row as any)?.stripWidth ?? (row as any)?.w;
  const t0 = (row as any)?.thickness ?? (row as any)?.t;

  const wn = Number(w0);
  const tn = Number(t0);

  const hasW = Number.isFinite(wn) && wn > 0;
  const hasT = Number.isFinite(tn) && tn > 0;

  if (hasW || hasT) {
    return {
      width: hasW ? wn : null,
      thickness: hasT ? tn : null,
    };
  }

  const spec = String((row as any)?.spec ?? "").trim();
  if (!spec) return { width: null, thickness: null };

  // 1) 带钢/卷板常见：宽×厚
  try {
    const p = parseSpecWT(spec);
    const w = p?.w != null ? Number(p.w) : null;
    const t = p?.t != null ? Number(p.t) : null;
    if ((w != null && Number.isFinite(w) && w > 0) || (t != null && Number.isFinite(t) && t > 0)) {
      return {
        width: w != null && Number.isFinite(w) && w > 0 ? w : null,
        thickness: t != null && Number.isFinite(t) && t > 0 ? t : null,
      };
    }
  } catch {
    // ignore
  }

  // 2) 多段规格：80×40×20×2.5 / 160×60×20×3.0
  const s = spec.replace(/[xX＊*]/g, "×");
  const parts = s
    .split("×")
    .map((x) => x.trim())
    .filter(Boolean);
  if (parts.length >= 2) {
    const first = Number(parts[0]);
    const last = Number(parts[parts.length - 1]);
    return {
      width: Number.isFinite(first) && first > 0 ? first : null,
      thickness: Number.isFinite(last) && last > 0 ? last : null,
    };
  }

  return { width: null, thickness: null };
}

// ============================================================
// ✅ 首页"项目展示"数据（图 + 文字 + 了解更多）
// ✅ 修复：从 Project 表获取 markdown 项目
// ============================================================
async function loadHomeProjects(db: any, limit = 6) {
  // 优先从 Project 表获取已发布的 markdown 项目
  const projectRows = await safeQuery(
    db,
    `
    SELECT id, title, summary, heroImage, heroImageThumb, code, isPublished
    FROM Project
    WHERE isPublished = 1
    ORDER BY id DESC
    LIMIT ${limit}
    `
  );

  if (projectRows.length > 0) {
    return projectRows.map((p) => {
      const id = toNumber(p.id);
      const name = pick<string>(p, ["title"], `项目-${id}`);
      const summary = pick<string | null>(p, ["summary"], null);
      const code = pick<string>(p, ["code"], `project-${id}`);
      const heroImage = pick<string | null>(p, ["heroImage"], null);
      const heroImageThumb = pick<string | null>(p, ["heroImageThumb"], null);

      return {
        id,
        name,
        summary,
        mainImageUrl: passthroughUrl(heroImageThumb || heroImage),
        href: `/projects/${encodeURIComponent(code)}`,
        code,
      };
    });
  }

  // 兜底：从 Product 表获取 project_xxx 类型
  const productRows =
    (await safeQueryProduct(
      db,
      `
      SELECT *
      FROM Product
      WHERE (productType LIKE 'project\\_%' OR product_type LIKE 'project\\_%')
      ORDER BY id DESC
      LIMIT ${limit}
      `
    )) || [];

  let rows = productRows;

  // 兜底逻辑
  if (rows.length === 0) {
    rows =
      (await safeQueryProduct(
        db,
        `SELECT * FROM Product WHERE (show_on_home = 1 OR is_home = 1) ORDER BY id DESC LIMIT ${limit}`
      )) || [];
  }

  if (rows.length === 0) {
    rows =
      (await safeQueryProduct(
        db,
        `SELECT * FROM Product WHERE (featured = 1 OR is_featured = 1) ORDER BY id DESC LIMIT ${limit}`
      )) || [];
  }

  if (rows.length === 0) {
    rows =
      (await safeQueryProduct(
        db,
        `SELECT * FROM Product WHERE (main_image IS NOT NULL AND main_image <> '') ORDER BY id DESC LIMIT ${limit}`
      )) || [];
  }

  return rows.map((p) => {
    const id = toNumber(p.id);
    const slug = pick<string | null>(p, ["slug"], null);
    const name = pick<string>(p, ["name", "title"], `产品-${id}`);

    const summary = pick<string | null>(
      p,
      ["summary", "sub_title", "subtitle", "short_desc", "brief", "desc_short"],
      null
    );

    const rawMainImage = pick<string | null>(
      p,
      [
        "main_image_thumb",
        "mainImageThumb",
        "main_image_thumb_url",
        "main_image",
        "mainImage",
        "main_image_url",
        "image_url",
        "cover",
        "cover_url",
      ],
      null
    );

    const productType = pick<string | null>(p, ["productType", "product_type"], null);
    const code = String(productType || slug || "").trim();

    const href = code
      ? `/projects/${encodeURIComponent(code)}`
      : slug
        ? `/products/${slug}`
        : `/products/p-${id}`;

    return {
      id,
      name,
      slug,
      summary,
      mainImageUrl: passthroughUrl(rawMainImage),
      href,
      code,
    };
  });
}
export default async function Page() {
  const db = await getDB();

  const settings = await getCachedSettings();
  const banners = await getCachedBanners(6);

  // ============================================================
  // ✅ 1) 轮播产品：排除 project_%；优先取有图的，兜底再补一点
  // ============================================================
  const productRows = await safeQueryProduct(
    db,
    `
    SELECT *
    FROM Product
    WHERE NOT (productType LIKE 'project\\_%' OR product_type LIKE 'project\\_%')
      AND (main_image IS NOT NULL AND main_image <> '')
    ORDER BY id DESC
    LIMIT 18
    `
  );

  // ✅ 兜底：如果有图的不足，就补一些最新的非项目产品
  if (productRows.length < 8) {
    const more = await safeQueryProduct(
      db,
      `
      SELECT *
      FROM Product
      WHERE NOT (productType LIKE 'project\\_%' OR product_type LIKE 'project\\_%')
      ORDER BY id DESC
      LIMIT 18
      `
    );
    // 去重补齐
    const seen = new Set<number>();
    for (const r of productRows) seen.add(toNumber(r.id));
    for (const r of more) {
      const id = toNumber(r.id);
      if (!id || seen.has(id)) continue;
      productRows.push(r);
      seen.add(id);
      if (productRows.length >= 18) break;
    }
  }

  const carouselProducts = productRows.map((p) => {
    const id = toNumber(p.id);
    const slug = pick<string | null>(p, ["slug"], null);
    const name = pick<string>(p, ["name", "title"], `产品-${id}`);
    const productType = pick<string | null>(p, ["productType", "product_type"], null);
    const rawMainImage = pick<string | null>(
      p,
      [
        "main_image_thumb",
        "mainImageThumb",
        "main_image_thumb_url",
        "main_image",
        "mainImage",
        "main_image_url",
        "image_url",
        "cover",
        "cover_url",
      ],
      null
    );
    const main_image = passthroughUrl(rawMainImage);
    const href = slug ? `/products/${slug}` : `/products/p-${id}`;
    return { id, name, slug, productType, main_image, href };
  });

  // ============================================================
  // ✅ 1.5) 首页“项目展示”（图文块）—— 修复：优先抓 project_% 四个项目
  // ============================================================
  const projects = await loadHomeProjects(db, 6);

  // ============================================================
  // ✅ 2) 首页快照专用：加载基础价品类 Product（保证 productId>0）
  // ============================================================
  const baseCodes = (BASE_PRICE_PRODUCTS || [])
    .map((x: any) => String((x as any)?.code || "").trim())
    .filter(Boolean);

  const productTypeMap = new Map<string, any>();

  if (baseCodes.length > 0) {
    const placeholders = baseCodes.map(() => "?").join(",");

    const baseProductRows =
      (await safeQueryProduct(
        db,
        `
        SELECT id, name, title, slug, productType, product_type,
               main_image_thumb, mainImageThumb, main_image_thumb_url,
               main_image, mainImage, main_image_url, image_url, cover, cover_url
        FROM Product
        WHERE (productType IN (${placeholders}) OR product_type IN (${placeholders}))
        `,
        [...baseCodes, ...baseCodes]
      )) || [];

    for (const p of baseProductRows) {
      const productType = pick<string | null>(p, ["productType", "product_type"], null);
      if (!productType) continue;

      const id = toNumber(p.id);
      const slug = pick<string | null>(p, ["slug"], null);
      const name = pick<string>(p, ["name", "title"], `产品-${id}`);
      const rawMainImage = pick<string | null>(
        p,
        [
          "main_image_thumb",
          "mainImageThumb",
          "main_image_thumb_url",
          "main_image",
          "mainImage",
          "main_image_url",
          "image_url",
          "cover",
          "cover_url",
        ],
        null
      );

      productTypeMap.set(String(productType).trim(), {
        id,
        name,
        slug,
        productType,
        main_image: passthroughUrl(rawMainImage),
        href: slug ? `/products/${slug}` : `/products/p-${id}`,
      });
    }
  }

  // catalog label fallback
  const catalogLabelMap = new Map<string, string>();
  for (const c of PRODUCT_CATALOG) catalogLabelMap.set(c.code, c.label);

  // ✅ anchorThickness map（方案 A）
  const anchorMap = new Map<string, number>();
  for (const p of BASE_PRICE_PRODUCTS || []) {
    const code = String((p as any)?.code || "").trim();
    const anchor = Number((p as any)?.anchorThickness);
    if (code && Number.isFinite(anchor) && anchor > 0) anchorMap.set(code, anchor);
  }

  // ✅ 固定输出顺序：按 BASE_PRICE_PRODUCTS 顺序
  const orderedTypes = (BASE_PRICE_PRODUCTS || [])
    .map((p: any) => String((p as any)?.code || "").trim())
    .filter(Boolean);

  // ============================================================
  // ✅ 3) 行情快照：优先从扁平表读取（更快）
  // ============================================================
  const flatRows = await prisma.productpriceflat.findMany({
    where: { productType: { in: orderedTypes } },
    orderBy: { updatedAt: "desc" },
    take: 4000,
    select: {
      productType: true,
      spec: true,
      thickness: true,
      material: true,
      priceTax: true,
      priceNet: true,
      updatedAt: true,
      warehouseName: true,
      sourceName: true,
      key: true,
    },
  });

  const unified = flatRows.map((r: any) => ({
    productType: r.productType,
    spec: r.spec,
    thickness: r.thickness,
    material: r.material,
    priceTax: r.priceTax,
    priceNet: r.priceNet,
    updatedAt: r.updatedAt,
    warehouseName: r.warehouseName,
    factory: r.sourceName || null,
    key: r.key,
  }));

  // ✅ 先映射 raw rows（不排序不过滤）
  const priceRowsRaw = (unified || [])
    .map((row: any) => {
      const productType = String((row as any)?.productType || (row as any)?.code || "").trim();
      if (!productType) return null;

      // ✅ 只做基础价品类（避免其它产品把首页快照冲乱）
      if (orderedTypes.length && !orderedTypes.includes(productType)) return null;

      const prod = productTypeMap.get(productType) || null;

      const productId = (prod as any)?.id ? toNumber((prod as any).id) : 0;
      const productName = (prod as any)?.name || catalogLabelMap.get(productType) || productType;

      const href = (prod as any)?.href || `/prices?code=${encodeURIComponent(productType)}`;

      // ✅ 规格（展示用）：统一走 row.spec（不要在这里拼接 thickness，避免影响收藏 key 体系）
      const specText = String((row as any)?.spec ?? "—");

      // ✅ width/thickness：关键修复（C/Z 型钢 thickness 不能再只靠 parseSpecWT）
      const wt = parseWTAny(row);
      const width = wt.width;
      const thickness = wt.thickness;

      // ✅ 收藏 key（必须可靠）：
      // 1) 优先用 unified 行自带 key/k
      // 2) 其次 pickSnapshotKey
      // 3) 兜底生成（同型号只收藏一条，不含仓库维度）
      const realKey = (() => {
        const k1 = String((row as any)?.key ?? "").trim();
        if (k1) return k1;

        const k2 = String(
          (row as any)?.k ?? (row as any)?.keyValue ?? (row as any)?.rowKey ?? ""
        ).trim();
        if (k2) return k2;

        const k3 = String(pickSnapshotKey(row) ?? "").trim();
        if (k3) return k3;

        const mat = (row as any)?.material
          ? String((row as any).material)
              .trim()
              .toUpperCase()
          : "";
        const sp = String((row as any)?.spec ?? "").trim();
        const t = thickness != null ? String(thickness).trim() : "";
        return [productType, sp, t, mat].filter(Boolean).join("|");
      })();

      // ✅ 价格字段兼容（统一快照可能是 priceTax/priceNet，也可能是 taxPrice/netPrice）
      const taxVal =
        (row as any)?.priceTax ??
        (row as any)?.taxPrice ??
        (row as any)?.tax_price ??
        (row as any)?.price_tax;
      const netVal =
        (row as any)?.priceNet ??
        (row as any)?.netPrice ??
        (row as any)?.net_price ??
        (row as any)?.price_net;

      const taxPriceNum = Number(taxVal);
      const netPriceNum = netVal == null ? null : Number(netVal);

      return {
        productId,
        productName,
        productType,
        key: realKey,

        spec: specText,
        taxPrice: Number.isFinite(taxPriceNum) ? taxPriceNum : null,
        netPrice: netVal == null ? null : Number.isFinite(netPriceNum as any) ? netPriceNum : null,
        factory: (row as any)?.factory || null,
        updatedAt:
          (row as any)?.updatedAt || (row as any)?.updated_at || (row as any)?.asOf || null,
        href,

        width,
        thickness,
        material: (row as any)?.material ? String((row as any).material) : null,
      };
    })
    // ✅ 只保留含税有效；key 现在会被兜底保证不空
    .filter((x: any) => {
      if (!x) return false;
      if ((x as any).taxPrice == null) return false;
      return true;
    }) as any[];

  // ✅ 分组（按 productType）
  const groupMap = new Map<string, any[]>();
  for (const r of priceRowsRaw) {
    const k = String((r as any).productType || "");
    if (!groupMap.has(k)) groupMap.set(k, []);
    groupMap.get(k)!.push(r);
  }

  const finalRows: any[] = [];

  for (const pt of orderedTypes) {
    const items = groupMap.get(pt) || [];
    if (!items.length) continue;

    const allT = items
      .map((x) => asNum((x as any)?.thickness))
      .filter((n): n is number => n != null && n > 0);

    const mxT = maxThickness(allT);
    const anchor = anchorMap.get(pt) ?? mxT ?? modeThickness(allT) ?? null;

    // 过滤：只取 thickness <= anchor（从最大厚度往下）
    let filtered =
      anchor != null
        ? items.filter((x) => {
            const t = asNum((x as any)?.thickness);
            return t != null && t > 0 && t <= anchor + 1e-6;
          })
        : items.slice(0);

    // ✅ 强制补齐最大厚度
    if (mxT != null && mxT > 0) {
      const hasMax = filtered.some(
        (x) => Math.abs((asNum((x as any)?.thickness) ?? -1) - mxT) < 1e-6
      );
      if (!hasMax) {
        const maxOnes = items.filter(
          (x) => Math.abs((asNum((x as any)?.thickness) ?? -1) - mxT) < 1e-6
        );
        filtered = [...maxOnes, ...filtered];
      }
    }

    // 去重（按 key 去重）
    const seen = new Set<string>();
    filtered = filtered.filter((x) => {
      const k = String((x as any)?.key || "").trim();
      if (!k) return false;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });

    finalRows.push(...filtered.slice(0, 20));
  }

  const priceRows =
    finalRows.length > 0
      ? finalRows.map((x) => ({ ...(x as any), __sorted: true }))
      : priceRowsRaw.map((x) => ({ ...(x as any), __sorted: true }));

  const companyName: string =
    (settings as any)?.company_name || (settings as any)?.site_name || "天津市钢信通商贸有限公司";
  const baseUrl = getSiteBaseUrl().toString();

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        name: companyName,
        url: baseUrl,
        telephone: settings?.phone || undefined,
        email: settings?.email || undefined,
        address: settings?.address || undefined,
        logo: settings?.logo_url ? settings.logo_url : undefined,
      },
      {
        "@type": "WebSite",
        name: companyName,
        url: baseUrl,
        potentialAction: {
          "@type": "SearchAction",
          target: `${baseUrl.replace(/\/$/, "")}/prices?q={search_term_string}`,
          "query-input": "required name=search_term_string",
        },
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <HomeClient
        settings={settings}
        banners={banners as any}
        priceRows={priceRows as any}
        projects={projects as any}
      />
    </>
  );
}
