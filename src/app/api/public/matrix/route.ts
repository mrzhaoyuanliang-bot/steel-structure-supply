// /Users/zhaoyuanliang/www/gangxintong-frontend-server-2026-01-18 5/src/app/api/public/matrix/route.ts
// ✅ 按 SPEC_CONVENTION 统一：spec=展示型号；specRaw=搜索兼容；thickness/material 独立字段
// ✅ 修复：c_steel / z_steel 展示一律以 unifiedSnapshot 输出的 r.spec 为准（不再从 width/stripWidth 猜型号）
// ✅ 搜索兼容：MODEL_THICKNESS（C/Z）自动补一个 “spec*thickness” 的兼容串，保证你搜 80*40*20*2.5 也能命中
// ✅ 列表默认展开多仓库：includeWarehouseVariants=true（同规格可显示天钢/大邱庄等）
// ✅ 新增：到厂最优推荐（支持 ulat/ulng；无定位则按含税最低兜底）；推荐行置顶返回 recommendedRow
// ✅ 运距/运费估算：统一走 src/lib/logistics.ts（仅用于后台推荐排序，不建议前台直出“到厂价/运费”）

import { NextRequest, NextResponse } from "next/server";
import { parseBusinessDate } from "@/lib/date";
import { readUnifiedSnapshotRows } from "@/lib/pricing/snapshotReader";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { PRODUCT_CATALOG, getParseStrategy } from "@/lib/productCatalog";
import { calculateDistance, estimateFreightPerTon, getFreightIndex } from "@/lib/logistics";
import { formatWeightDisplayForProductRow } from "@/lib/steelWeight";
import {
  buildSearchSpecAliases,
  isRoundPipeSearchProduct,
  normalizeSearchSpec,
} from "@/utils/spec-helper";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function toNum(v: unknown, fallback: number | null = null) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function readOptionalNum(v: string | null): number | null {
  if (v == null) return null;
  const text = v.trim();
  if (!text) return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
}
type LooseRecord = Record<string, unknown>;

type MatrixRow = LooseRecord & {
  key?: string | null;
  priceTax?: number | null;
  priceNet?: number | null;
  weightPerMeter?: number | null;
  weightPerPiece?: number | null;
  weight?: number | null;
  weightDisplayText?: string | null;
  pack?: string | null;
  latitude?: number | null;
  longitude?: number | null;
};

const asRecord = (value: unknown): LooseRecord | null =>
  value && typeof value === "object" ? (value as LooseRecord) : null;

function normStr(v: unknown) {
  return v === null || v === undefined ? "" : String(v).trim();
}
function normSpecSep(s: unknown) {
  return normalizeSearchSpec(String(s || ""));
}
function sameNum(a: number, b: number, eps = 1e-6) {
  return Math.abs(a - b) <= eps;
}

function splitSpecParts(specRaw: unknown) {
  return normSpecSep(specRaw)
    .split("*")
    .map((part) => part.trim())
    .filter(Boolean);
}

function compareSquareRectSpec(aRaw: unknown, bRaw: unknown) {
  const aParts = splitSpecParts(aRaw);
  const bParts = splitSpecParts(bRaw);
  const aNums = aParts.map((part) => toNum(part, null));
  const bNums = bParts.map((part) => toNum(part, null));

  if (
    aNums.length < 2 ||
    bNums.length < 2 ||
    aNums.some((n) => n === null) ||
    bNums.some((n) => n === null)
  ) {
    return 0;
  }

  const a1 = aNums[0] as number;
  const a2 = aNums[1] as number;
  const b1 = bNums[0] as number;
  const b2 = bNums[1] as number;

  const aMin = Math.min(a1, a2);
  const aMax = Math.max(a1, a2);
  const bMin = Math.min(b1, b2);
  const bMax = Math.max(b1, b2);

  const aIsSquare = sameNum(aMin, aMax);
  const bIsSquare = sameNum(bMin, bMax);
  if (aIsSquare !== bIsSquare) return aIsSquare ? -1 : 1;

  if (!sameNum(aMin, bMin)) return aMin - bMin;
  if (!sameNum(aMax, bMax)) return aMax - bMax;

  return 0;
}

