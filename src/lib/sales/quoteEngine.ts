// src/lib/sales/quoteEngine.ts
import { toBusinessIsoString } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import { PRODUCT_CATALOG } from "@/lib/productCatalog";

type FlatRow = {
  id: number;
  productType: string;
  spec: string;
  thickness: string | null;
  material: string | null;
  priceTax: number;
  priceNet: number | null;
  unit: string | null;
  warehouseName: string | null;
  updatedAt: Date;
};

export type QuoteOption = {
  spec: string;
  thickness: string | null;
  material: string | null;
  priceTax: number;
  priceNet: number | null;
  unit: string | null;
  warehouseName: string | null;
  updatedAt: string;
};

export type QuoteResult = {
  ok: boolean;
  status: "matched" | "recommended" | "manager_needed";
  productType?: string | null;
  best?: QuoteOption | null;
  options?: QuoteOption[];
  recommendations?: QuoteOption[];
  message: string;
};

function normalizeSpec(spec: string) {
  return String(spec || "")
    .trim()
    .replace(/[×xX]/g, "*")
    .replace(/\s+/g, "");
}

function parseSpecNumbers(spec: string) {
  const raw = normalizeSpec(spec);
  const parts = raw.split("*").map((x) => Number(x));
  const nums = parts.filter((n) => Number.isFinite(n));
  if (!nums.length) return { width: null, thickness: null };
  if (nums.length === 1) return { width: nums[0], thickness: null };
  return { width: nums[0], thickness: nums[nums.length - 1] };
}

function findProductTypeByName(name: string) {
  const text = String(name || "").trim();
  if (!text) return null;
  for (const item of PRODUCT_CATALOG) {
    if (text.includes(item.label)) return item.code;
    if (item.alias?.some((a) => text.includes(a))) return item.code;
  }
  return null;
}

function toOption(row: FlatRow): QuoteOption {
  return {
    spec: row.spec,
    thickness: row.thickness ?? null,
    material: row.material ?? null,
    priceTax: Number(row.priceTax || 0),
    priceNet: row.priceNet != null ? Number(row.priceNet) : null,
    unit: row.unit ?? "吨",
    warehouseName: row.warehouseName ?? null,
    updatedAt: toBusinessIsoString(row.updatedAt) || new Date().toISOString(),
  };
}

function dedupeRows(rows: FlatRow[]) {
  const seen = new Set<string>();
  const out: FlatRow[] = [];
  for (const r of rows) {
    const key = [
      r.spec,
      r.thickness || "",
      r.material || "",
      r.warehouseName || "",
      r.priceTax,
      r.priceNet ?? "",
    ]
      .map((x) => String(x))
      .join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(r);
  }
  return out;
}

function buildBestOptions(rows: FlatRow[], limit = 3) {
  const deduped = dedupeRows(rows);
  const sorted = deduped
    .slice(0)
    .sort((a, b) => Number(a.priceTax || 0) - Number(b.priceTax || 0));
  return sorted.slice(0, limit).map(toOption);
}

function buildRecommendations(
  rows: FlatRow[],
  thicknessTarget: number | null,
  limit = 3
) {
  const deduped = dedupeRows(rows);
  const scored = deduped.map((r) => {
    const t = Number(r.thickness || 0);
    const diff =
      thicknessTarget != null && Number.isFinite(t) ? Math.abs(t - thicknessTarget) : 9999;
    return { row: r, diff };
  });
  scored.sort((a, b) => a.diff - b.diff || Number(a.row.priceTax) - Number(b.row.priceTax));
  return scored.slice(0, limit).map((s) => toOption(s.row));
}

export async function buildQuote({
  productName,
  productSpec,
  material,
  productType: productTypeInput,
}: {
  productName: string;
  productSpec?: string | null;
  material?: string | null;
  productType?: string | null;
}): Promise<QuoteResult> {
  const productType = productTypeInput || findProductTypeByName(productName);
  if (!productType) {
    return {
      ok: false,
      status: "manager_needed",
      message: "暂未识别到产品类型，建议联系经理报价。",
    };
  }

  const specRaw = productSpec ? normalizeSpec(productSpec) : "";
  const { width, thickness } = parseSpecNumbers(specRaw);
  const thicknessStr =
    thickness != null && Number.isFinite(thickness) ? String(thickness) : null;

  const whereExact: { productType: string; spec?: string; thickness?: string; material?: string } = {
    productType,
  };
  if (specRaw) whereExact.spec = specRaw;
  if (thicknessStr) whereExact.thickness = thicknessStr;
  if (material) whereExact.material = String(material);

  const exactRows = specRaw
    ? await prisma.productpriceflat.findMany({
        where: whereExact,
        orderBy: { priceTax: "asc" },
        take: 20,
      })
    : [];

  if (exactRows.length > 0) {
    const options = buildBestOptions(exactRows);
    return {
      ok: true,
      status: "matched",
      productType,
      best: options[0] || null,
      options,
      message: "已匹配到对应规格价格，已给出最优到厂价。",
    };
  }

  const whereRecommend: { productType: string; spec?: { contains: string } } = { productType };
  if (width != null) {
    whereRecommend.spec = { contains: String(width) };
  }

  const recommendRows = await prisma.productpriceflat.findMany({
    where: whereRecommend,
    orderBy: { updatedAt: "desc" },
    take: 200,
  });

  if (recommendRows.length > 0) {
    const recommendations = buildRecommendations(recommendRows as FlatRow[], thickness);
    return {
      ok: true,
      status: "recommended",
      productType,
      recommendations,
      message: "当前规格非常规，已推荐接近规格供参考。",
    };
  }

  return {
    ok: false,
    status: "manager_needed",
    productType,
    message: "当前无可用价格，建议联系经理一单一议。",
  };
}
