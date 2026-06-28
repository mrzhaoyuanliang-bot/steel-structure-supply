import { prisma } from "@/lib/prisma";
import { getDB, isRecoverableMysqlPoolError, resetDBPool } from "@/lib/db";
import { BASE_PRICE_PRODUCTS, PRODUCT_CATALOG } from "@/lib/productCatalog";
import { normalizeBaseMatrixRows } from "@/lib/pricing/unifiedSnapshot";
import { parseSpecWT } from "@/lib/pricing/unifiedSnapshot";
import type { HomePriceRow } from "@/app/HomeClient";
import { existsSync } from "fs";
import path from "path";

type AnyRow = Record<string, unknown>;
type DbQueryResult = [unknown[], unknown];
type DbLike = {
  query: (sql: string, params: unknown[]) => Promise<DbQueryResult>;
};
type HomeProject = {
  id: number;
  name: string;
  summary: string | null;
  mainImageUrl: string | null;
  href: string;
  code: string;
};
type HomeProductGalleryItem = HomeProject & {
  productType: string | null;
  material: string | null;
};

async function safeQuery(db: DbLike, sql: string, params: unknown[] = []) {
  try {
    const [rows] = await db.query(sql, params);
    return (rows || []) as AnyRow[];
  } catch (error) {
    if (isRecoverableMysqlPoolError(error)) {
      try {
        const freshDb = (await resetDBPool()) as DbLike;
        const [rows] = await freshDb.query(sql, params);
        return (rows || []) as AnyRow[];
      } catch {}
    }
    return [] as AnyRow[];
  }
}

async function safeQueryProduct(db: DbLike, sqlProduct: string, params: unknown[] = []) {
  const rows = await safeQuery(db, sqlProduct, params);
  if (rows.length > 0) return rows;

  const lowerSql = sqlProduct.replace(/\bProduct\b/g, "product");
  if (lowerSql === sqlProduct) return rows;
  return safeQuery(db, lowerSql, params);
}

async function loadBasePriceFallbackRows(
  db: DbLike,
  productType: string,
  limit: number
): Promise<AnyRow[]> {
  const baseRows = await safeQuery(
    db,
    `
    SELECT
      id,
      productType,
      factory,
      warehouseName,
      latitude,
      longitude,
      updatedAt,
      specJson,
      sourceType,
      sourceKey,
      sourceName
    FROM product_base_price
    WHERE productType = ?
      AND is_published = 1
      AND specJson IS NOT NULL
    ORDER BY updatedAt DESC, id DESC
    LIMIT 3
    `,
    [productType]
  );

  const rows: AnyRow[] = [];
  const seen = new Set<string>();

  for (const base of baseRows || []) {
    const normalized = normalizeBaseMatrixRows(productType, base, { dropInvalidPrice: true });
    for (const row of normalized) {
      const key =
        row.key ||
        [
          row.productType,
          row.spec,
          row.thickness || "",
          row.material || "",
          row.sourceKey || row.sourceName || "",
        ].join("|");
      if (!key || seen.has(key)) continue;
      seen.add(key);

      rows.push({
        productType,
        spec: row.spec,
        thickness: row.thickness,
        material: row.material,
        priceTax: row.priceTax,
        priceNet: row.priceNet,
        warehouseName: row.warehouseName,
        sourceName: row.sourceName,
        key,
        updatedAt: row.updatedAt,
        width: row.width,
      });

      if (rows.length >= limit) return rows;
    }
  }

  return rows;
}

function pick<T>(row: AnyRow, keys: string[], fallback: T): T {
  for (const key of keys) {
    const value = row?.[key];
    if (value !== undefined && value !== null && value !== "") return value as T;
  }
  return fallback;
}