function parseRoundPipeSpecOrder(specRaw: unknown): number | null {
  const spec = normSpecSep(specRaw);
  if (!spec) return null;

  const normalized = spec
    .replace(/吋/g, "寸")
    .replace(/寸半/g, "1.5寸")
    .replace(/寸2/g, ".2寸")
    .replace(/寸5/g, ".5寸");

  const fenMatch = normalized.match(/^([0-9]+(?:\.[0-9]+)?)分$/);
  if (fenMatch) {
    const fen = Number(fenMatch[1]);
    return Number.isFinite(fen) ? fen / 8 : null;
  }

  const cunMatch = normalized.match(/^([0-9]+(?:\.[0-9]+)?)寸$/);
  if (cunMatch) {
    const cun = Number(cunMatch[1]);
    return Number.isFinite(cun) ? cun : null;
  }

  const mm = toNum(normalized, null);
  if (mm !== null && mm > 0) {
    return mm / 33.7;
  }

  return null;
}

function compareSpecValue(strategy: string, aRaw: unknown, bRaw: unknown) {
  if (strategy === "AB_C") {
    const diff = compareSquareRectSpec(aRaw, bRaw);
    if (diff !== 0) return diff;
  }

  if (strategy === "MAX_MIN") {
    const aOrder = parseRoundPipeSpecOrder(aRaw);
    const bOrder = parseRoundPipeSpecOrder(bRaw);
    if (aOrder !== null && bOrder !== null && !sameNum(aOrder, bOrder)) {
      return aOrder - bOrder;
    }
    if (aOrder !== null && bOrder === null) return -1;
    if (aOrder === null && bOrder !== null) return 1;
  }

  const aParts = splitSpecParts(aRaw);
  const bParts = splitSpecParts(bRaw);
  const maxLen = Math.max(aParts.length, bParts.length);

  for (let i = 0; i < maxLen; i += 1) {
    const a = aParts[i] || "";
    const b = bParts[i] || "";
    const an = toNum(a, null);
    const bn = toNum(b, null);

    if (an !== null && bn !== null && !sameNum(an, bn)) {
      return an - bn;
    }

    if (a !== b) {
      return a.localeCompare(b, "zh-CN", { numeric: true });
    }
  }

  return 0;
}

function compareThicknessValue(aRaw: unknown, bRaw: unknown) {
  const a = toNum(aRaw, null);
  const b = toNum(bRaw, null);

  if (a !== null && b !== null && !sameNum(a, b)) return a - b;
  if (a !== null && b === null) return -1;
  if (a === null && b !== null) return 1;

  return normStr(aRaw).localeCompare(normStr(bRaw), "zh-CN", { numeric: true });
}

function compareMatrixRows(strategy: string, a: MatrixRow, b: MatrixRow) {
  const specDiff = compareSpecValue(strategy, a.spec, b.spec);
  if (specDiff !== 0) return specDiff;

  const thicknessDiff = compareThicknessValue(a.thickness, b.thickness);
  if (thicknessDiff !== 0) return thicknessDiff;

  const materialDiff = normStr(a.material).localeCompare(normStr(b.material), "zh-CN", {
    numeric: true,
  });
  if (materialDiff !== 0) return materialDiff;

  const warehouseDiff = normStr(a.warehouseName).localeCompare(normStr(b.warehouseName), "zh-CN", {
    numeric: true,
  });
  if (warehouseDiff !== 0) return warehouseDiff;

  const pa = typeof a.priceTax === "number" ? a.priceTax : 9e15;
  const pb = typeof b.priceTax === "number" ? b.priceTax : 9e15;
  if (pa !== pb) return pa - pb;

  return normStr(a.key).localeCompare(normStr(b.key), "zh-CN", { numeric: true });
}

function matchSpec(strategy: string, rowSpecRaw: unknown, querySpecRaw: string) {
  const qSpec = normSpecSep(querySpecRaw);
  if (!qSpec) return true;
  const aliases = Array.isArray(rowSpecRaw)
    ? rowSpecRaw.map((item) => normSpecSep(item)).filter(Boolean)
    : [normSpecSep(rowSpecRaw)].filter(Boolean);
  if (!aliases.length) return false;

  return aliases.some(
    (alias) => alias === qSpec || alias.startsWith(`${qSpec}*`) || alias.startsWith(qSpec)
  );
}

