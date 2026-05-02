import { PRODUCT_CATALOG, getCatalogItem, resolveProductCode } from "@/lib/productCatalog";
import { readUnifiedSnapshotRows } from "@/lib/pricing/snapshotReader";
import { sanitizeSlug } from "@/lib/seo/productSlug";
import type { UnifiedQuoteRow } from "@/lib/pricing/unifiedSnapshot";

export type ProductSpecSeoProduct = {
  id: number;
  name: string;
  slug: string | null;
  category?: string | null;
  productType?: string | null;
  spec?: string | null;
  main_image?: string | null;
  updatedAt?: Date | string | null;
};

export type ProductSpecSeoEntry = {
  slug: string;
  spec: string;
  thickness: string | null;
  displaySpec: string;
  productType: string;
  priceTaxMin: number | null;
  priceTaxMax: number | null;
  quoteCount: number;
  warehouseCount: number;
  warehouses: string[];
  materials: string[];
  updatedAt: Date | null;
};

type SpecBucket = {
  spec: string;
  thickness: string | null;
  displaySpec: string;
  rows: UnifiedQuoteRow[];
};

const PREFERRED_STRIP_WIDTHS: Record<string, number[]> = {
  strip_galvanized: [275, 272, 355, 255, 295, 315, 335, 375, 406, 413, 245, 235, 225, 215],
  strip_hot: [272, 275, 355, 255, 295, 315, 335, 375, 406, 413, 245, 235, 225, 215],
  coil_galvanized: [1000, 1250],
  coil_color: [1000, 1200, 1250, 1220],
};

const PREFERRED_THICKNESSES = [2.5, 2.75, 2, 3, 1.8, 1.5, 1.3, 1.4, 1.7, 1.9];

function cleanText(value: unknown) {
  return String(value ?? "").trim();
}

function normalizeSpec(value: unknown) {
  return cleanText(value).replace(/[×xX]/g, "*").replace(/\s+/g, "");
}

function normalizeNumberText(value: unknown) {
  const raw = cleanText(value);
  if (!raw) return "";
  const n = Number(raw);
  if (!Number.isFinite(n)) return raw;
  return Number.isInteger(n) ? String(n) : String(n).replace(/\.0+$/, "");
}

function toNumber(value: unknown) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function toDate(value: unknown) {
  const date = value instanceof Date ? value : new Date(String(value || ""));
  return Number.isFinite(date.getTime()) ? date : null;
}

function firstNumber(value: unknown) {
  const match = normalizeSpec(value).match(/\d+(?:\.\d+)?/);
  if (!match?.[0]) return null;
  const n = Number(match[0]);
  return Number.isFinite(n) ? n : null;
}

function isStripLike(productType: string) {
  const item = getCatalogItem(productType);
  const category = item?.category || "";
  return (
    category === "带钢" ||
    category === "板卷" ||
    productType.startsWith("strip_") ||
    productType.startsWith("coil_")
  );
}

function getProductType(product: ProductSpecSeoProduct) {
  const raw = cleanText(product.productType);
  return resolveProductCode(raw) || raw;
}

function getRowSpec(row: UnifiedQuoteRow, productType: string) {
  const width = normalizeNumberText((row as UnifiedQuoteRow & { width?: unknown }).width);
  const spec = normalizeSpec(row.spec);
  if (isStripLike(productType) && width) return width;
  return spec;
}

function getDisplaySpec(row: UnifiedQuoteRow, productType: string) {
  const spec = getRowSpec(row, productType);
  const thickness = normalizeNumberText(row.thickness);
  if (!spec) return "";
  if (!thickness) return spec;
  return `${spec}*${thickness}`;
}

function findRank(value: number | null, preferred: number[]) {
  if (value == null) return Number.MAX_SAFE_INTEGER;
  const rank = preferred.findIndex((item) => Math.abs(item - value) < 0.0001);
  return rank >= 0 ? rank : Number.MAX_SAFE_INTEGER;
}

function getSpecPriority(product: ProductSpecSeoProduct, entry: ProductSpecSeoEntry) {
  const productType = entry.productType;
  const width = firstNumber(entry.spec);
  const thickness = firstNumber(entry.thickness);
  const publishedWidth = firstNumber(product.spec);
  const preferredWidths = PREFERRED_STRIP_WIDTHS[productType] || [];

  if (isStripLike(productType)) {
    const widthRank = findRank(width, preferredWidths);
    const publishedWidthRank =
      publishedWidth != null && width != null && Math.abs(width - publishedWidth) < 0.0001 ? -1 : 0;
    const thicknessRank = findRank(thickness, PREFERRED_THICKNESSES);
    return [publishedWidthRank, widthRank, thicknessRank];
  }

  return [0, 0, 0];
}

