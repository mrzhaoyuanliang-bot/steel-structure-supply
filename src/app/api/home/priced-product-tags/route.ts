import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { PRODUCT_CATALOG } from "@/lib/productCatalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type PricedProductTag = {
  label: string;
  type: string;
};

export async function GET() {
  try {
    const candidates = PRODUCT_CATALOG.filter((item) => !item.isProject);
    const candidateCodes = new Set(candidates.map((item) => item.code));

    const [flatTypes, pipeTypes, steelTypes] = await Promise.all([
      prisma.productpriceflat.groupBy({
        by: ["productType"],
        where: { priceTax: { gt: 0 } },
        _count: { _all: true },
      }),
      prisma.pipeMatrix.groupBy({
        by: ["productType"],
        where: { priceTax: { gt: 0 } },
        _count: { _all: true },
      }),
      prisma.steelProfilePrice.groupBy({
        by: ["profileType"],
        where: { priceTax: { gt: 0 } },
        _count: { _all: true },
      }),
    ]);

    const pricedTypes = new Set<string>();
    for (const row of flatTypes) pricedTypes.add(String(row.productType || "").trim());
    for (const row of pipeTypes) pricedTypes.add(String(row.productType || "").trim());
    for (const row of steelTypes) pricedTypes.add(String(row.profileType || "").trim());

    const items = candidates
      .filter((item) => candidateCodes.has(item.code) && pricedTypes.has(item.code))
      .map((item) => ({ label: item.label, type: item.code }) satisfies PricedProductTag);

    return NextResponse.json({ ok: true, items });
  } catch (error) {
    console.error("GET /api/home/priced-product-tags error:", error);
    return NextResponse.json(
      { ok: false, items: [], msg: "获取首页价格品种失败" },
      { status: 500 }
    );
  }
}