function shouldTreatTwoPartRoundPipeQueryAsSpec(rawQuery: string, strategy: string, code: string) {
  if (strategy !== "MAX_MIN" || !isRoundPipeSearchProduct(code)) return false;
  const normalized = normSpecSep(rawQuery);
  if (!normalized.includes("*")) return false;
  const segs = normalized.split("*").filter(Boolean);
  if (segs.length !== 2) return false;
  const [a, b] = segs.map((item) => toNum(item, null));
  if (a === null || b === null) return false;
  return !isLikelyThickness(a) && isLikelyThickness(b);
}

function shouldSplitQueryTailAsThickness(qSpec: string, strategy: string, code: string) {
  if (!qSpec || strategy === "STEEL_HASH_RANGE") return false;

  const segs = qSpec.split("*").filter(Boolean);
  if (segs.length < 2) return false;

  // 方矩管两段规格如 30*60 / 60*30 是完整规格，不应把 30 误判成厚度
  if (strategy === "AB_C" && segs.length === 2) return false;

  // 圆管两段输入如 89*3.75 也优先按规格搜索意图处理，避免截断掉 alias 反查
  if (shouldTreatTwoPartRoundPipeQueryAsSpec(qSpec, strategy, code)) return false;

  const last = toNum(segs[segs.length - 1], null);
  return last !== null && isLikelyThickness(last);
}

function shouldTreatSingleTokenAsSpec(rawQuery: string, strategy: string) {
  const normalized = normSpecSep(rawQuery);
  if (!normalized || normalized.includes("*")) return false;
  if (!/^\d+$/.test(normalized)) return false;
  return (
    strategy === "AB_C" ||
    strategy === "ABC_T" ||
    strategy === "MAX_MIN" ||
    strategy === "MODEL_THICKNESS"
  );
}
function isLikelyThickness(n: number) {
  return Number.isFinite(n) && n > 0 && n <= 30;
}

/**
 * ✅ 去掉“型号末尾的厚度”
 * - 80*40*20*2.75 + thickness=2.75 -> 80*40*20
 */
function stripThicknessFromModel(modelRaw: string, thickRaw: string) {
  const model = (modelRaw || "").trim();
  const thick = (thickRaw || "").trim();
  if (!model || !thick) return model;

  const m = model.replace(/[×xX]/g, "*");
  const parts = m
    .split("*")
    .map((s) => s.trim())
    .filter(Boolean);

  if (parts.length < 2) return model;

  const last = parts[parts.length - 1];
  const a = Number(last);
  const b = Number(thick);

  const same = Number.isFinite(a) && Number.isFinite(b) ? Math.abs(a - b) < 1e-6 : last === thick;
  if (!same) return model;

  return parts.slice(0, -1).join("*");
}

/**
 * 解析 q（支持单输入框：只输宽/只输厚/宽厚材质）
 */
