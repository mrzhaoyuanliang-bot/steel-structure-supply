// src/app/api/public/quotes/route.ts
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { PRODUCT_CATALOG } from "@/lib/productCatalog";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { readUnifiedSnapshotRows, getBestQuoteMapByKeys } from "@/lib/pricing/snapshotReader";
import { buildRowKey, parseSpecWT, splitUnifiedKey } from "@/lib/pricing/unifiedSnapshot";
import { calculateDistance, estimateFreightPerTon } from "@/lib/logistics";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0",
};

function normStr(v: any) {
  if (v === null || v === undefined) return "";
  return String(v).trim();
}
function normLower(v: any) {
  return normStr(v).toLowerCase();
}
function toNumOrNull(v: string | null) {
  if (v == null) return null;
  const s = String(v).trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
function isSameNum(a: unknown, b: any) {
  const nA = Number(a);
  const nB = Number(b);
  if (!Number.isFinite(nA) || !Number.isFinite(nB)) return false;
  return Math.abs(nA - nB) < 0.001;
}

function clampInt(n: number, min: number, max: number) {
  const x = Math.floor(n);
  if (!Number.isFinite(x)) return min;
  return Math.max(min, Math.min(max, x));
}

function canUseGeo(lat: unknown, lng: any) {
  return Number.isFinite(Number(lat)) && Number.isFinite(Number(lng));
}
function distanceKm(userLat: number, userLng: number, lat: unknown, lng: any): number | null {
  if (!canUseGeo(lat, lng)) return null;
  const km = calculateDistance(userLat, userLng, Number(lat), Number(lng));
  return Number.isFinite(km) ? km : null;
}

function scoreDelivered(row: unknown, uLat: number | null, uLng: number | null) {
  const base = Number((row as any).priceTax);
  const baseScore = Number.isFinite(base) && base > 0 ? base : 9e15;

  if (uLat == null || uLng == null) {
    return { score: baseScore, distanceKm: null, freightPerTon: null };
  }

  const km = distanceKm(uLat, uLng, (row as any).latitude, (row as any).longitude);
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

function maskNetIfNeeded(row: any, canSeeNet: boolean) {
  if (canSeeNet) return row;
  return { ...row, priceNet: null, deliveredNet: null };
}

function compareFlatRow(a: any, b: any): number {
  const aTax = Number((a as any).priceTax);
  const bTax = Number((b as any).priceTax);
  const aNet = Number((a as any).priceNet);
  const bNet = Number((b as any).priceNet);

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

  const aTime = (a as any).updatedAt ? new Date((a as any).updatedAt).getTime() : 0;
  const bTime = (b as any).updatedAt ? new Date((b as any).updatedAt).getTime() : 0;
  if (aTime !== bTime) return aTime > bTime ? -1 : 1;

  const aWh = String((a as any).warehouseName || "").trim();
  const bWh = String((b as any).warehouseName || "").trim();
  return aWh.localeCompare(bWh, "zh-Hans-CN", { sensitivity: "base" });
}

function buildQuoteFromFlat(
  row: any,
  opt: { canSeeNet: boolean; userLat?: number | null; userLng?: number | null }
) {
  const canSeeNet = !!opt.canSeeNet;
  const userLat = opt.userLat ?? null;
  const userLng = opt.userLng ?? null;

  const priceTax = Number((row as any).priceTax);
  const priceNet = canSeeNet ? Number((row as any).priceNet) : null;

  const hasGeo =
    Number.isFinite(Number(userLat)) &&
    Number.isFinite(Number(userLng)) &&
    Number.isFinite(Number((row as any).latitude)) &&
    Number.isFinite(Number((row as any).longitude));

  const distanceKm = hasGeo
    ? calculateDistance(
        Number(userLat),
        Number(userLng),
        Number((row as any).latitude),
        Number((row as any).longitude)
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

  const thicknessNum = Number((row as any).thickness);

  const out = {
    key: String((row as any).key || "").trim(),

    warehouseName: (row as any).warehouseName || null,
    factory: null,

    sourceType: (row as any).sourceType || null,
    sourceKey: (row as any).sourceKey || null,
    sourceName: (row as any).sourceName || null,

    spec: (row as any).spec || null,
    thickness: Number.isFinite(thicknessNum) ? thicknessNum : null,
    width: null,
    material: (row as any).material || null,

    priceTax: Number.isFinite(priceTax) ? priceTax : null,
    priceNet: priceNet != null && Number.isFinite(priceNet) ? priceNet : null,

    weight: null,
    weightPerMeter: null,
    weightPerPiece: null,
    pieceLengthM: null,

    inventory: null,
    remark: null,

    updatedAt: (row as any).updatedAt ? String((row as any).updatedAt) : null,

    latitude: (row as any).latitude ?? null,
    longitude: (row as any).longitude ?? null,

    distanceKm: distanceKm != null && Number.isFinite(distanceKm) ? distanceKm : null,
    freightPerTon,
    deliveredTaxIncluded,
    deliveredNet,

    sourceTable: (row as any).sourceTable || null,
  };

  return maskNetIfNeeded(out, canSeeNet);
}

/**
 * ✅ 统一鉴权：以登录系统为准（getUserFromRequest）
 * - 优先用 getUserFromRequest
 * - 兼容兜底：老 cookie gxt_user 仍可用
 */
async function getCanSeeNet(): Promise<boolean> {
  try {
    const u = await getUserFromRequest();
    if ((u as any).id) return true;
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
    const keysRaw = Array.isArray((body as any).keys) ? body.keys : [];
    const keys = keysRaw.map((x: any) => String(x || "").trim()).filter(Boolean);

    if (!keys.length) {
      return NextResponse.json({ ok: true, map: {} }, { headers: NO_STORE_HEADERS });
    }

    const userLat =
      toNumOrNull(
        (body as any).userLat ?? (body as any).lat ?? (body as any).latitude
      ) ?? null;
    const userLng =
      toNumOrNull(
        (body as any).userLng ?? (body as any).lng ?? (body as any).longitude
      ) ?? null;

    const flatRows = await prisma.productpriceflat.findMany({
      where: { key: { in: keys } },
      select: {
        key: true,
        spec: true,
        thickness: true,
        material: true,
        priceTax: true,
        priceNet: true,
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

    const flatBest = new Map<string, any>();
    for (const r of flatRows) {
      const k = String((r as any)?.key || "").trim();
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
      let meta: any = null;
      try {
        meta = splitUnifiedKey(k);
      } catch {
        meta = null;
      }
      const hasWarehouse = !!meta?.warehouseName;
      keyHasWarehouse.set(k, hasWarehouse);
      if (hasWarehouse) continue;
      if (!meta?.productType || !meta?.spec) continue;
      const baseKey = buildRowKey({
        productType: meta.productType,
        spec: meta.spec,
        thickness: meta.thickness ?? null,
        material: meta.material ?? null,
      });
      if (baseKeySet.has(baseKey)) continue;
      baseKeySet.add(baseKey);
      baseFilters.push({
        productType: meta.productType,
        spec: meta.spec,
        thickness: meta.thickness ?? null,
        material: meta.material ?? null,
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
              priceTax: true,
              priceNet: true,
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

    const baseBest = new Map<string, any>();
    for (const r of baseRows) {
      const baseKey = buildRowKey({
        productType: String((r as any)?.productType || "").trim(),
        spec: String((r as any)?.spec || "").trim(),
        thickness: (r as any)?.thickness ?? null,
        material: (r as any)?.material ?? null,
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
      missingKeys.length > 0
        ? await getBestQuoteMapByKeys(missingKeys, { canSeeNet, userLat, userLng })
        : {};

    const map: Record<string, any> = {};
    for (const k of keys) {
      const row = flatBest.get(k);
      if (row) {
        map[k] = buildQuoteFromFlat(row, { canSeeNet, userLat, userLng });
      } else if (keyHasWarehouse.get(k) === false) {
        let meta: any = null;
        try {
          meta = splitUnifiedKey(k);
        } catch {
          meta = null;
        }
        const baseKey = meta
          ? buildRowKey({
              productType: meta.productType,
              spec: meta.spec,
              thickness: meta.thickness ?? null,
              material: meta.material ?? null,
            })
          : "";
        const baseHit = baseKey ? baseBest.get(baseKey) : null;
        if (baseHit) {
          map[k] = buildQuoteFromFlat(baseHit, { canSeeNet, userLat, userLng });
        } else if ((snapMap as any)[k]) {
          map[k] = (snapMap as any)[k];
        }
      } else if ((snapMap as any)[k]) {
        map[k] = (snapMap as any)[k];
      }
    }

    return NextResponse.json({ ok: true, map }, { headers: NO_STORE_HEADERS });
  } catch (e: any) {
    return NextResponse.json(
      { ok: false, message: (e as any).message || "Server error" },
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
    const category = (item as any).category || "";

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
    } as unknown);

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

    let hits: unknown[] = [];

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

      hits = rows.filter((r: any) => {
        const { w, t } = parseSpecWT((r as any).spec);
        if (!isSameNum(w, width) || !isSameNum(t, thickness)) return false;
        if (material && normLower((r as any).material) !== material) return false;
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

      hits = rows.filter((r: any) => {
        const rNorm = normPipeModel(String((r as any).spec || ""));
        if (rNorm !== mNorm) return false;

        if (thickness != null && (r as any).thickness != null && !isSameNum(r.thickness, thickness))
          return false;
        if (material && (r as any).material && normLower((r as any).material) !== material)
          return false;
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

      hits = rows.filter((r: any) => {
        const rNorm = normSteelModel(String((r as any).spec || ""));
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

    const scored = hits.map((r: any) => {
      const s = scoreDelivered(r, userLat, userLng);

      const deliveredTaxIncluded =
        s.freightPerTon != null && Number.isFinite(Number((r as any).priceTax))
          ? Number(r.priceTax) + s.freightPerTon
          : null;

      const deliveredNet =
        s.freightPerTon != null &&
        (r as any).priceNet != null &&
        Number.isFinite(Number(r.priceNet))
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
      (a: any, b: any) => Number((a as any).__score || 9e15) - Number((b as any).__score || 9e15)
    );

    // ✅ 以前写死 60：现在按 take 返回
    const quotes = scored.slice(0, take).map((r: any) => {
      const out = {
        warehouseName: (r as any).warehouseName || (r as any).factory || "报价",
        factory: (r as any).factory || null,

        spec: (r as any).spec || null,
        thickness: (r as any).thickness || null,
        material: (r as any).material || null,

        priceTax: (r as any).priceTax,
        priceNet: (r as any).priceNet || null,

        weight: (r as any).weight || null,
        weightPerMeter: (r as any).weightPerMeter || null,
        weightPerPiece: (r as any).weightPerPiece || null,
        pieceLengthM: (r as any).pieceLengthM || null,

        inventory: (r as any).inventory || null,
        remark: (r as any).remark || null,

        updatedAt: (r as any).updatedAt || null,
        latitude: (r as any).latitude || null,
        longitude: (r as any).longitude || null,

        distanceKm: (r as any).distanceKm || null,
        freightPerTon: (r as any).freightPerTon || null,
        deliveredTaxIncluded: (r as any).deliveredTaxIncluded || null,
        deliveredNet: (r as any).deliveredNet || null,

        key: (r as any).key || null,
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
  } catch (e: any) {
    return NextResponse.json(
      { ok: false, message: (e as any).message || "Server error" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
