// src/app/api/public/matrix/route.ts
// ✅ 按 SPEC_CONVENTION 统一：spec=展示型号；specRaw=搜索兼容；thickness/material 独立字段
// ✅ 修复：c_steel / z_steel 展示一律以 unifiedSnapshot 输出的 r.spec 为准（不再从 width/stripWidth 猜型号）
// ✅ 搜索兼容：MODEL_THICKNESS（C/Z）自动补一个 “spec*thickness” 的兼容串，保证你搜 80*40*20*2.5 也能命中
// ✅ 列表默认展开多仓库：includeWarehouseVariants=true（同规格可显示天钢/大邱庄等）
// ✅ 新增：到厂最优推荐（支持 ulat/ulng；无定位则按含税最低兜底）；推荐行置顶返回 recommendedRow
// ✅ 运距/运费估算：统一走 src/lib/logistics.ts（仅用于后台推荐排序，不建议前台直出“到厂价/运费”）

import { NextRequest, NextResponse } from "next/server";
import { readUnifiedSnapshotRows } from "@/lib/pricing/snapshotReader";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { PRODUCT_CATALOG, getParseStrategy } from "@/lib/productCatalog";
import { calculateDistance, estimateFreightPerTon, getFreightIndex } from "@/lib/logistics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function toNum(v: unknown, fallback: number | null = null) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}
function normStr(v: any) {
  return v === null || v === undefined ? "" : String(v).trim();
}
function normSpecSep(s: any) {
  return String(s || "")
    .trim()
    .replace(/[×xX]/g, "*")
    .replace(/\s+/g, "");
}
function sameNum(a: number, b: number, eps = 1e-6) {
  return Math.abs(a - b) <= eps;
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
function parseQ(qRaw: string, strategy: string) {
  const q = normStr(qRaw);
  if (!q) return { spec: "", thickness: "", material: "" };

  const parts = q.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);

  const splitSpecAndThickness = (token: string) => {
    const t = normSpecSep(token);
    if (!t.includes("*")) return null;

    const segs = t.split("*").filter(Boolean);
    if (segs.length < 2) return null;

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

    const split = splitSpecAndThickness(one);
    if (split) return { spec: split.spec, thickness: split.thickness, material: "" };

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

function shapeRow(code: string, r: any, productId: number | null, productSlug: string | null) {
  const warehouseName =
    (r as any).warehouseName ||
    (r as any).warehouse ||
    (r as any).source ||
    (r as any).factory ||
    (r as any).warehouse_name ||
    null;

  const thickness = normStr((r as any).thickness || "");
  const material = normStr((r as any).material || (r as any).mat || "");

  // ✅ 展示型号必须以 unifiedSnapshot 输出的 r.spec 为准
  const specFromUnified = normStr((r as any).spec);
  const specNorm = normSpecSep(specFromUnified);

  // ✅ 搜索兼容（重点修复 C/Z）
  const strategy = getParseStrategy(code);
  const fullCompat =
    strategy === "MODEL_THICKNESS" && specNorm && thickness ? `${specNorm}*${thickness}` : "";

  const specRawNorm = normSpecSep([specNorm, fullCompat].filter(Boolean).join(" "));

  // ✅ 展示用：剥掉末尾厚度
  const specFinal = thickness ? stripThicknessFromModel(specNorm, thickness) : specNorm;

  const latitude = toNum(
    (r as any).latitude || (r as any).warehouseLat || (r as any).warehouse_lat
  );
  const longitude = toNum(
    (r as any).longitude || (r as any).warehouseLng || (r as any).warehouse_lng
  );

  return {
    key: normStr((r as any).key || (r as any).k) || null,
    productId: productId ?? null,
    productSlug: productSlug ?? null,
    warehouseName,

    spec: specFinal || null,
    specRaw: specRawNorm || null,

    thickness: thickness || null,
    material: material || null,

    priceTax: toNum(
      (r as any).priceTax || (r as any).taxPrice || (r as any).tax_price || (r as any).price_tax
    ),
    priceNet: toNum(
      (r as any).priceNet || (r as any).netPrice || (r as any).net_price || (r as any).price_net
    ),
    updatedAt:
      (r as any).updatedAt ||
      (r as any).updateTime ||
      (r as any).update_time ||
      (r as any).time ||
      null,

    latitude,
    longitude,
    warehouseLat: latitude,
    warehouseLng: longitude,

    sourceTable: (r as any).sourceTable || null,
    code,
  };
}

/** ✅ 推荐：有定位则按“含税 + 估算运费(元/吨)”排序；无定位则按含税最低兜底 */
function pickRecommendedRow(rows: unknown[], userPos: { lat: number; lng: number } | null) {
  const valid = (rows || []).filter(
    (r: any) => typeof (r as any).priceTax === "number" && r.priceTax > 0
  );
  if (!valid.length) return { recommendedRow: null as unknown, recommendedKey: null as unknown };

  // 无定位：兜底按含税最低
  if (!userPos) {
    const sorted = [...valid].sort(
      (a: any, b: any) => (a.priceTax as number) - (b.priceTax as number)
    );
    const best = sorted[0] || null;
    return { recommendedRow: best, recommendedKey: (best as any)?.key || null };
  }

  // 有定位：算“到厂估算”（用于后台推荐，不建议前台直出）
  const scored = valid.map((r: any) => {
    const lat = toNum((r as any).latitude, null);
    const lng = toNum((r as any).longitude, null);

    // 没坐标：只能按含税价
    if (lat === null || lng === null) {
      return {
        r,
        distanceKm: null as unknown,
        freightPerTon: null as unknown,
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
  if ((s0 as any).hasGeo && Number.isFinite((s0 as any).distanceKm)) {
    const idx = getFreightIndex((s0 as any).distanceKm);
    best.distanceKm = (s0 as any).distanceKm;
    best.freightIndex = idx; // {level,label,hint}
    best.freightPerTonEstimate = (s0 as any).freightPerTon;
    best.deliveredEstimate = (s0 as any).deliveredEstimate;
  }

  return { recommendedRow: best, recommendedKey: (best as any)?.key || null };
}

export async function GET(req: NextRequest) {
  try {
    let canSeeNet = false;
    try {
      const u = await getUserFromRequest();
      canSeeNet = !!(u as any)?.id;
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
    const ulat = toNum(sp.get("ulat"), null);
    const ulng = toNum(sp.get("ulng"), null);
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
    const pq = q ? parseQ(q, strategy) : { spec: "", thickness: "", material: "" };
    let qSpec = normSpecSep(pq.spec);
    let qThk = normStr(pq.thickness);
    const qMat = normStr(pq.material);

    if (strategy === "MODEL_THICKNESS" && qSpec) {
      qSpec = qSpec.replace(/^[A-Za-z]+/, "");
    }

    // 兜底：145*2.5 这种拆分
    if (qSpec && !qThk && qSpec.includes("*")) {
      const segs = qSpec.split("*").filter(Boolean);
      const last = toNum(segs[segs.length - 1], null);
      if (last !== null && isLikelyThickness(last)) {
        qThk = String(last);
        qSpec = segs.slice(0, -1).join("*");
      }
    }

    const flatWhere: any = { productType: code };
    if (qSpec) flatWhere.spec = { contains: qSpec };
    if (qThk) {
      flatWhere.OR = [{ thickness: qThk }, { thickness: String(Number(qThk)) }];
    }
    if (qMat) {
      flatWhere.AND = [
        ...(flatWhere.AND || []),
        { OR: [{ material: qMat }, { material: "" }, { material: null }] },
      ];
    }

    const totalFlat = await prisma.productpriceflat.count({ where: flatWhere });
    let filtered: any[] = [];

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
          priceTax: true,
          priceNet: true,
          updatedAt: true,
          latitude: true,
          longitude: true,
          sourceTable: true,
        },
      });

      filtered = flatRows.map((r: any) =>
        shapeRow(code, canSeeNet ? r : { ...r, priceNet: null }, product?.id ?? null, product?.slug ?? null)
      );
    } else {
      const raw = await readUnifiedSnapshotRows(code, {
        takeRaw: 200,
        takeFinal: 50000,
        dropInvalidPrice: true,
        includeWarehouseVariants: true,
      });

      const all = (raw || []).map((r: any) =>
        shapeRow(code, r, product?.id ?? null, product?.slug ?? null)
      );

      filtered = all.map((row) => (canSeeNet ? row : { ...row, priceNet: null }));
      if (q) {
        if (qSpec) {
          filtered = filtered.filter((x: any) => {
            const s1 = normSpecSep((x as any).spec || "");
            const s2 = normSpecSep((x as any).specRaw || "");
            return s1.includes(qSpec) || s2.includes(qSpec);
          });
        }

        if (qThk) {
          const t = toNum(qThk, null);
          if (t !== null) {
            filtered = filtered.filter((x: any) => {
              const xt = toNum((x as any).thickness, null);
              return xt !== null && sameNum(xt, t);
            });
          }
        }

        if (qMat) {
          filtered = filtered.filter((x: any) => {
            const xm = normStr((x as any).material);
            if (!xm) return true;
            return xm === qMat;
          });
        }
      }
    }

    const total = totalFlat > 0 ? totalFlat : filtered.length;

    // ✅ 推荐（基于过滤后的候选集）
    const { recommendedRow, recommendedKey } = pickRecommendedRow(filtered, userPos);

    // ✅ 排序：推荐置顶；其余按含税价升序
    filtered.sort((a: any, b: any) => {
      const ka = normStr((a as any).key);
      const kb = normStr((b as any).key);

      if (recommendedKey && ka && kb) {
        if (ka === recommendedKey && kb !== recommendedKey) return -1;
        if (kb === recommendedKey && ka !== recommendedKey) return 1;
      }

      const pa = typeof a.priceTax === "number" ? a.priceTax : 9e15;
      const pb = typeof b.priceTax === "number" ? b.priceTax : 9e15;
      return pa - pb;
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
  } catch (e: any) {
    console.error("[public/matrix] error:", e);
    return NextResponse.json(
      { ok: false, error: (e as Error)?.message || "系统繁忙" },
      { status: 500 }
    );
  }
}