function parseQ(qRaw: string, strategy: string, code = "") {
  const q = normStr(qRaw);
  if (!q) return { spec: "", thickness: "", material: "" };

  const parts = q.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);

  if (strategy === "STEEL_HASH_RANGE") {
    if (parts.length === 1) {
      return { spec: normSpecSep(parts[0]), thickness: "", material: "" };
    }
    const [specToken, ...rest] = parts;
    return {
      spec: normSpecSep(specToken),
      thickness: "",
      material: normStr(rest.join(" ")),
    };
  }

  const splitSpecAndThickness = (token: string) => {
    const t = normSpecSep(token);
    if (!t.includes("*")) return null;

    const segs = t.split("*").filter(Boolean);
    if (segs.length < 2) return null;

    // 方矩管必须是 A*B*T 三段，不能把 30*30 误拆成 “规格30 + 厚度30”
    if (strategy === "AB_C" && segs.length < 3) return null;

    const last = toNum(segs[segs.length - 1], null);
    if (last === null || !isLikelyThickness(last)) return null;

    const spec = segs.slice(0, -1).join("*");
    return { spec, thickness: String(last) };
  };

  if (strategy === "MODEL_THICKNESS") {
    if (parts.length >= 2) {
      return {
        spec: normSpecSep(parts[0]),
        thickness: normStr(parts[1]),
        material: normStr(parts[2]),
      };
    }

    const one = parts[0] || "";
    const segs = normSpecSep(one).split("*").filter(Boolean);
    if (segs.length >= 4) {
      const last = toNum(segs[segs.length - 1], null);
      if (last !== null && isLikelyThickness(last)) {
        return { spec: segs.slice(0, -1).join("*"), thickness: String(last), material: "" };
      }
    }

    return { spec: normSpecSep(one), thickness: "", material: "" };
  }

  if (parts.length === 1) {
    const one = parts[0];

    const split = shouldTreatTwoPartRoundPipeQueryAsSpec(one, strategy, code)
      ? null
      : splitSpecAndThickness(one);
    if (split) return { spec: split.spec, thickness: split.thickness, material: "" };

    if (shouldTreatSingleTokenAsSpec(one, strategy)) {
      return { spec: normSpecSep(one), thickness: "", material: "" };
    }

    const n = toNum(one, null);
    if (n !== null && isLikelyThickness(n)) return { spec: "", thickness: String(n), material: "" };

    return { spec: normSpecSep(one), thickness: "", material: "" };
  }

  if (parts.length === 2) {
    const [a, b] = parts;

    const split = (() => {
      const s = splitSpecAndThickness(a);
      if (s) return { spec: s.spec, thickness: s.thickness, material: normStr(b) };
      return null;
    })();
    if (split) return split;

    const an = toNum(a, null);
    const bn = toNum(b, null);

    if (an !== null && bn !== null && !isLikelyThickness(an) && isLikelyThickness(bn)) {
      return { spec: normSpecSep(a), thickness: String(bn), material: "" };
    }

    if (a.includes("*") && bn !== null && isLikelyThickness(bn)) {
      return { spec: normSpecSep(a), thickness: String(bn), material: "" };
    }

    // 管材等：支持 “4分 1.8” 这种两段输入（第二段为厚度）
    if (normStr(a) && bn !== null && isLikelyThickness(bn)) {
      return { spec: normSpecSep(a), thickness: String(bn), material: "" };
    }

    return { spec: normSpecSep(a), thickness: "", material: normStr(b) };
  }

  const [a, b, c] = parts;

  {
    const s = normSpecSep(a);
    const sp = s.split("*").filter(Boolean);
    if (sp.length >= 2) {
      const last = toNum(sp[sp.length - 1], null);
      if (last !== null && isLikelyThickness(last)) {
        return {
          spec: sp.slice(0, -1).join("*"),
          thickness: String(last),
          material: normStr(b || c),
        };
      }
    }
  }

  return { spec: normSpecSep(a), thickness: normStr(b), material: normStr(c) };
}

