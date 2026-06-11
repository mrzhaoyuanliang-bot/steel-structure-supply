import { prisma } from "@/lib/prisma";
import { getParseStrategy } from "@/lib/productCatalog";
import { readUnifiedSnapshotRows } from "@/lib/pricing/snapshotReader";

export type FlatPriceQueryRow = {
  key: string | null;
  warehouseName: string | null;
  spec: string | null;
  thickness: string | null;
  material: string | null;
  priceTax: number | null;
  priceNet: number | null;
  updatedAt: Date | string | null;
  latitude: number | null;
  longitude: number | null;
  sourceTable: string | null;
  sourceType?: string | null;
  sourceKey?: string | null;
  sourceName?: string | null;
};

type LooseRecord = Record<string, unknown>;

const asRecord = (value: unknown): LooseRecord | null =>
  value && typeof value === "object" ? (value as LooseRecord) : null;

export function toFlatPriceNum(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function normalizeFlatPriceText(value: unknown) {
  return value === null || value === undefined ? "" : String(value).trim();
}

export function normalizeFlatPriceSpec(value: unknown) {
  return normalizeFlatPriceText(value).replace(/[×xX]/g, "*").replace(/\s+/g, "");
}

export function normalizeFlatPriceMaterial(value: unknown) {
  return normalizeFlatPriceText(value).toUpperCase().replace(/\s+/g, "");
}

export function sameFlatPriceNum(a: unknown, b: unknown, eps = 1e-6) {
  const aa = Number(a);
  const bb = Number(b);
  if (!Number.isFinite(aa) || !Number.isFinite(bb)) return false;
  return Math.abs(aa - bb) <= eps;
}

export function extractFlatPriceWidth(spec: string) {
  const s = normalizeFlatPriceSpec(spec);
  const m = s.match(/^(\d+(?:\.\d+)?)(?:\*|$)/);
  return m ? Number(m[1]) : NaN;
}

export function extractFlatPriceThickness(spec: string) {
  const s = normalizeFlatPriceSpec(spec);
  const m = s.match(/^\d+(?:\.\d+)?\*(\d+(?:\.\d+)?)$/);
  return m ? Number(m[1]) : NaN;
}

export function isRoundSteelProduct(productType: string) {
  return productType === "round_steel" || productType === "round_gi_steel";
}

export function priceTaxSortValue(row: unknown): number {
  const rec = asRecord(row) || {};
  const p = Number(rec.priceTax);
  return Number.isFinite(p) && p > 0 ? p : 9e15;
}

export function shapePublicPriceRow(row: LooseRecord, canSeeNet: boolean) {
  const latitude = toFlatPriceNum(row.latitude);
  const longitude = toFlatPriceNum(row.longitude);
  const priceTax = toFlatPriceNum(row.priceTax);
  const priceNet = canSeeNet ? toFlatPriceNum(row.priceNet) : null;

  return {
    key: row.key || null,
    warehouseName: row.warehouseName || null,
    spec: row.spec || null,
    thickness: row.thickness || null,
    material: row.material || null,
    priceTax,
    priceNet,
    updatedAt: row.updatedAt || null,
    latitude,
    longitude,
    warehouseLat: latitude,
    warehouseLng: longitude,
    sourceTable: row.sourceTable || null,
  };
}

function matchSpec(strategy: string, rowSpecRaw: unknown, querySpecRaw: string) {
  const rowSpec = normalizeFlatPriceSpec(rowSpecRaw);
  const qSpec = normalizeFlatPriceSpec(querySpecRaw);
  if (!qSpec) return true;
  if (!rowSpec) return false;

  if (strategy === "WT") {
    const rw = extractFlatPriceWidth(rowSpec);
    const qw = extractFlatPriceWidth(qSpec);
    if (Number.isFinite(rw) && Number.isFinite(qw)) return sameFlatPriceNum(rw, qw);
    return rowSpec === qSpec;
  }

  return rowSpec === qSpec || rowSpec.startsWith(`${qSpec}*`);
}

function mapFlatDbRow(row: {
  key: string | null;
  warehouseName: string | null;
  spec: string;
  thickness: string | null;
  material: string | null;
  priceTax: number;
  priceNet: number | null;
  updatedAt: Date;
  latitude: number | null;
  longitude: number | null;
  sourceTable: string | null;
  sourceType?: string | null;
  sourceKey?: string | null;
  sourceName?: string | null;
}): FlatPriceQueryRow {
  return {
    key: normalizeFlatPriceText(row.key) || null,
    warehouseName: row.warehouseName || null,
    spec: row.spec || null,
    thickness: row.thickness || null,
    material: row.material || null,
    priceTax: toFlatPriceNum(row.priceTax),
    priceNet: toFlatPriceNum(row.priceNet),
    updatedAt: row.updatedAt || null,
    latitude: toFlatPriceNum(row.latitude),
    longitude: toFlatPriceNum(row.longitude),
    sourceTable: row.sourceTable || null,
    sourceType: row.sourceType || null,
    sourceKey: row.sourceKey || null,
    sourceName: row.sourceName || null,
  };
}

function mapSnapshotRow(row: unknown, canSeeNet: boolean): FlatPriceQueryRow {
  const rr = asRecord(row) || {};
  return {
    key: normalizeFlatPriceText(rr.key || rr.k) || null,
    warehouseName:
      normalizeFlatPriceText(rr.warehouseName || rr.warehouse || rr.source || rr.factory) || null,
    spec: normalizeFlatPriceText(rr.spec || rr.specification || rr.model) || null,
    thickness: normalizeFlatPriceText(rr.thickness) || null,
    material: normalizeFlatPriceText(rr.material || rr.mat) || null,
    priceTax: toFlatPriceNum(rr.priceTax || rr.taxPrice || rr.tax_price || rr.price_tax),
    priceNet: canSeeNet
      ? toFlatPriceNum(rr.priceNet || rr.netPrice || rr.net_price || rr.price_net)
      : null,
    updatedAt:
      normalizeFlatPriceText(rr.updatedAt || rr.updateTime || rr.update_time || rr.time) || null,
    latitude: toFlatPriceNum(rr.latitude || rr.warehouseLat || rr.warehouse_lat),
    longitude: toFlatPriceNum(rr.longitude || rr.warehouseLng || rr.warehouse_lng),
    sourceTable: normalizeFlatPriceText(rr.sourceTable) || null,
    sourceType: normalizeFlatPriceText(rr.sourceType) || null,
    sourceKey: normalizeFlatPriceText(rr.sourceKey) || null,
    sourceName: normalizeFlatPriceText(rr.sourceName || rr.factory) || null,
  };
}

export async function readFlatPriceRows(
  productType: string,
  opt?: { canSeeNet?: boolean; take?: number }
): Promise<FlatPriceQueryRow[]> {
  const normalizedProductType = normalizeFlatPriceText(productType);
  if (!normalizedProductType) return [];

  const rows = await prisma.productpriceflat.findMany({
    where: { productType: normalizedProductType },
    orderBy: { priceTax: "asc" },
    take: Math.min(Math.max(Number(opt?.take || 5000), 1), 10000),
    select: {
      key: true,
      warehouseName: true,
      spec: true,
      thickness: true,
      material: true,
      priceTax: true,
      priceNet: true,
      updatedAt: true,
      latitude: true,
      longitude: true,
      sourceTable: true,
      sourceType: true,
      sourceKey: true,
      sourceName: true,
    },
  });

  const canSeeNet = !!opt?.canSeeNet;
  return rows.map((row) => {
    const mapped = mapFlatDbRow(row);
    return canSeeNet ? mapped : { ...mapped, priceNet: null };
  });
}

export async function readRowsPreferFlat(
  productType: string,
  opt?: {
    canSeeNet?: boolean;
    flatTake?: number;
    snapshotTakeRaw?: number;
    snapshotTakeFinal?: number;
    includeSourceVariants?: boolean;
  }
): Promise<{ rows: FlatPriceQueryRow[]; source: "flat" | "snapshot" | "empty" }> {
  const flatRows = await readFlatPriceRows(productType, {
    canSeeNet: opt?.canSeeNet,
    take: opt?.flatTake,
  });
  if (flatRows.length) return { rows: flatRows, source: "flat" };

  const snapshotRows = await readUnifiedSnapshotRows(productType, {
    takeRaw: opt?.snapshotTakeRaw ?? 80,
    takeFinal: opt?.snapshotTakeFinal ?? 1200,
    dropInvalidPrice: true,
    includeWarehouseVariants: true,
    includeSourceVariants: opt?.includeSourceVariants ?? true,
  });

  const rows = snapshotRows.map((row) => mapSnapshotRow(row, !!opt?.canSeeNet));
  return { rows, source: rows.length ? "snapshot" : "empty" };
}

export function filterBestPriceRows(
  rows: FlatPriceQueryRow[],
  params: {
    productType: string;
    spec?: string | null;
    thickness?: string | number | null;
    material?: string | null;
    looseWidthMatch?: boolean;
  }
) {
  const strategy = getParseStrategy(params.productType);
  const specNorm = params.spec ? normalizeFlatPriceSpec(params.spec) : "";
  const thickNum =
    params.thickness === null || params.thickness === undefined || params.thickness === ""
      ? null
      : toFlatPriceNum(params.thickness);
  const effectiveThickNum = isRoundSteelProduct(params.productType) ? null : thickNum;
  const materialNorm = normalizeFlatPriceMaterial(params.material);

  return rows.filter((row) => {
    const specOk = (() => {
      if (!specNorm) return true;
      if (params.looseWidthMatch && effectiveThickNum != null) {
        const qWidth = extractFlatPriceWidth(specNorm);
        const rWidth = extractFlatPriceWidth(String(row.spec || ""));
        const rowThick = toFlatPriceNum(row.thickness);
        return (
          Number.isFinite(qWidth) &&
          Number.isFinite(rWidth) &&
          sameFlatPriceNum(qWidth, rWidth) &&
          rowThick != null &&
          sameFlatPriceNum(rowThick, effectiveThickNum)
        );
      }
      return matchSpec(strategy, row.spec, specNorm);
    })();

    if (!specOk) return false;

    const thkOk =
      effectiveThickNum == null ||
      (() => {
        const rowThick = toFlatPriceNum(row.thickness);
        return rowThick != null && sameFlatPriceNum(rowThick, effectiveThickNum);
      })();
    if (!thkOk) return false;

    if (!materialNorm) return true;
    const rowMaterial = normalizeFlatPriceMaterial(row.material);
    return !rowMaterial || rowMaterial === materialNorm;
  });
}

export async function findBestPricePreferFlat(params: {
  productType: string;
  spec?: string | null;
  thickness?: string | number | null;
  material?: string | null;
  canSeeNet?: boolean;
  looseWidthMatch?: boolean;
}) {
  const productType = normalizeFlatPriceText(params.productType);
  if (!productType) return { row: null, rows: [] as FlatPriceQueryRow[], source: "empty" as const };

  const read = await readRowsPreferFlat(productType, {
    canSeeNet: !!params.canSeeNet,
    flatTake: 5000,
    snapshotTakeRaw: 80,
    snapshotTakeFinal: 1200,
    includeSourceVariants: true,
  });

  const candidates = filterBestPriceRows(read.rows, {
    productType,
    spec: params.spec,
    thickness: params.thickness,
    material: params.material,
    looseWidthMatch: params.looseWidthMatch,
  }).sort((a, b) => priceTaxSortValue(a) - priceTaxSortValue(b));

  return {
    row: candidates[0] || null,
    rows: candidates,
    source: read.source,
  };
}