function comparePriority(left: number[], right: number[]) {
  const length = Math.max(left.length, right.length);
  for (let i = 0; i < length; i += 1) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function buildProductSpecSeoSlug(displaySpec: string) {
  return sanitizeSlug(normalizeSpec(displaySpec)) || "";
}

function summarizeStrings(values: Iterable<unknown>, limit: number) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const text = cleanText(value);
    if (!text || seen.has(text)) continue;
    seen.add(text);
    out.push(text);
    if (out.length >= limit) break;
  }
  return out;
}

function toEntry(productType: string, bucket: SpecBucket): ProductSpecSeoEntry | null {
  const slug = buildProductSpecSeoSlug(bucket.displaySpec);
  if (!slug) return null;

  const priceValues = bucket.rows
    .map((row) => toNumber(row.priceTax))
    .filter((price): price is number => price != null && price > 0);
  const dates = bucket.rows
    .map((row) => toDate(row.updatedAt))
    .filter((date): date is Date => date != null);
  const latestDate = dates.length
    ? new Date(Math.max(...dates.map((date) => date.getTime())))
    : null;
  const warehouses = summarizeStrings(
    bucket.rows.map((row) => row.warehouseName || row.factory),
    6
  );
  const materials = summarizeStrings(
    bucket.rows.map((row) => String(row.material || "").toUpperCase()),
    6
  );

  return {
    slug,
    spec: bucket.spec,
    thickness: bucket.thickness,
    displaySpec: bucket.displaySpec,
    productType,
    priceTaxMin: priceValues.length ? Math.min(...priceValues) : null,
    priceTaxMax: priceValues.length ? Math.max(...priceValues) : null,
    quoteCount: bucket.rows.length,
    warehouseCount: new Set(
      bucket.rows.map((row) => cleanText(row.warehouseName || row.factory)).filter(Boolean)
    ).size,
    warehouses,
    materials,
    updatedAt: latestDate,
  };
}

export async function listProductSpecSeoEntries(
  product: ProductSpecSeoProduct,
  options?: { limit?: number }
) {
  const productType = getProductType(product);
  if (!productType || !PRODUCT_CATALOG.some((item) => item.code === productType)) return [];

  const rows = await readUnifiedSnapshotRows(productType, {
    takeRaw: 80,
    takeFinal: 5000,
    dropInvalidPrice: true,
    includeWarehouseVariants: true,
    includeSourceVariants: false,
  });

  const buckets = new Map<string, SpecBucket>();
  for (const row of rows) {
    const displaySpec = getDisplaySpec(row, productType);
    if (!displaySpec) continue;

    const slug = buildProductSpecSeoSlug(displaySpec);
    if (!slug) continue;

    const current = buckets.get(slug);
    if (current) {
      current.rows.push(row);
      continue;
    }

    buckets.set(slug, {
      spec: getRowSpec(row, productType),
      thickness: normalizeNumberText(row.thickness) || null,
      displaySpec,
      rows: [row],
    });
  }

  const entries = Array.from(buckets.values())
    .map((bucket) => toEntry(productType, bucket))
    .filter((entry): entry is ProductSpecSeoEntry => entry != null)
    .sort((a, b) => {
      const priorityDiff = comparePriority(
        getSpecPriority(product, a),
        getSpecPriority(product, b)
      );
      if (priorityDiff !== 0) return priorityDiff;
      const aDate = a.updatedAt?.getTime() || 0;
      const bDate = b.updatedAt?.getTime() || 0;
      if (aDate !== bDate) return bDate - aDate;
      if (a.quoteCount !== b.quoteCount) return b.quoteCount - a.quoteCount;
      return a.displaySpec.localeCompare(b.displaySpec, "zh-CN", { numeric: true });
    });

  return entries.slice(0, Math.max(1, options?.limit ?? 80));
}

export async function getProductSpecSeoEntry(product: ProductSpecSeoProduct, specSlug: string) {
  const wanted = cleanText(specSlug).toLowerCase();
  if (!wanted) return null;
  const entries = await listProductSpecSeoEntries(product, { limit: 5000 });
  return entries.find((entry) => entry.slug === wanted) || null;
}