function shapeRow(code: string, r: unknown, productId: number | null, productSlug: string | null) {
  const rr = asRecord(r) || {};
  const warehouseName =
    rr.warehouseName || rr.warehouse || rr.source || rr.factory || rr.warehouse_name || null;

  const thickness = normStr(rr.thickness || "");
  const material = normStr(rr.material || rr.mat || "");

  // ✅ 展示型号必须以 unifiedSnapshot 输出的 r.spec 为准
  const specFromUnified = normStr(rr.spec);
  const specNorm = normSpecSep(specFromUnified);

  // ✅ 搜索兼容（重点修复 C/Z）
  const strategy = getParseStrategy(code);
  const fullCompat =
    strategy === "MODEL_THICKNESS" && specNorm && thickness ? `${specNorm}*${thickness}` : "";

  const specRawNorm = normSpecSep([specNorm, fullCompat].filter(Boolean).join(" "));

  // ✅ 展示用：剥掉末尾厚度
  const specFinal = thickness ? stripThicknessFromModel(specNorm, thickness) : specNorm;
  const searchSpecs = buildSearchSpecAliases({
    spec: specFinal || specNorm || null,
    thickness: thickness || null,
    parseStrategy: strategy,
    productType: code,
  });

  const latitude = toNum(rr.latitude || rr.warehouseLat || rr.warehouse_lat);
  const longitude = toNum(rr.longitude || rr.warehouseLng || rr.warehouse_lng);

  return {
    key: normStr(rr.key || rr.k) || null,
    productId: productId ?? null,
    productSlug: productSlug ?? null,
    warehouseName,

    spec: specFinal || null,
    specRaw: specRawNorm || null,
    searchSpecs,

    thickness: thickness || null,
    material: material || null,
    pack: normStr(rr.pack || rr.package || rr.bundle) || null,

    priceTax: toNum(rr.priceTax || rr.taxPrice || rr.tax_price || rr.price_tax),
    priceNet: toNum(rr.priceNet || rr.netPrice || rr.net_price || rr.price_net),
    weightPerMeter: toNum(rr.weightPerMeter || rr.weight_per_meter || rr.wpm),
    weightPerPiece: toNum(rr.weightPerPiece || rr.weight_per_piece || rr.wpp),
    weight: toNum(rr.weight),
    weightDisplayText:
      formatWeightDisplayForProductRow({
        productType: code,
        spec: specFinal || specNorm || null,
        thickness: thickness || null,
        weightPerMeter: toNum(rr.weightPerMeter || rr.weight_per_meter || rr.wpm),
        weightPerPiece: toNum(rr.weightPerPiece || rr.weight_per_piece || rr.wpp),
        pieceLengthM: toNum(rr.pieceLengthM || rr.piece_length_m || rr.lengthM || rr.length_m),
      }) || null,
    updatedAt: rr.updatedAt || rr.updateTime || rr.update_time || rr.time || null,

    latitude,
    longitude,
    warehouseLat: latitude,
    warehouseLng: longitude,

    sourceTable: rr.sourceTable || null,
    sourceType: rr.sourceType || null,
    sourceKey: rr.sourceKey || null,
    sourceName: rr.sourceName || rr.factory || null,
    code,
  };
}

function dedupeMatrixRowsByStableSource(rows: MatrixRow[]) {
  const map = new Map<string, MatrixRow>();

  for (const row of rows) {
    const stableSource =
      normStr(row.sourceKey) || normStr(row.sourceName) || normStr(row.warehouseName) || "UNKNOWN";
    const dedupKey = [
      normStr(row.code),
      normSpecSep(row.spec),
      normStr(row.thickness),
      normStr(row.material).toUpperCase(),
      stableSource,
    ].join("|");

    const prev = map.get(dedupKey);
    if (!prev) {
      map.set(dedupKey, row);
      continue;
    }

    const prevTime = parseBusinessDate(prev.updatedAt)?.getTime() || 0;
    const nextTime = parseBusinessDate(row.updatedAt)?.getTime() || 0;
    if (nextTime >= prevTime) {
      map.set(dedupKey, row);
    }
  }

  return Array.from(map.values());
}

