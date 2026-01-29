// src/app/api/public/product-price/route.ts
import { NextRequest, NextResponse } from "next/server";
import { readUnifiedSnapshotRows } from "@/lib/pricing/snapshotReader";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { cookies } from "next/headers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function toNum(v: any): number | null {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
function normStr(v: any) {
  return v === null || v === undefined ? "" : String(v).trim();
}
function toBool(v: any): boolean {
  if (v === true) return true;
  const s = String(v || "")
    .trim()
    .toLowerCase();
  return s === "1" || s === "true" || s === "yes" || s === "y";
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
function priceTaxNum(row: any): number {
  const p = Number((row as any).priceTax);
  return Number.isFinite(p) && p > 0 ? p : 9e15;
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
    const debug = toBool(sp.get("debug"));

    if (!productType) {
      return NextResponse.json({ ok: false, error: "缺少 productType/code" }, { status: 400 });
    }

    const rawRows = await readUnifiedSnapshotRows(productType, {
      takeRaw: 300,
      takeFinal: 5000,
      dropInvalidPrice: true,
    });

    // ✅ 统一字段名（兼容各种来源字段）
    const rows = (rawRows || []).map((r: any) => ({
      key: String((r as any).key || (r as any).k || "").trim() || null,
      warehouseName:
        (r as any).warehouseName ||
        (r as any).warehouse ||
        (r as any).source ||
        (r as any).factory ||
        null,
      spec: (r as any).spec || (r as any).specification || (r as any).model || null,
      thickness: (r as any).thickness || null,
      material: (r as any).material || (r as any).mat || null,
      priceTax: toNum(
        (r as any).priceTax || (r as any).taxPrice || (r as any).tax_price || (r as any).price_tax
      ),
      priceNet: canSeeNet
        ? toNum(
            (r as any).priceNet ||
              (r as any).netPrice ||
              (r as any).net_price ||
              (r as any).price_net
          )
        : null,
      updatedAt:
        (r as any).updatedAt ||
        (r as any).updateTime ||
        (r as any).update_time ||
        (r as any).time ||
        null,
      latitude: toNum((r as any).latitude || (r as any).warehouseLat || (r as any).warehouse_lat),
      longitude: toNum((r as any).longitude || (r as any).warehouseLng || (r as any).warehouse_lng),
      sourceTable: (r as any).sourceTable || null,
    }));

    const before = rows.length;

    // —— 过滤逻辑：尽量宽松（避免误杀）——
    let list = rows;

    const specNorm = spec ? normSpecSep(spec) : "";
    const thickNum = thicknessRaw ? toNum(thicknessRaw) : null;

    if (specNorm && thickNum !== null) {
      const w = extractWidth(specNorm);
      list = list.filter((x: any) => {
        const ww = extractWidth(String((x as any).spec || ""));
        const tt = thicknessFromRow(x);
        return Number.isFinite(w) && ww === w && sameNum(tt, Number(thickNum));
      });
    } else if (specNorm) {
      list = list.filter((x: any) => normSpecSep((x as any).spec).includes(specNorm));
    } else if (thickNum !== null) {
      list = list.filter((x: any) => sameNum(thicknessFromRow(x), Number(thickNum)));
    }

    // ✅ 材质：默认不强过滤（很多行 material 为空会误杀）
    // 你如果想“材质不为空时再过滤”，可以用下面这段（更安全）：
    // if (material) {
    //   const mm = String(material).trim().toUpperCase();
    //   list = list.filter((x: any) => {
    //     const m = String((x as any).material ? "").trim().toUpperCase(); as any
    //     return !m || m === mm;
    //   });
    // }

    const after = list.length;

    if (!after) {
      return NextResponse.json(
        {
          ok: false,
          error: "未命中快照报价数据",
          message: "未命中快照报价数据",
          debug: debug
            ? {
                productType,
                spec,
                thickness: thicknessRaw,
                material,
                before,
                after,
                sample: rows.slice(0, 5),
              }
            : undefined,
        },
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
        debug: debug
          ? {
              productType,
              spec,
              thickness: thicknessRaw,
              material,
              before,
              after,
              top5: list.slice(0, 5),
            }
          : undefined,
      },
      { status: 200 }
    );
  } catch (e: any) {
    console.error("[product-price] error:", e);
    return NextResponse.json(
      { ok: false, error: (e as Error)?.message || "系统繁忙" },
      { status: 500 }
    );
  }
}
