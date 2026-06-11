// src/app/api/public/quotes/route.ts
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { parseBusinessDate } from "@/lib/date";
import { PRODUCT_CATALOG } from "@/lib/productCatalog";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { readUnifiedSnapshotRows, getBestQuoteMapByKeys } from "@/lib/pricing/snapshotReader";
import { buildRowKey, parseSpecWT, splitUnifiedKey } from "@/lib/pricing/unifiedSnapshot";
import { calculateDistance, estimateFreightPerTon } from "@/lib/logistics";
import { prisma } from "@/lib/prisma";
import { formatWeightDisplayFromRow } from "@/lib/steelWeight";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0",
};

type LooseRecord = Record<string, unknown>;

type FlatRow = LooseRecord & {
  key?: string | null;
  priceTax?: number | string | null;
  priceNet?: number | string | null;
  updatedAt?: string | Date | null;
  warehouseName?: string | null;
};

type QuoteRow = LooseRecord & {
  key?: string | null;
  priceTax?: number | null;
  priceNet?: number | null;
  latitude?: number | null;
  longitude?: number | null;
  warehouseName?: string | null;
  factory?: string | null;
  spec?: string | null;
  thickness?: number | string | null;
  material?: string | null;
  pack?: string | null;
  weight?: number | null;
  weightPerMeter?: number | null;
  weightPerPiece?: number | null;
  pieceLengthM?: number | null;
  weightDisplayText?: string | null;
  inventory?: string | null;
  remark?: string | null;
  updatedAt?: string | Date | null;
};

const asRecord = (value: unknown): LooseRecord | null =>
  value && typeof value === "object" ? (value as LooseRecord) : null;

