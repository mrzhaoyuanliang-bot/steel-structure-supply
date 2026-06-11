// src/app/api/public/product-price/route.ts
import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { cookies } from "next/headers";
import {
  findBestPricePreferFlat,
  normalizeFlatPriceText,
  shapePublicPriceRow,
} from "@/lib/pricing/flatPriceQuery";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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

    const result = await findBestPricePreferFlat({
      productType,
      spec,
      thickness: thicknessRaw,
      material,
      canSeeNet,
      looseWidthMatch: true,
    });

    if (!result.row) {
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
                source: result.source,
                sample: result.rows.slice(0, 5),
              }
            : undefined,
        },
        { status: 200 }
      );
    }

    const out = shapePublicPriceRow(
      { ...result.row, sourceTable: result.row.sourceTable || result.source },
      canSeeNet
    );

    return NextResponse.json(
      {
        ok: true,
        message: "ok",
        unit: "吨",
        updatedAt: out.updatedAt || null,
        priceTaxIncluded: out.priceTax || null,
        priceNet: out.priceNet || null,
        data: out,
        source: normalizeFlatPriceText(result.source) || null,
        debug: debug
          ? {
              productType,
              spec,
              thickness: thicknessRaw,
              material,
              source: result.source,
              top5: result.rows.slice(0, 5),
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
