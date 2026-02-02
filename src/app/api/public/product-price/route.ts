// src/app/api/public/product-price/route.ts
import { NextRequest, NextResponse } from "next/server";
import { readUnifiedSnapshotRows } from "@/lib/pricing/snapshotReader";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { cookies } from "next/headers";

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
function toBool(v: unknown): boolean {
  if (v === true) return true;
  const s = String(v || "")
    .trim()
    .toLowerCase();
  return s === "1" || s === "true" || s === "yes" || s === "y";
}
function pickStr(v: unknown): string | null {
  const s = normStr(v);
  return s ? s : null;
}
function normSpecSep(s: unknown) {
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
function thicknessFromRow(row: LooseRecord): number {
  const t1 = Number(row.thickness);
  if (Number.isFinite(t1) && t1 > 0) return t1;
  const t2 = extractThick(String(row.spec || ""));
  return Number.isFinite(t2) ? t2 : 0;
}
function sameNum(a: number, b: number, eps = 1e-6) {
  return Math.abs(a - b) <= eps;
}
function priceTaxNum(row: LooseRecord): number {
  const p = Number(row.priceTax);
  return Number.isFinite(p) && p > 0 ? p : 9e15;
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
    const rows = (rawRows || []).map((r) => {
      const rr = asRecord(r) || {};
      return {
        key: String(rr.key || rr.k || "").trim() || null,
        warehouseName: rr.warehouseName || rr.warehouse || rr.source || rr.factory || null,
        spec: rr.spec || rr.specification || rr.model || null,
        thickness: rr.thickness || null,
        material: rr.material || rr.mat || null,
        priceTax: toNum(rr.priceTax || rr.taxPrice || rr.tax_price || rr.price_tax),
        priceNet: canSeeNet
          ? toNum(rr.priceNet || rr.netPrice || rr.net_price || rr.price_net)
          : null,
        updatedAt: rr.updatedAt || rr.updateTime || rr.update_time || rr.time || null,
        latitude: toNum(rr.latitude || rr.warehouseLat || rr.warehouse_lat),
        longitude: toNum(rr.longitude || rr.warehouseLng || rr.warehouse_lng),
        sourceTable: rr.sourceTable || null,
      } as LooseRecord;
    });

    const before = rows.length;

    // —— 过滤逻辑：尽量宽松（避免误杀）——
    let list = rows as LooseRecord[];

    const specNorm = spec ? normSpecSep(spec) : "";
    const thickNum = thicknessRaw ? toNum(thicknessRaw) : null;

    if (specNorm && thickNum !== null) {
      const w = extractWidth(specNorm);
      list = list.filter((x) => {
        const xx = asRecord(x) || {};
        const ww = extractWidth(String(xx.spec || ""));
        const tt = thicknessFromRow(x);
        return Number.isFinite(w) && ww === w && sameNum(tt, Number(thickNum));
      });
    } else if (specNorm) {
      list = list.filter((x) => {
        const xx = asRecord(x) || {};
        return normSpecSep(xx.spec).includes(specNorm);
      });
    } else if (thickNum !== null) {
      list = list.filter((x) => sameNum(thicknessFromRow(x), Number(thickNum)));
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

    list.sort((a, b) => priceTaxNum(a) - priceTaxNum(b));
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
  } catch (e: unknown) {
    console.error("[product-price] error:", e);
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "系统繁忙" },
      { status: 500 }
    );
  }
}