/** ✅ 推荐：有定位则按“含税 + 估算运费(元/吨)”排序；无定位则按含税最低兜底 */
function pickRecommendedRow(rows: MatrixRow[], userPos: { lat: number; lng: number } | null) {
  const valid = (rows || []).filter(
    (r) => typeof r.priceTax === "number" && (r.priceTax as number) > 0
  );
  if (!valid.length) return { recommendedRow: null as unknown, recommendedKey: null as unknown };

  // 无定位：兜底按含税最低
  if (!userPos) {
    const sorted = [...valid].sort((a, b) => (a.priceTax as number) - (b.priceTax as number));
    const best = sorted[0] || null;
    return { recommendedRow: best, recommendedKey: best?.key || null };
  }

  // 有定位：算“到厂估算”（用于后台推荐，不建议前台直出）
  const scored = valid.map((r) => {
    const lat = toNum(r.latitude, null);
    const lng = toNum(r.longitude, null);

    // 没坐标：只能按含税价
    if (lat === null || lng === null) {
      return {
        r,
        distanceKm: null as number | null,
        freightPerTon: null as number | null,
        deliveredEstimate: r.priceTax as number,
        hasGeo: false,
      };
    }

    const distanceKm = calculateDistance(userPos.lat, userPos.lng, lat, lng); // ✅ 含路况系数
    const freightPerTon = estimateFreightPerTon(distanceKm);
    const deliveredEstimate = (r.priceTax as number) + freightPerTon;

    return { r, distanceKm, freightPerTon, deliveredEstimate, hasGeo: true };
  });

  // 排序：优先有坐标；再按 deliveredEstimate
  scored.sort((a, b) => {
    if (a.hasGeo !== b.hasGeo) return a.hasGeo ? -1 : 1;
    return a.deliveredEstimate - b.deliveredEstimate;
  });

  const best = scored[0]?.r || null;
  if (!best) return { recommendedRow: null as unknown, recommendedKey: null as unknown };

  // 给推荐行挂“距离/运费指数/到厂估算”（前端可选用，但建议只展示指数/距离）
  const s0 = scored[0];
  if (s0.hasGeo && Number.isFinite(s0.distanceKm || 0)) {
    const idx = getFreightIndex(s0.distanceKm as number);
    best.distanceKm = s0.distanceKm;
    best.freightIndex = idx; // {level,label,hint}
    best.freightPerTonEstimate = s0.freightPerTon;
    best.deliveredEstimate = s0.deliveredEstimate;
  }

  return { recommendedRow: best, recommendedKey: best?.key || null };
}

