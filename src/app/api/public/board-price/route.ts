// src/app/api/public/board-price/route.ts
import { NextRequest, NextResponse } from "next/server";
import { readUnifiedSnapshotRows } from "@/lib/pricing/snapshotReader";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { getParseStrategy } from "@/lib/productCatalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type LooseRecord = Record<string, unknown>;

const asRecord = (value: unknown): LooseRecord | null =>
  value && typeof value === "object" ? (value as LooseRecord) : null;

function toNum(v: unknown): number | null {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
function normStr(v: unknown) {
  return v === null || v === undefined ? "" : String(v).trim();
}
function pickStr(v: unknown): string | null {
  const s = normStr(v);
  return s ? s : null;
}
function normalizeMaterial(v: unknown) {
  const s = normStr(v).toUpperCase().replace(/\s+/g, "");
  if (!s) return "";
  return s;
}
function normSpecSep(s: unknown) {
  return String(s || "")
    .trim()
    .replace(/[×xX]/g, "*")
    .replace(/\s+/g, "");
}
function priceTaxNum(row: unknown): number {
  const rec = asRecord(row) || {};
  const p = Number(rec.priceTax);
  return Number.isFinite(p) && p > 0 ? p : 9e15;
}
function extractWidth(spec: string) {
  const s = normSpecSep(spec);
  const m = s.match(/^(\d+(?:\.\d+)?)(?:\*|$)/);
  return m ? Number(m[1]) : NaN;
}
function isRoundSteelProduct(productType: string) {
  return productType === "round_steel" || productType === "round_gi_steel";
}
function sameNum(a: number, b: number, eps = 1e-6) {
  return Math.abs(a - b) <= eps;
}
function matchSpec(strategy: string, rowSpecRaw: unknown, querySpecRaw: string) {
  const rowSpec = normSpecSep(rowSpecRaw);
  const qSpec = normSpecSep(querySpecRaw);
  if (!qSpec) return true;
  if (!rowSpec) return false;

  if (strategy === "WT") {
    const rw = extractWidth(rowSpec);
    const qw = extractWidth(qSpec);
    if (Number.isFinite(rw) && Number.isFinite(qw)) return sameNum(rw, qw);
    return rowSpec === qSpec;
  }

  // 管类/型钢：避免 contains 误命中（如 2.5 命中 1寸*2.5）
  return rowSpec === qSpec || rowSpec.startsWith(`${qSpec}*`);
}
function shape(row: LooseRecord, canSeeNet: boolean) {
  const latitude = toNum(row.latitude);
  const longitude = toNum(row.longitude);
  const priceTax = toNum(row.priceTax);
  const priceNet = canSeeNet ? toNum(row.priceNet) : null;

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

    const productType = normStr(sp.get("productType") || sp.get("code"));
    const spec = pickStr(sp.get("spec") || sp.get("model"));
    const thicknessRaw = pickStr(sp.get("thickness"));
    const material = pickStr(sp.get("material"));

    if (!productType) {
      return NextResponse.json({ ok: false, error: "缺少 productType/code" }, { status: 400 });
    }

    const strategy = getParseStrategy(productType);
    const specNorm = spec ? normSpecSep(spec) : "";
    const thickNum = thicknessRaw ? toNum(thicknessRaw) : null;
    const effectiveThickNum = isRoundSteelProduct(productType) ? null : thickNum;
    const mm = normalizeMaterial(material);
    const widthNum = specNorm ? extractWidth(specNorm) : NaN;

    const specKey =
      strategy === "WT"
        ? Number.isFinite(widthNum) && widthNum > 0
          ? String(widthNum)
          : ""
        : specNorm
          ? specNorm
          : "";
    const thkKey = effectiveThickNum != null ? String(effectiveThickNum) : "";

    const andFilters: LooseRecord[] = [{ productType }];
    if (specKey) andFilters.push({ spec: { startsWith: specKey } });
    if (thkKey)
      andFilters.push({
        OR: [{ thickness: thkKey }, { thickness: String(Number(thkKey)) }],
      });
    const flatCandidates = await prisma.productpriceflat.findMany({
      where: andFilters.length > 1 ? { AND: andFilters } : { productType },
      orderBy: { priceTax: "asc" },
      take: mm ? 50 : 1,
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
    const flatBest = mm
      ? flatCandidates.find((row) => normalizeMaterial(row.material) === mm) || null
      : flatCandidates[0] || null;

    let rows: LooseRecord[] = flatBest
      ? [
          {
            key: String(flatBest.key || "").trim() || null,
            warehouseName: flatBest.warehouseName || null,
            spec: flatBest.spec || null,
            thickness: flatBest.thickness || null,
            material: flatBest.material || null,
            priceTax: toNum(flatBest.priceTax),
            priceNet: canSeeNet ? toNum(flatBest.priceNet) : null,
            updatedAt: flatBest.updatedAt || null,
            latitude: toNum(flatBest.latitude),
            longitude: toNum(flatBest.longitude),
            sourceTable: flatBest.sourceTable || null,
          },
        ]
      : [];

    if (!rows.length) {
      const rawRows = await readUnifiedSnapshotRows(productType, {
        takeRaw: 80,
        takeFinal: 1200,
        dropInvalidPrice: true,
      });
      rows = (rawRows || []).map((r) => {
        const rr = asRecord(r) || {};
        return {
          key: String(rr.key || rr.k || "").trim() || null,
          warehouseName: rr.warehouseName || null,
          spec: rr.spec || null,
          thickness: rr.thickness || null,
          material: rr.material || null,
          priceTax: toNum(rr.priceTax),
          priceNet: canSeeNet ? toNum(rr.priceNet) : null,
          updatedAt: rr.updatedAt || null,
          latitude: toNum(rr.latitude || rr.warehouseLat || rr.warehouse_lat),
          longitude: toNum(rr.longitude || rr.warehouseLng || rr.warehouse_lng),
          sourceTable: rr.sourceTable || null,
        } as LooseRecord;
      });

      if (specNorm || thickNum != null || mm) {
        rows = rows.filter((x) => {
          const specOk = !specNorm || matchSpec(strategy, x.spec, specNorm);

          const thkOk =
            effectiveThickNum == null ||
            (() => {
              const xt = toNum(x.thickness);
              return xt != null && sameNum(xt, effectiveThickNum);
            })();

          const matOk =
            !mm ||
            (() => {
              const xm = normalizeMaterial(x.material);
              return !xm || xm === mm;
            })();

          return specOk && thkOk && matOk;
        });
      }
    }

    const list = rows;
    if (!list.length) {
      return NextResponse.json(
        { ok: false, error: "未命中快照报价数据", message: "未命中快照报价数据" },
        { status: 200 }
      );
    }

    list.sort((a: unknown, b: unknown) => priceTaxNum(a) - priceTaxNum(b));
    const best = list[0];
    const out = shape(best as LooseRecord, canSeeNet);

    return NextResponse.json(
      {
        ok: true,
        message: "ok",
        unit: "吨",
        updatedAt: out.updatedAt || null,
        priceTaxIncluded: out.priceTax || null,
        priceNet: out.priceNet || null,
        data: out,
      },
      { status: 200 }
    );
  } catch (e: unknown) {
    console.error("[board-price] error:", e);
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "系统繁忙" },
      { status: 500 }
    );
  }
}