function normStr(v: unknown) {
  if (v === null || v === undefined) return "";
  return String(v).trim();
}
function normLower(v: unknown) {
  return normStr(v).toLowerCase();
}
function toNumOrNull(v: string | null) {
  if (v == null) return null;
  const s = String(v).trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function toPositiveNumOrNull(v: unknown) {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}
function isSameNum(a: unknown, b: unknown) {
  const nA = Number(a);
  const nB = Number(b);
  if (!Number.isFinite(nA) || !Number.isFinite(nB)) return false;
  return Math.abs(nA - nB) < 0.001;
}

function readWTFromRow(row: QuoteRow): { w: number | null; t: number | null } {
  const specText = normStr(row.spec);
  const rowThickness = Number(row.thickness);
  const hasRowThickness = Number.isFinite(rowThickness) && rowThickness > 0;

  if (specText && hasRowThickness) {
    const widthNum = Number(specText);
    if (Number.isFinite(widthNum) && widthNum > 0) {
      return { w: widthNum, t: rowThickness };
    }
    return parseSpecWT(`${specText}*${rowThickness}`);
  }

  return parseSpecWT(specText);
}

function clampInt(n: number, min: number, max: number) {
  const x = Math.floor(n);
  if (!Number.isFinite(x)) return min;
  return Math.max(min, Math.min(max, x));
}

function canUseGeo(lat: unknown, lng: unknown) {
  return Number.isFinite(Number(lat)) && Number.isFinite(Number(lng));
}
function distanceKm(userLat: number, userLng: number, lat: unknown, lng: unknown): number | null {
  if (!canUseGeo(lat, lng)) return null;
  const km = calculateDistance(userLat, userLng, Number(lat), Number(lng));
  return Number.isFinite(km) ? km : null;
}

function scoreDelivered(row: QuoteRow, uLat: number | null, uLng: number | null) {
  const base = Number(row.priceTax);
  const baseScore = Number.isFinite(base) && base > 0 ? base : 9e15;

  if (uLat == null || uLng == null) {
    return { score: baseScore, distanceKm: null, freightPerTon: null };
  }

  const km = distanceKm(uLat, uLng, row.latitude, row.longitude);
  const freight = km != null ? estimateFreightPerTon(km) : null;

  const deliveredTax = freight != null && Number.isFinite(base) && base > 0 ? base + freight : null;
  const score = deliveredTax != null ? deliveredTax : baseScore;

  return { score, distanceKm: km, freightPerTon: freight };
}

// ✅ Pipe/Steel 的 model 统一化（避免 “5#*21-22 / 5#21-22 / 空格”等导致匹配不到）
function normPipeModel(model: string) {
  return normLower(model.replace(/[×xX]/g, "*").replace(/\s+/g, ""));
}
function normSteelModel(model: string) {
  const s = normStr(model).replace(/\s+/g, "");
  return normLower(s.replace(/#\*/g, "#"));
}

function maskNetIfNeeded(row: QuoteRow, canSeeNet: boolean) {
  if (canSeeNet) return row;
  return { ...row, priceNet: null, deliveredNet: null };
}

function compareFlatRow(a: FlatRow, b: FlatRow): number {
  const aTax = Number(a.priceTax);
  const bTax = Number(b.priceTax);
  const aNet = Number(a.priceNet);
  const bNet = Number(b.priceNet);

  const aPrice = Number.isFinite(aTax)
    ? aTax
    : Number.isFinite(aNet)
      ? aNet
      : Number.POSITIVE_INFINITY;
  const bPrice = Number.isFinite(bTax)
    ? bTax
    : Number.isFinite(bNet)
      ? bNet
      : Number.POSITIVE_INFINITY;
  if (aPrice !== bPrice) return aPrice < bPrice ? -1 : 1;

  const aTime = parseBusinessDate(a.updatedAt)?.getTime() || 0;
  const bTime = parseBusinessDate(b.updatedAt)?.getTime() || 0;
  if (aTime !== bTime) return aTime > bTime ? -1 : 1;

  const aWh = String(a.warehouseName || "").trim();
  const bWh = String(b.warehouseName || "").trim();
  return aWh.localeCompare(bWh, "zh-Hans-CN", { sensitivity: "base" });
}

function buildQuoteFromFlat(
  row: FlatRow,
  opt: { canSeeNet: boolean; userLat?: number | null; userLng?: number | null }
) {
  const canSeeNet = !!opt.canSeeNet;
  const userLat = opt.userLat ?? null;
  const userLng = opt.userLng ?? null;

  const priceTax = Number(row.priceTax);
  const priceNet = canSeeNet ? Number(row.priceNet) : null;

  const hasGeo =
    Number.isFinite(Number(userLat)) &&
    Number.isFinite(Number(userLng)) &&
    Number.isFinite(Number(row.latitude)) &&
    Number.isFinite(Number(row.longitude));

  const distanceKm = hasGeo
    ? calculateDistance(
        Number(userLat),
        Number(userLng),
        Number(row.latitude),
        Number(row.longitude)
      )
    : null;

  const freightPerTon =
    distanceKm != null && Number.isFinite(distanceKm) && distanceKm > 0
      ? estimateFreightPerTon(distanceKm)
      : null;

  const deliveredTaxIncluded =
    freightPerTon != null && Number.isFinite(priceTax) ? priceTax + freightPerTon : null;
  const deliveredNet =
    freightPerTon != null && priceNet != null && Number.isFinite(priceNet)
      ? priceNet + freightPerTon
      : null;

  const thicknessNum = Number(row.thickness);

  const out = {
    key: String(row.key || "").trim(),

    warehouseName: row.warehouseName != null ? String(row.warehouseName) : null,
    factory: null,

    sourceType: row.sourceType ?? null,
    sourceKey: row.sourceKey ?? null,
    sourceName: row.sourceName ?? null,

    spec: row.spec != null ? String(row.spec) : null,
    thickness: Number.isFinite(thicknessNum) ? thicknessNum : null,
    width: null,
    material: row.material != null ? String(row.material) : null,
    pack: row.pack != null ? String(row.pack) : null,

    priceTax: Number.isFinite(priceTax) ? priceTax : null,
    priceNet: priceNet != null && Number.isFinite(priceNet) ? priceNet : null,

    weight: null,
    weightPerMeter: null,
    weightPerPiece: null,
    pieceLengthM: null,
    weightDisplayText: null,

    inventory: null,
    remark: null,

    updatedAt: row.updatedAt ? String(row.updatedAt) : null,

    latitude: toNumOrNull(row.latitude == null ? null : String(row.latitude)) ?? null,
    longitude: toNumOrNull(row.longitude == null ? null : String(row.longitude)) ?? null,

    distanceKm: distanceKm != null && Number.isFinite(distanceKm) ? distanceKm : null,
    freightPerTon,
    deliveredTaxIncluded,
    deliveredNet,

    sourceTable: row.sourceTable || null,
  };

  return maskNetIfNeeded(out, canSeeNet);
}

function normalizeQuoteWeights<T extends QuoteRow>(row: T): T {
  const normalized = {
    ...row,
    weight: toPositiveNumOrNull(row.weight),
    weightPerMeter: toPositiveNumOrNull(row.weightPerMeter),
    weightPerPiece: toPositiveNumOrNull(row.weightPerPiece),
    pieceLengthM: toPositiveNumOrNull(row.pieceLengthM),
  };
  return {
    ...normalized,
    weightDisplayText:
      formatWeightDisplayFromRow({
        weightPerMeter: normalized.weightPerMeter,
        weightPerPiece: normalized.weightPerPiece,
        pieceLengthM: normalized.pieceLengthM,
      }) ?? null,
  };
}

/**
 * ✅ 统一鉴权：以登录系统为准（getUserFromRequest）
 * - 优先用 getUserFromRequest
 * - 兼容兜底：老 cookie gxt_user 仍可用
 */
async function getCanSeeNet(): Promise<boolean> {
  try {
    const u = await getUserFromRequest();
    if (u?.id) return true;
  } catch {
    // ignore
  }
  try {
    const cookieStore = await cookies();
    return !!cookieStore.get("gxt_user")?.value;
  } catch {
    return false;
  }
}

/** 生成“无公开报价/一单一议”的占位行（绝不返回错型号价格） */
function buildNoQuotePlaceholder(params: {
  category: string;
  code: string;
  width: number | null;
  thickness: number | null;
  model: string;
  material: string;
}) {
  const { category, code, width, thickness, model, material } = params;

  let specText: string | null = null;
  let thicknessOut: number | null = null;

  if (category === "带钢" || category === "板卷" || code.endsWith("_steel")) {
    if (width != null && thickness != null) {
      specText = `${width}*${thickness}`;
      thicknessOut = thickness;
    }
  } else if (category === "管材") {
    specText = model ? String(model) : null;
    thicknessOut = thickness != null ? thickness : null;
  } else if (category === "型钢") {
    specText = model ? String(model) : null;
    thicknessOut = null;
  } else {
    specText = model || (width != null && thickness != null ? `${width}*${thickness}` : null);
    thicknessOut = thickness != null ? thickness : null;
  }

  const remark = "该规格暂无公开报价（未找到精确匹配快照）。请联系确认：一单一议。";

  return {
    warehouseName: "一单一议",
    factory: null,

    spec: specText,
    thickness: thicknessOut,
    material: material ? String(material) : null,

    priceTax: null,
    priceNet: null,

    weight: null,
    weightPerMeter: null,
    weightPerPiece: null,
    pieceLengthM: null,

    inventory: null,
    remark,

    updatedAt: null,
    latitude: null,
    longitude: null,

    distanceKm: null,
    freightPerTon: null,
    deliveredTaxIncluded: null,
    deliveredNet: null,

    key: null,
  };
}

/**
 * ✅ 收藏页专用：POST { keys: string[] }
 * 返回：{ ok: true, map: Record<string, BestQuoteLite> }
 */
export async function POST(req: Request) {
  try {
    const canSeeNet = await getCanSeeNet();

    const body = await req.json().catch(() => ({}));
    const bodyRecord = asRecord(body) || {};
    const keysRaw = Array.isArray(bodyRecord.keys) ? bodyRecord.keys : [];
    const keys = keysRaw.map((x) => String(x || "").trim()).filter(Boolean);

    if (!keys.length) {
      return NextResponse.json({ ok: true, map: {} }, { headers: NO_STORE_HEADERS });
    }

    const userLat =
      toNumOrNull(
        (bodyRecord.userLat as string | null | undefined) ??
          (bodyRecord.lat as string | null | undefined) ??
          (bodyRecord.latitude as string | null | undefined)
      ) ?? null;
    const userLng =
      toNumOrNull(
        (bodyRecord.userLng as string | null | undefined) ??
          (bodyRecord.lng as string | null | undefined) ??
          (bodyRecord.longitude as string | null | undefined)
      ) ?? null;

    const flatRows = await prisma.productpriceflat.findMany({
      where: { key: { in: keys } },
      select: {
        key: true,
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
        warehouseName: true,
        latitude: true,
        longitude: true,
        sourceType: true,
        sourceKey: true,
        sourceName: true,
        sourceTable: true,
      },
    });

    const flatBest = new Map<string, FlatRow>();
    for (const r of flatRows) {
      const k = String(r?.key || "").trim();
      if (!k) continue;
      const prev = flatBest.get(k);
      if (!prev) {
        flatBest.set(k, r);
        continue;
      }
      if (compareFlatRow(r, prev) < 0) flatBest.set(k, r);
    }

    const missingKeys = keys.filter((k) => !flatBest.has(k));
    const baseFilters: Array<{
      productType: string;
      spec: string;
      thickness: string | null;
      material: string | null;
    }> = [];
    const baseKeySet = new Set<string>();
    const keyHasWarehouse = new Map<string, boolean>();
    for (const k of missingKeys) {
      let meta: unknown = null;
      try {
        meta = splitUnifiedKey(k);
      } catch {
        meta = null;
      }
      const metaRecord = asRecord(meta);
      const hasWarehouse = !!metaRecord?.warehouseName;
      keyHasWarehouse.set(k, hasWarehouse);
      if (hasWarehouse) continue;
      if (!metaRecord?.productType || !metaRecord?.spec) continue;
      const baseKey = buildRowKey({
        productType: String(metaRecord.productType),
        spec: String(metaRecord.spec),
        thickness: metaRecord.thickness == null ? null : String(metaRecord.thickness),
        material: metaRecord.material == null ? null : String(metaRecord.material),
      });
      if (baseKeySet.has(baseKey)) continue;
      baseKeySet.add(baseKey);
      baseFilters.push({
        productType: String(metaRecord.productType),
        spec: String(metaRecord.spec),
        thickness: metaRecord.thickness == null ? null : String(metaRecord.thickness),
        material: metaRecord.material == null ? null : String(metaRecord.material),
      });
    }

    const baseRows =
      baseFilters.length > 0
        ? await prisma.productpriceflat.findMany({
            where: { OR: baseFilters },
            select: {
              key: true,
              productType: true,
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
              warehouseName: true,
              latitude: true,
              longitude: true,
              sourceType: true,
              sourceKey: true,
              sourceName: true,
              sourceTable: true,
            },
          })
        : [];

    const baseBest = new Map<string, FlatRow>();
    for (const r of baseRows) {
      const baseKey = buildRowKey({
        productType: String(r?.productType || "").trim(),
        spec: String(r?.spec || "").trim(),
        thickness: r?.thickness == null ? null : String(r?.thickness),
        material: r?.material == null ? null : String(r?.material),
      });
      if (!baseKey) continue;
      const prev = baseBest.get(baseKey);
      if (!prev) {
        baseBest.set(baseKey, r);
        continue;
      }
      if (compareFlatRow(r, prev) < 0) baseBest.set(baseKey, r);
    }

    const snapMap =
      keys.length > 0
        ? await getBestQuoteMapByKeys(keys, { canSeeNet, userLat, userLng })
        : ({} as Record<string, QuoteRow>);

    const map: Record<string, QuoteRow> = {};
    for (const k of keys) {
      const row = flatBest.get(k);
      if (row) {
        const flatQuote = buildQuoteFromFlat(row, { canSeeNet, userLat, userLng });
        map[k] = {
          ...flatQuote,
          pack: (snapMap[k] as QuoteRow | undefined)?.pack ?? flatQuote.pack ?? null,
          weight:
            toPositiveNumOrNull((snapMap[k] as QuoteRow | undefined)?.weight) ??
            toPositiveNumOrNull(flatQuote.weight) ??
            null,
          weightPerMeter:
            toPositiveNumOrNull((snapMap[k] as QuoteRow | undefined)?.weightPerMeter) ??
            toPositiveNumOrNull(flatQuote.weightPerMeter) ??
            null,
          weightPerPiece:
            toPositiveNumOrNull((snapMap[k] as QuoteRow | undefined)?.weightPerPiece) ??
            toPositiveNumOrNull(flatQuote.weightPerPiece) ??
            null,
          pieceLengthM:
            toPositiveNumOrNull((snapMap[k] as QuoteRow | undefined)?.pieceLengthM) ??
            toPositiveNumOrNull(flatQuote.pieceLengthM) ??
            null,
        };
      } else if (keyHasWarehouse.get(k) === false) {
        let meta: unknown = null;
        try {
          meta = splitUnifiedKey(k);
        } catch {
          meta = null;
        }
        const metaRecord = asRecord(meta);
        const baseKey = metaRecord
          ? buildRowKey({
              productType: String(metaRecord.productType || ""),
              spec: String(metaRecord.spec || ""),
              thickness: metaRecord.thickness == null ? null : String(metaRecord.thickness),
              material: metaRecord.material == null ? null : String(metaRecord.material),
            })
          : "";
        const baseHit = baseKey ? baseBest.get(baseKey) : null;
        if (baseHit) {
          const baseQuote = buildQuoteFromFlat(baseHit, { canSeeNet, userLat, userLng });
          map[k] = {
            ...baseQuote,
            pack: (snapMap[k] as QuoteRow | undefined)?.pack ?? baseQuote.pack ?? null,
            weight:
              toPositiveNumOrNull((snapMap[k] as QuoteRow | undefined)?.weight) ??
              toPositiveNumOrNull(baseQuote.weight) ??
              null,
            weightPerMeter:
              toPositiveNumOrNull((snapMap[k] as QuoteRow | undefined)?.weightPerMeter) ??
              toPositiveNumOrNull(baseQuote.weightPerMeter) ??
              null,
            weightPerPiece:
              toPositiveNumOrNull((snapMap[k] as QuoteRow | undefined)?.weightPerPiece) ??
              toPositiveNumOrNull(baseQuote.weightPerPiece) ??
              null,
            pieceLengthM:
              toPositiveNumOrNull((snapMap[k] as QuoteRow | undefined)?.pieceLengthM) ??
              toPositiveNumOrNull(baseQuote.pieceLengthM) ??
              null,
          };
        } else if (snapMap[k]) {
          map[k] = normalizeQuoteWeights(snapMap[k] as QuoteRow);
        }
      } else if (snapMap[k]) {
        map[k] = normalizeQuoteWeights(snapMap[k] as QuoteRow);
      }
    }

    return NextResponse.json({ ok: true, map }, { headers: NO_STORE_HEADERS });
  } catch (e: unknown) {
    return NextResponse.json(
      { ok: false, message: e instanceof Error ? e.message : "Server error" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function GET(req: Request) {
  try {
    const canSeeNet = await getCanSeeNet();

    const { searchParams } = new URL(req.url);
    const code = normStr(searchParams.get("code"));
    if (!code) {
      return NextResponse.json(
        { ok: false, message: "缺少参数 code" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    // ✅ 前端可传：take=200&all=1
    const takeParam = toNumOrNull(searchParams.get("take"));
    const allParam = normStr(searchParams.get("all"));
    const wantAll = allParam === "1" || allParam.toLowerCase() === "true";

    // 默认：60；想全量：最多 500（防止接口被滥用）
    const take = clampInt(takeParam || (wantAll ? 200 : 60), 1, 500);

    const item = PRODUCT_CATALOG.find((p) => p.code === code);
    const category = item?.category || "";

    const width = toNumOrNull(searchParams.get("width"));
    const thickness = toNumOrNull(searchParams.get("thickness"));
    const material = normLower(searchParams.get("material"));
    const model = normStr(searchParams.get("model"));

    const userLat = toNumOrNull(searchParams.get("userLat"));
    const userLng = toNumOrNull(searchParams.get("userLng"));

    /**
     * ✅ 关键修复：
     * - 你原来 takeRaw=60 直接导致很多仓库根本读不到（呈宇就会被截掉）
     * - 这里把 takeRaw 拉高：至少 600；并随 take 增长
     * - takeFinal 仍保持足够大，避免后续还被截断
     */
    const takeRaw = Math.max(600, take * 20); // 例如 take=200 -> 4000
    const takeFinal = 8000;

    const rows = await readUnifiedSnapshotRows(code, {
      takeRaw,
      takeFinal,
      dropInvalidPrice: true,
      canSeeNet,
    });

    if (!rows.length) {
      const placeholder = buildNoQuotePlaceholder({
        category,
        code,
        width,
        thickness,
        model,
        material,
      });
      return NextResponse.json(
        {
          ok: true,
          quotes: [maskNetIfNeeded(placeholder, canSeeNet)],
          reason: "NO_SNAPSHOT",
          meta: { take, takeRaw, rows: 0 },
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    let hits: QuoteRow[] = [];

    // A) 带钢/板卷（base）
    if (category === "带钢" || category === "板卷" || code.endsWith("_steel")) {
      if (width == null || thickness == null) {
        return NextResponse.json(
          {
            ok: true,
            quotes: [],
            reason: "MISSING_PARAMS",
            meta: { take, takeRaw, rows: rows.length },
          },
          { headers: NO_STORE_HEADERS }
        );
      }

      hits = rows.filter((r) => {
        const { w, t } = readWTFromRow(r);
        if (!isSameNum(w, width) || !isSameNum(t, thickness)) return false;
        if (material && normLower(r.material) !== material) return false;
        return true;
      });
    }

    // B) 管材（pipe）
    if (category === "管材") {
      if (!model) {
        return NextResponse.json(
          {
            ok: true,
            quotes: [],
            reason: "MISSING_PARAMS",
            meta: { take, takeRaw, rows: rows.length },
          },
          { headers: NO_STORE_HEADERS }
        );
      }

      const mNorm = normPipeModel(model);

      hits = rows.filter((r) => {
        const rNorm = normPipeModel(String(r.spec || ""));
        if (rNorm !== mNorm) return false;

        if (thickness != null && r.thickness != null && !isSameNum(r.thickness, thickness))
          return false;
        if (material && r.material && normLower(r.material) !== material) return false;
        return true;
      });
    }

    // C) 型钢（steel）
    if (category === "型钢") {
      if (!model) {
        return NextResponse.json(
          {
            ok: true,
            quotes: [],
            reason: "MISSING_PARAMS",
            meta: { take, takeRaw, rows: rows.length },
          },
          { headers: NO_STORE_HEADERS }
        );
      }

      const mNorm = normSteelModel(model);

      hits = rows.filter((r) => {
        const rNorm = normSteelModel(String(r.spec || ""));
        return rNorm === mNorm;
      });
    }

    if (!hits.length) {
      const placeholder = buildNoQuotePlaceholder({
        category,
        code,
        width,
        thickness,
        model,
        material,
      });
      return NextResponse.json(
        {
          ok: true,
          quotes: [maskNetIfNeeded(placeholder, canSeeNet)],
          reason: "NO_EXACT_MATCH",
          meta: { take, takeRaw, rows: rows.length, hits: 0 },
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    const scored = hits.map((r) => {
      const s = scoreDelivered(r, userLat, userLng);

      const deliveredTaxIncluded =
        s.freightPerTon != null && Number.isFinite(Number(r.priceTax))
          ? Number(r.priceTax) + s.freightPerTon
          : null;

      const deliveredNet =
        s.freightPerTon != null && r.priceNet != null && Number.isFinite(Number(r.priceNet))
          ? Number(r.priceNet) + s.freightPerTon
          : null;

      return {
        ...r,
        distanceKm: s.distanceKm,
        freightPerTon: s.freightPerTon,
        deliveredTaxIncluded,
        deliveredNet,
        __score: s.score,
      };
    });

    scored.sort(
      (a, b) =>
        Number((a as QuoteRow & { __score?: number }).__score || 9e15) -
        Number((b as QuoteRow & { __score?: number }).__score || 9e15)
    );

    // ✅ 以前写死 60：现在按 take 返回
    const quotes = scored.slice(0, take).map((r) => {
      const out = {
        warehouseName: r.warehouseName || r.factory || "报价",
        factory: r.factory || null,

        spec: r.spec || null,
        thickness: r.thickness || null,
        material: r.material || null,
        pack: r.pack || null,

        priceTax: r.priceTax,
        priceNet: r.priceNet || null,

        weight: toPositiveNumOrNull(r.weight),
        weightPerMeter: toPositiveNumOrNull(r.weightPerMeter),
        weightPerPiece: toPositiveNumOrNull(r.weightPerPiece),
        pieceLengthM: toPositiveNumOrNull(r.pieceLengthM),
        weightDisplayText:
          formatWeightDisplayFromRow({
            weightPerMeter: toPositiveNumOrNull(r.weightPerMeter),
            weightPerPiece: toPositiveNumOrNull(r.weightPerPiece),
            pieceLengthM: toPositiveNumOrNull(r.pieceLengthM),
          }) ?? null,

        inventory: r.inventory || null,
        remark: r.remark || null,

        updatedAt: r.updatedAt || null,
        latitude: r.latitude || null,
        longitude: r.longitude || null,

        distanceKm: (r as LooseRecord).distanceKm || null,
        freightPerTon: (r as LooseRecord).freightPerTon || null,
        deliveredTaxIncluded: (r as LooseRecord).deliveredTaxIncluded || null,
        deliveredNet: (r as LooseRecord).deliveredNet || null,

        key: r.key || null,
      };

      return maskNetIfNeeded(out, canSeeNet);
    });

    return NextResponse.json(
      {
        ok: true,
        quotes,
        reason: "OK",
        meta: { take, takeRaw, rows: rows.length, hits: hits.length },
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (e: unknown) {
    return NextResponse.json(
      { ok: false, message: e instanceof Error ? e.message : "Server error" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