export async function GET(req: NextRequest) {
  try {
    let canSeeNet = false;
    try {
      const u = await getUserFromRequest();
      canSeeNet = !!u?.id;
    } catch {
      try {
        const cookieStore = await cookies();
        canSeeNet = !!cookieStore.get("gxt_user")?.value;
      } catch {
        canSeeNet = false;
      }
    }

    const url = new URL(req.url);
    const sp = url.searchParams;

    const code = normStr(sp.get("code") || sp.get("productType"));
    const q = normStr(sp.get("q"));
    const page = Math.max(1, Number(sp.get("page") || 1));
    const pageSize = Math.min(100, Math.max(1, Number(sp.get("pageSize") || 12)));

    // ✅ 客户定位（来自前端 geolocation）
    const ulat = readOptionalNum(sp.get("ulat"));
    const ulng = readOptionalNum(sp.get("ulng"));
    const userPos = ulat !== null && ulng !== null ? ({ lat: ulat, lng: ulng } as const) : null;

    if (!code) {
      return NextResponse.json({ ok: false, error: "缺少参数 code" }, { status: 400 });
    }

    const product = await prisma.product.findFirst({
      where: { productType: code },
      orderBy: { createdAt: "desc" },
      select: { id: true, slug: true },
    });

    const strategy = getParseStrategy(code);
    const pq = q ? parseQ(q, strategy, code) : { spec: "", thickness: "", material: "" };
    let qSpec = normSpecSep(pq.spec);
    let qThk = normStr(pq.thickness);
    const qMat = normStr(pq.material);

    if (strategy === "MODEL_THICKNESS" && qSpec) {
      qSpec = qSpec.replace(/^[A-Za-z]+/, "");
    }

    // 兜底：145*2.5 这种拆分
    if (qSpec && !qThk && shouldSplitQueryTailAsThickness(qSpec, strategy, code)) {
      const segs = qSpec.split("*").filter(Boolean);
      const last = toNum(segs[segs.length - 1], null);
      if (last !== null) {
        qThk = String(last);
        qSpec = segs.slice(0, -1).join("*");
      }
    }

    const flatWhere: Record<string, unknown> = { productType: code };
    if (qThk) {
      flatWhere.OR = [{ thickness: qThk }, { thickness: String(Number(qThk)) }];
    }
    if (qMat) {
      const andFilters: LooseRecord[] = [{ material: qMat }];
      flatWhere.AND = andFilters;
    }

    const totalFlat = await prisma.productpriceflat.count({ where: flatWhere });
    let filtered: MatrixRow[] = [];

    if (totalFlat > 0) {
      const flatRows = await prisma.productpriceflat.findMany({
        where: flatWhere,
        orderBy: { priceTax: "asc" },
        take: Math.min(5000, Math.max(pageSize * 20, 200)),
        select: {
          key: true,
          warehouseName: true,
          spec: true,
          thickness: true,
          material: true,
          pack: true,
          priceTax: true,
          priceNet: true,
          weightPerMeter: true,
          weightPerPiece: true,
          pieceLengthM: true,
          updatedAt: true,
          latitude: true,
          longitude: true,
          sourceTable: true,
          sourceType: true,
          sourceKey: true,
          sourceName: true,
        },
      });

      filtered = flatRows.map((r) =>
        shapeRow(
          code,
          canSeeNet ? r : { ...r, priceNet: null },
          product?.id ?? null,
          product?.slug ?? null
        )
      );
      if (q) {
        if (qSpec) {
          filtered = filtered.filter((x) => {
            const aliases = Array.isArray(x.searchSpecs) ? x.searchSpecs : [];
            const specCompat = [x.spec, x.specRaw, ...aliases].filter(Boolean);
            return matchSpec(strategy, specCompat, qSpec);
          });
        }

        if (qThk) {
          const t = toNum(qThk, null);
          if (t !== null) {
            filtered = filtered.filter((x) => {
              const xt = toNum(x.thickness, null);
              return xt !== null && sameNum(xt, t);
            });
          }
        }

        if (qMat) {
          filtered = filtered.filter((x) => {
            const xm = normStr(x.material);
            return xm === qMat;
          });
        }
      }

      filtered = dedupeMatrixRowsByStableSource(filtered);
    } else {
      const raw = await readUnifiedSnapshotRows(code, {
        takeRaw: 80,
        takeFinal: 10000,
        dropInvalidPrice: true,
        includeWarehouseVariants: true,
      });

      const all = (raw || []).map((r) =>
        shapeRow(code, r, product?.id ?? null, product?.slug ?? null)
      );

      filtered = all.map((row) => (canSeeNet ? row : { ...row, priceNet: null }));
      if (q) {
        if (qSpec) {
          filtered = filtered.filter((x) => {
            const aliases = Array.isArray(x.searchSpecs) ? x.searchSpecs : [];
            const specCompat = [x.spec, x.specRaw, ...aliases].filter(Boolean);
            return matchSpec(strategy, specCompat, qSpec);
          });
        }

        if (qThk) {
          const t = toNum(qThk, null);
          if (t !== null) {
            filtered = filtered.filter((x) => {
              const xt = toNum(x.thickness, null);
              return xt !== null && sameNum(xt, t);
            });
          }
        }

        if (qMat) {
          filtered = filtered.filter((x) => {
            const xm = normStr(x.material);
            return xm === qMat;
          });
        }
      }

      filtered = dedupeMatrixRowsByStableSource(filtered);
    }

    const total = filtered.length;

    // ✅ 推荐（基于过滤后的候选集）；价格查询页不消费该字段，默认不做额外排序计算
    const wantsRecommend = sp.get("recommend") === "1" || userPos !== null;
    const { recommendedRow, recommendedKey } = wantsRecommend
      ? pickRecommendedRow(filtered, userPos)
      : { recommendedRow: null, recommendedKey: null };

    // ✅ 默认与搜索场景统一按规格从小到大；厚度、材质、仓库、价格作为次级排序
    filtered.sort((a, b) => {
      return compareMatrixRows(strategy, a, b);
    });

    const start = (page - 1) * pageSize;
    const rows = filtered.slice(start, start + pageSize);

    return NextResponse.json({
      ok: true,
      code,
      page,
      pageSize,
      total,
      rows,
      list: rows, // 兼容旧前端

      recommendedKey: recommendedKey || null,
      recommendedRow: recommendedRow || null,

      userPos: userPos || null,
      canSeeNet,
      error: null,
      message: "ok",
      label: PRODUCT_CATALOG.find((p) => p.code === code)?.label || code,
    });
  } catch (e: unknown) {
    console.error("[public/matrix] error:", e);
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "系统繁忙" },
      { status: 500 }
    );
  }
}