function toNumber(value: unknown, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function passthroughUrl(url: string | null | undefined) {
  return url || null;
}

function publicImageExists(url: string | null | undefined) {
  const raw = String(url || "").trim();
  if (!raw) return false;
  if (/^https?:\/\//i.test(raw)) return true;

  const normalized = raw.replace(/^public\//, "").replace(/^\/public\//, "/");
  const relative = normalized.startsWith("/") ? normalized.slice(1) : normalized;
  if (!relative || relative.includes("..")) return false;
  return existsSync(path.join(process.cwd(), "public", relative));
}

function asNum(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function parseWTAny(row: AnyRow): { width: number | null; thickness: number | null } {
  const widthRaw = row?.width ?? row?.stripWidth ?? row?.w;
  const thicknessRaw = row?.thickness ?? row?.t;

  const width = Number(widthRaw);
  const thickness = Number(thicknessRaw);
  const hasWidth = Number.isFinite(width) && width > 0;
  const hasThickness = Number.isFinite(thickness) && thickness > 0;

  if (hasWidth || hasThickness) {
    return {
      width: hasWidth ? width : null,
      thickness: hasThickness ? thickness : null,
    };
  }

  const spec = String(row?.spec ?? "").trim();
  if (!spec) return { width: null, thickness: null };

  try {
    const parsed = parseSpecWT(spec);
    const w = parsed?.w != null ? Number(parsed.w) : null;
    const t = parsed?.t != null ? Number(parsed.t) : null;
    return {
      width: w != null && Number.isFinite(w) && w > 0 ? w : null,
      thickness: t != null && Number.isFinite(t) && t > 0 ? t : null,
    };
  } catch {}

  const parts = spec
    .replace(/[xX＊*]/g, "×")
    .split("×")
    .map((item) => item.trim())
    .filter(Boolean);

  if (parts.length < 2) return { width: null, thickness: null };

  const first = Number(parts[0]);
  const last = Number(parts[parts.length - 1]);
  return {
    width: Number.isFinite(first) && first > 0 ? first : null,
    thickness: Number.isFinite(last) && last > 0 ? last : null,
  };
}

async function loadHomeProjects(limit = 6): Promise<HomeProject[]> {
  try {
    const rows = await prisma.project.findMany({
      where: { isPublished: true },
      orderBy: [{ sort: "asc" }, { updatedAt: "desc" }],
      take: limit,
      select: {
        id: true,
        code: true,
        title: true,
        summary: true,
        heroImage: true,
        heroImageThumb: true,
      },
    });

    return rows.map((row) => ({
      id: row.id,
      name: row.title,
      summary: row.summary || null,
      mainImageUrl: passthroughUrl(row.heroImageThumb || row.heroImage),
      href: `/projects/${encodeURIComponent(row.code)}`,
      code: row.code,
    }));
  } catch {
    return [];
  }
}

async function loadHomeProductGallery(
  db: DbLike | null,
  limit = 8
): Promise<HomeProductGalleryItem[]> {
  if (!db) return [];
  const queryLimit = Math.max(limit * 12, 120);

  const queries = [
    `
    SELECT *
    FROM Product
    WHERE (show_on_home = 1 OR is_home = 1)
      AND (main_image_thumb IS NOT NULL OR main_image IS NOT NULL)
    ORDER BY updatedAt DESC, id DESC
    LIMIT ${queryLimit}
    `,
    `
    SELECT *
    FROM Product
    WHERE (featured = 1 OR is_featured = 1)
      AND (main_image_thumb IS NOT NULL OR main_image IS NOT NULL)
    ORDER BY updatedAt DESC, id DESC
    LIMIT ${queryLimit}
    `,
    `
    SELECT *
    FROM Product
    WHERE (main_image_thumb IS NOT NULL AND main_image_thumb <> '')
       OR (main_image IS NOT NULL AND main_image <> '')
    ORDER BY updatedAt DESC, id DESC
    LIMIT ${queryLimit}
    `,
  ];

  const rows: AnyRow[] = [];
  const seenIds = new Set<string>();
  for (const query of queries) {
    const batch = await safeQueryProduct(db, query);
    for (const row of batch) {
      const id = String(row?.id || "").trim();
      if (id && seenIds.has(id)) continue;
      if (id) seenIds.add(id);
      rows.push(row);
    }
  }

  return rows
    .map((row) => {
      const id = toNumber(row.id);
      const slug = pick<string | null>(row, ["slug"], null);
      const name = pick<string>(row, ["name", "title"], `产品-${id}`);
      const productType = pick<string | null>(row, ["productType", "product_type"], null);
      const mainImageUrl = passthroughUrl(
        pick<string | null>(
          row,
          ["main_image_thumb", "mainImageThumb", "main_image", "mainImage"],
          null
        )
      );
      const material = pick<string | null>(row, ["material"], null);
      const summary =
        material ||
        pick<string | null>(row, ["spec", "summary", "short_desc", "brief", "category"], null);

      return {
        id,
        name,
        summary,
        mainImageUrl,
        href: slug ? `/products/${slug}` : `/products/p-${id}`,
        code: String(productType || slug || id),
        productType,
        material,
      };
    })
    .filter((item) => publicImageExists(item.mainImageUrl))
    .slice(0, limit);
}

async function loadProductTypeMap(db: DbLike | null, productTypes: string[]) {
  const map = new Map<
    string,
    {
      id: number;
      name: string;
      slug: string | null;
      href: string;
      productType: string;
      mainImageUrl: string | null;
    }
  >();
  if (!db || productTypes.length === 0) return map;

  const placeholders = productTypes.map(() => "?").join(",");
  const rows = await safeQueryProduct(
    db,
    `
    SELECT id, name, slug, productType, main_image_thumb, main_image
    FROM Product
    WHERE productType IN (${placeholders})
    `,
    productTypes
  );

  for (const row of rows) {
    const productType = pick<string | null>(row, ["productType", "product_type"], null);
    if (!productType) continue;

    const id = toNumber(row.id);
    const slug = pick<string | null>(row, ["slug"], null);
    const name = pick<string>(row, ["name", "title"], `产品-${id}`);
    const mainImageUrl = passthroughUrl(
      pick<string | null>(
        row,
        ["main_image_thumb", "mainImageThumb", "main_image", "mainImage"],
        null
      )
    );

    map.set(productType.trim(), {
      id,
      name,
      slug,
      productType,
      href: slug ? `/products/${slug}` : `/products/p-${id}`,
      mainImageUrl,
    });
  }

  return map;
}

export async function loadHomePriceRows(
  db: DbLike | null,
  options: {
    productTypes?: string[];
    limitPerType?: number;
  } = {}
): Promise<HomePriceRow[]> {
  const requestedTypes = (options.productTypes || [])
    .map((item) => String(item || "").trim())
    .filter(Boolean);
  const orderedTypes = requestedTypes.length
    ? requestedTypes
    : (BASE_PRICE_PRODUCTS || []).map((item) => String(item.code || "").trim()).filter(Boolean);
  if (!orderedTypes.length) return [];

  const productMap = await loadProductTypeMap(db, orderedTypes);
  const catalogLabelMap = new Map(PRODUCT_CATALOG.map((item) => [item.code, item.label]));

  if (!db) return [];

  const limitPerType = Math.max(10, Math.min(80, Number(options.limitPerType) || 24));
  const rows: AnyRow[] = [];
  for (const productType of orderedTypes) {
    let productRows = await safeQuery(
      db,
      `
    SELECT
      productType,
      spec,
      thickness,
      material,
      priceTax,
      priceNet,
      warehouseName,
      sourceName,
      \`key\`,
      updatedAt
    FROM product_price_flat
    WHERE productType = ?
      AND priceTax IS NOT NULL
    ORDER BY updatedAt DESC
    LIMIT ?
    `,
      [productType, limitPerType]
    );

    if (!productRows.length) {
      productRows = await loadBasePriceFallbackRows(db, productType, limitPerType);
    }

    rows.push(...productRows);
  }

  const result: HomePriceRow[] = [];
  const seen = new Set<string>();

  for (const row of rows || []) {
    const productType = String(row?.productType || row?.code || "").trim();
    if (!productType || !orderedTypes.includes(productType)) continue;

    const taxRaw = row?.priceTax ?? row?.taxPrice ?? row?.tax_price ?? row?.price_tax;
    const taxPrice = Number(taxRaw);
    if (!Number.isFinite(taxPrice)) continue;

    const wt = parseWTAny(row);
    const material = row?.material ? String(row.material).trim().toUpperCase() : "";
    const spec = String(row?.spec ?? "—");
    const key = String(row?.key ?? row?.k ?? row?.keyValue ?? row?.rowKey ?? "").trim();
    const dedupeKey =
      key ||
      [productType, spec.trim(), wt.thickness != null ? String(wt.thickness) : "", material]
        .filter(Boolean)
        .join("|");

    if (!dedupeKey || seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const product = productMap.get(productType) || null;
    const netRaw = row?.priceNet ?? row?.netPrice ?? row?.net_price ?? row?.price_net;
    const netPrice = netRaw == null ? null : Number(netRaw);
    const updatedRaw = row?.updatedAt || row?.updated_at || row?.asOf || null;
    const updatedAt = (() => {
      if (!updatedRaw) return null;
      const date =
        updatedRaw instanceof Date ? updatedRaw : new Date(updatedRaw as string | number);
      return Number.isNaN(date.getTime()) ? null : date.toISOString();
    })();

    result.push({
      productId: product?.id || 0,
      productName: product?.name || catalogLabelMap.get(productType) || productType,
      productType,
      key: key || null,
      spec,
      taxPrice,
      netPrice: netRaw == null ? null : Number.isFinite(netPrice) ? netPrice : null,
      factory: row?.factory ? String(row.factory) : null,
      updatedAt,
      href: product?.href || `/prices?code=${encodeURIComponent(productType)}`,
      mainImageUrl: product?.mainImageUrl || null,
      width: wt.width,
      thickness: wt.thickness,
      material: material || null,
    });
  }

  return result.sort((a, b) => {
    const typeDiff =
      orderedTypes.indexOf(a.productType || "") - orderedTypes.indexOf(b.productType || "");
    if (typeDiff !== 0) return typeDiff;

    const widthA = asNum(a.width) ?? Number.MAX_SAFE_INTEGER;
    const widthB = asNum(b.width) ?? Number.MAX_SAFE_INTEGER;
    if (widthA !== widthB) return widthB - widthA;

    const thicknessA = asNum(a.thickness) ?? Number.MAX_SAFE_INTEGER;
    const thicknessB = asNum(b.thickness) ?? Number.MAX_SAFE_INTEGER;
    return thicknessB - thicknessA;
  });
}

export async function loadHomeInitialData() {
  let db: DbLike | null = null;
  try {
    db = (await getDB()) as DbLike;
  } catch {
    db = null;
  }

  const [priceRows, projects, productGallery] = await Promise.all([
    loadHomePriceRows(db),
    loadHomeProjects(6),
    loadHomeProductGallery(db, 8),
  ]);
  return { priceRows, projects, productGallery };
}
