// src/app/api/public/board-price/route.ts
import { NextRequest, NextResponse } from "next/server";
import { readUnifiedSnapshotRows } from "@/lib/pricing/snapshotReader";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function toNum(v: any): number | null {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
function normStr(v: any) {
  return v === null || v === undefined ? "" : String(v).trim();
}
function pickStr(v: any): string | null {
  const s = normStr(v);
  return s ? s : null;
}
function normSpecSep(s: any) {
  return String(s || "")
    .trim()
    .replace(/[×xX]/g, "*")
    .replace(/\s+/g, "");
}
function priceTaxNum(row: any): number {
  const p = Number((row as any).priceTax);
  return Number.isFinite(p) && p > 0 ? p : 9e15;
}
function extractWidth(spec: string) {
  const s = normSpecSep(spec);
  const m = s.match(/^(\d+(?:\.\d+)?)(?:\*|$)/);
  return m ? Number(m[1]) : NaN;
}
function extractThick(spec: string) {
  const s = normSpecSep(spec);
  const m = s.match(/^\d+(?:\.\d+)?\*(\d+(?:\.\d+)?)$/);
  return m ? Number(m[1]) : NaN;
}
function thicknessFromRow(row: any): number {
  const t1 = Number((row as any).thickness);
  if (Number.isFinite(t1) && t1 > 0) return t1;
  const t2 = extractThick(String((row as any).spec || ""));
  return Number.isFinite(t2) ? t2 : 0;
}
function sameNum(a: number, b: number, eps = 1e-6) {
  return Math.abs(a - b) <= eps;
}
function shape(row: any, canSeeNet: boolean) {
  const latitude = toNum((row as any).latitude);
  const longitude = toNum((row as any).longitude);
  const priceTax = toNum((row as any).priceTax);
  const priceNet = canSeeNet ? toNum((row as any).priceNet) : null;

  return {
    key: (row as any).key || null,
    warehouseName: (row as any).warehouseName || null,
    spec: (row as any).spec || null,
    thickness: (row as any).thickness || null,
    material: (row as any).material || null,
    priceTax,
    priceNet,
    updatedAt: (row as any).updatedAt || null,
    latitude,
    longitude,
    warehouseLat: latitude,
    warehouseLng: longitude,
    sourceTable: (row as any).sourceTable || null,
  };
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

    const productType = normStr(sp.get("productType") || sp.get("code"));
    const spec = pickStr(sp.get("spec") || sp.get("model"));
    const thicknessRaw = pickStr(sp.get("thickness"));
    const material = pickStr(sp.get("material"));

    if (!productType) {
      return NextResponse.json({ ok: false, error: "缺少 productType/code" }, { status: 400 });
    }

    const specNorm = spec ? normSpecSep(spec) : "";
    const thickNum = thicknessRaw ? toNum(thicknessRaw) : null;
    const mm = material ? String(material).trim().toUpperCase() : "";
    const widthNum = specNorm ? extractWidth(specNorm) : NaN;

    const specKey =
      Number.isFinite(widthNum) && widthNum > 0
        ? String(widthNum)
        : specNorm
          ? specNorm
          : "";
    const thkKey = thickNum != null ? String(thickNum) : "";

    const andFilters: any[] = [{ productType }];
    if (specKey) andFilters.push({ spec: specKey });
    if (thkKey)
      andFilters.push({
        OR: [{ thickness: thkKey }, { thickness: String(Number(thkKey)) }],
      });
    if (mm)
      andFilters.push({
        OR: [{ material: mm }, { material: null }, { material: "" }],
      });

    const flatBest = await prisma.productpriceflat.findFirst({
      where: andFilters.length > 1 ? { AND: andFilters } : { productType },
      orderBy: { priceTax: "asc" },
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

    let rows = flatBest
      ? [
          {
            key: String((flatBest as any).key || "").trim() || null,
            warehouseName: (flatBest as any).warehouseName || null,
            spec: (flatBest as any).spec || null,
            thickness: (flatBest as any).thickness || null,
            material: (flatBest as any).material || null,
            priceTax: toNum((flatBest as any).priceTax),
            priceNet: canSeeNet ? toNum((flatBest as any).priceNet) : null,
            updatedAt: (flatBest as any).updatedAt || null,
            latitude: toNum((flatBest as any).latitude),
            longitude: toNum((flatBest as any).longitude),
            sourceTable: (flatBest as any).sourceTable || null,
          },
        ]
      : [];

    if (!rows.length) {
      const rawRows = await readUnifiedSnapshotRows(productType, {
        takeRaw: 80,
        takeFinal: 1200,
        dropInvalidPrice: true,
      });
      rows = (rawRows || []).map((r: any) => ({
        key: String((r as any).key || (r as any).k || "").trim() || null,
        warehouseName: (r as any).warehouseName || null,
        spec: (r as any).spec || null,
        thickness: (r as any).thickness || null,
        material: (r as any).material || null,
        priceTax: toNum((r as any).priceTax),
        priceNet: canSeeNet ? toNum((r as any).priceNet) : null,
        updatedAt: (r as any).updatedAt || null,
        latitude: toNum((r as any).latitude || (r as any).warehouseLat || (r as any).warehouse_lat),
        longitude: toNum((r as any).longitude || (r as any).warehouseLng || (r as any).warehouse_lng),
        sourceTable: (r as any).sourceTable || null,
      }));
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
    const out = shape(best, canSeeNet);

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
  } catch (e: any) {
    console.error("[board-price] error:", e);
    return NextResponse.json(
      { ok: false, error: (e as Error)?.message || "系统繁忙" },
      { status: 500 }
    );
  }
}
