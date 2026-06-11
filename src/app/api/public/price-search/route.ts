import { NextRequest, NextResponse } from "next/server";
import {
  getParseStrategy,
  getProductCategory,
  getProductLabel,
  resolveProductCode,
} from "@/lib/productCatalog";
import { readRowsPreferFlat } from "@/lib/pricing/flatPriceQuery";
import { parseSteelHashRangeSpec } from "@/lib/specParser";
import { parseSpecWT } from "@/lib/pricing/unifiedSnapshot";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type LooseRecord = Record<string, unknown>;

type CandidateRow = {
  key: string | null;
  spec: string | null;
  thickness: string | null;
  material: string | null;
  warehouseName: string | null;
  priceTax: number | null;
  priceNet: number | null;
  updatedAt: string | null;
  sourceTable: string | null;
};

function normalizeText(input: unknown) {
  return String(input || "").trim();
}

function normalizeSpec(input: unknown) {
  return normalizeText(input).replace(/[×xX]/g, "*").replace(/\s+/g, "");
}

function normalizeMaterial(input: unknown) {
  return normalizeText(input).toUpperCase().replace(/\s+/g, "");
}

function toNum(input: unknown): number | null {
  const n = Number(input);
  return Number.isFinite(n) ? n : null;
}

function toPositiveNum(input: unknown): number | null {
  const n = Number(input);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function extractFirstNum(input: unknown): number | null {
  const m = normalizeSpec(input).match(/^([0-9]+(?:\.[0-9]+)?)/);
  return m ? toNum(m[1]) : null;
}

function sameNum(a: unknown, b: unknown, eps = 1e-6) {
  const aa = Number(a);
  const bb = Number(b);
  if (!Number.isFinite(aa) || !Number.isFinite(bb)) return false;
  return Math.abs(aa - bb) <= eps;
}

function shouldKeepMaterial(rowMaterial: string | null, queryMaterial: string) {
  if (!queryMaterial) return true;
  const current = normalizeMaterial(rowMaterial);
  return !current || current === queryMaterial;
}

function compareRows(a: CandidateRow, b: CandidateRow) {
  const pa = a.priceTax ?? Number.POSITIVE_INFINITY;
  const pb = b.priceTax ?? Number.POSITIVE_INFINITY;
  if (pa !== pb) return pa - pb;

  const ta = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
  const tb = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
  return tb - ta;
}

function shapeRow(row: LooseRecord): CandidateRow {
  return {
    key: normalizeText(row.key) || null,
    spec: normalizeText(row.spec) || null,
    thickness: normalizeText(row.thickness) || null,
    material: normalizeText(row.material) || null,
    warehouseName: normalizeText(row.warehouseName || row.factory) || null,
    priceTax: toPositiveNum(row.priceTax),
    priceNet: toPositiveNum(row.priceNet),
    updatedAt: normalizeText(row.updatedAt) || null,
    sourceTable: normalizeText(row.sourceTable) || null,
  };
}

function splitNumericSpec(
  strategy: string | undefined,
  rawSpec: string,
  rawThickness: string
): { spec: string; thickness: string } {
  const spec = normalizeSpec(rawSpec);
  const thickness = normalizeSpec(rawThickness);
  if (!spec) return { spec: "", thickness };

  const parts = spec.split("*").filter(Boolean);
  if (thickness) return { spec, thickness };

  if (strategy === "WT" && parts.length >= 2) {
    const parsed = parseSpecWT(spec);
    const width = parsed.w != null ? String(parsed.w) : parts[0];
    const parsedThickness = parsed.t != null ? String(parsed.t) : parts[1];
    return { spec: width, thickness: parsedThickness };
  }

  if (strategy === "AB_C" && parts.length >= 3) {
    return { spec: parts.slice(0, 2).join("*"), thickness: parts[2] };
  }

  if ((strategy === "ABC_T" || strategy === "MODEL_THICKNESS") && parts.length >= 4) {
    return { spec: parts.slice(0, -1).join("*"), thickness: parts[parts.length - 1] };
  }

  if (strategy === "MAX_MIN" && parts.length >= 2) {
    return { spec: parts[0], thickness: parts[1] };
  }

  return { spec, thickness: "" };
}

function buildGroupKey(row: CandidateRow) {
  return [
    normalizeSpec(row.spec),
    normalizeSpec(row.thickness),
    normalizeMaterial(row.material),
  ].join("|");
}

function buildCandidateItem(row: CandidateRow) {
  return {
    spec: row.spec,
    thickness: row.thickness,
    material: row.material,
    priceTaxIncluded: row.priceTax,
    priceNet: row.priceNet,
    unit: "元/吨",
    warehouseName: row.warehouseName,
    updatedAt: row.updatedAt,
    sourceTable: row.sourceTable,
    key: row.key,
  };
}

function findCandidateRows(
  rows: CandidateRow[],
  options: {
    category: string;
    strategy?: string;
    rawSpec: string;
    rawThickness: string;
    rawMaterial: string;
  }
) {
  const queryMaterial = normalizeMaterial(options.rawMaterial);
  const querySpecRaw = normalizeSpec(options.rawSpec);
  const queryThicknessRaw = normalizeSpec(options.rawThickness);

  if (!querySpecRaw) return [] as CandidateRow[];

  if (options.strategy === "STEEL_HASH_RANGE") {
    const parsed = parseSteelHashRangeSpec(querySpecRaw);
    return rows.filter((row) => {
      if (!shouldKeepMaterial(row.material, queryMaterial)) return false;
      const rowParsed = parseSteelHashRangeSpec(String(row.spec || ""));

      if (parsed.weightText) {
        return rowParsed.normalizedCompact === parsed.normalizedCompact;
      }

      if (parsed.model) {
        return rowParsed.model === parsed.model;
      }

      return normalizeSpec(row.spec) === querySpecRaw;
    });
  }

  const inferred = splitNumericSpec(options.strategy, querySpecRaw, queryThicknessRaw);
  const inferredSpec = inferred.spec;
  const inferredThickness = inferred.thickness;
  const inferredFirstNum = extractFirstNum(inferredSpec);

  return rows.filter((row) => {
    if (!shouldKeepMaterial(row.material, queryMaterial)) return false;

    const rowSpec = normalizeSpec(row.spec);
    const rowThickness = normalizeSpec(row.thickness);

    if (options.strategy === "WT") {
      const rowWidth = extractFirstNum(rowSpec);
      if (inferredFirstNum != null && rowWidth != null && !sameNum(inferredFirstNum, rowWidth)) {
        return false;
      }
      if (inferredThickness && rowThickness && !sameNum(inferredThickness, rowThickness)) {
        return false;
      }
      return true;
    }

    if (
      options.strategy === "AB_C" ||
      options.strategy === "ABC_T" ||
      options.strategy === "MODEL_THICKNESS" ||
      options.strategy === "MAX_MIN"
    ) {
      if (inferredSpec && rowSpec !== inferredSpec) return false;
      if (inferredThickness && rowThickness && !sameNum(inferredThickness, rowThickness)) {
        return false;
      }
      return true;
    }

    if (options.category === "型钢") {
      return rowSpec === inferredSpec;
    }

    if (!rowSpec.includes(inferredSpec)) return false;
    if (inferredThickness && rowThickness && !sameNum(inferredThickness, rowThickness)) {
      return false;
    }
    return true;
  });
}

async function fetchBestPrice(
  req: NextRequest,
  productType: string,
  row: CandidateRow
): Promise<LooseRecord | null> {
  const url = new URL("/api/public/board-price", req.nextUrl.origin);
  url.searchParams.set("productType", productType);
  if (row.spec) url.searchParams.set("spec", row.spec);
  if (row.thickness) url.searchParams.set("thickness", row.thickness);
  if (row.material) url.searchParams.set("material", row.material);

  const headers = new Headers();
  const cookie = req.headers.get("cookie");
  if (cookie) headers.set("cookie", cookie);

  try {
    const res = await fetch(url.toString(), {
      method: "GET",
      headers,
      cache: "no-store",
    });
    const json = (await res.json().catch(() => null)) as LooseRecord | null;
    if (!json || !json.ok) return null;
    const data = json.data;
    return data && typeof data === "object" ? (data as LooseRecord) : null;
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  try {
    const productName = normalizeText(req.nextUrl.searchParams.get("productName"));
    const rawSpec = normalizeText(req.nextUrl.searchParams.get("spec"));
    const rawThickness = normalizeText(req.nextUrl.searchParams.get("thickness"));
    const rawMaterial = normalizeText(req.nextUrl.searchParams.get("material"));

    if (!productName) {
      return NextResponse.json(
        { ok: false, ambiguous: false, error: "缺少 productName" },
        { status: 400 }
      );
    }

    if (!rawSpec) {
      return NextResponse.json(
        { ok: false, ambiguous: false, error: "缺少 spec" },
        { status: 400 }
      );
    }

    const productType = resolveProductCode(productName);
    if (!productType) {
      return NextResponse.json(
        {
          ok: false,
          ambiguous: false,
          productName,
          spec: rawSpec,
          error: "未识别到产品类型",
        },
        { status: 404 }
      );
    }

    const category = getProductCategory(productType);
    const strategy = getParseStrategy(productType);
    const read = await readRowsPreferFlat(productType, {
      flatTake: 5000,
      snapshotTakeRaw: 300,
      snapshotTakeFinal: 5000,
      includeSourceVariants: true,
    });

    const candidateRows = findCandidateRows(
      read.rows.map((row) => shapeRow(row as LooseRecord)),
      {
        category,
        strategy,
        rawSpec,
        rawThickness,
        rawMaterial,
      }
    );

    if (!candidateRows.length) {
      return NextResponse.json({
        ok: false,
        ambiguous: false,
        productName: getProductLabel(productType) || productName,
        spec: rawSpec,
        thickness: rawThickness || null,
        material: rawMaterial || null,
        resolvedProductType: productType,
        error: "目前没有直接可用价格",
      });
    }

    const grouped = new Map<string, CandidateRow>();
    for (const row of candidateRows.sort(compareRows)) {
      const key = buildGroupKey(row);
      if (!grouped.has(key)) grouped.set(key, row);
    }
    const uniqueCandidates = Array.from(grouped.values()).sort(compareRows);

    if (uniqueCandidates.length > 1) {
      return NextResponse.json({
        ok: false,
        ambiguous: true,
        productName: getProductLabel(productType) || productName,
        spec: rawSpec,
        thickness: rawThickness || null,
        material: rawMaterial || null,
        resolvedProductType: productType,
        candidates: uniqueCandidates.slice(0, 10).map(buildCandidateItem),
      });
    }

    const only = uniqueCandidates[0];
    const best = (await fetchBestPrice(req, productType, only)) || (only as unknown as LooseRecord);

    return NextResponse.json({
      ok: true,
      ambiguous: false,
      productName: getProductLabel(productType) || productName,
      spec: rawSpec,
      thickness: rawThickness || only.thickness || null,
      material: rawMaterial || only.material || null,
      resolvedProductType: productType,
      resolvedSpec: normalizeText(best.spec) || only.spec,
      priceTaxIncluded: toPositiveNum(best.priceTax) ?? only.priceTax,
      priceNet: toPositiveNum(best.priceNet) ?? only.priceNet,
      unit: "元/吨",
      warehouseName: normalizeText(best.warehouseName) || only.warehouseName,
      updatedAt: normalizeText(best.updatedAt) || only.updatedAt,
      sourceTable: normalizeText(best.sourceTable) || only.sourceTable,
      key: normalizeText(best.key) || only.key,
    });
  } catch (error) {
    console.error("GET /api/public/price-search error:", error);
    return NextResponse.json({ ok: false, ambiguous: false, error: "查询失败" }, { status: 500 });
  }
}
