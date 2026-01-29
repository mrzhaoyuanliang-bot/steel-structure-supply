// src/app/api/admin/price-preview/route.ts
import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";
import { PRODUCT_CATALOG } from "@/lib/productCatalog";
import { PriceRuleRow } from "@/lib/pricing/priceRuleTypes";
import { computePriceByEngine, toNumberOrNull } from "@/lib/pricing/priceEngine";

/**
 * ✅ Prisma 单例（避免 dev 下多实例造成连接暴涨）
 */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };
const prisma = globalForPrisma.prisma || (new PrismaClient() as any);
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

export const runtime = "nodejs";

/** DB 原始记录类型 */
interface ProductPriceRuleRow {
  id: number;
  productType: string;
  ruleType: string;
  condition: string | null;
  adjustValue: number;
  remark: string | null;
  isActive: boolean;
  updatedAt: Date;
}

function pickTypeCode(row: any) {
  return (
    (row as any)?.productType ||
    (row as any)?.profileType ||
    (row as any)?.product_type ||
    (row as any)?.profile_type ||
    (row as any)?.categoryCode ||
    (row as any)?.category_code ||
    null
  );
}

function resolveProductTypeFromProduct(product: any) {
  const direct = pickTypeCode(product);
  if (direct) return String(direct);

  const catalog =
    PRODUCT_CATALOG.find((p) => p.label === (product as any)?.name) ||
    PRODUCT_CATALOG.find((p) => (p.alias as any).includes((product as any)?.name)) ||
    PRODUCT_CATALOG.find((p) => (p.alias as any).includes((product as any)?.category));

  return (catalog as any).code || (null as any);
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const { productId, thickness, width, material, usage, snapshotType, snapshotId, basePriceId } =
      body || ({} as any);

    let product: unknown = null;
    let typeCode: string | null = null;

    // ① 从 snapshot 取 typeCode
    if (snapshotType && snapshotId) {
      const id = Number(snapshotId);
      if (snapshotType === "pipe") {
        const ps: unknown = await prisma.pipeSnapshot.findUnique({ where: { id } });
        typeCode = pickTypeCode(ps);
      } else if (snapshotType === "steel") {
        const ss: unknown = await prisma.steelSnapshot.findUnique({ where: { id } });
        typeCode = pickTypeCode(ss);
      }
    }

    // ② 常规：从 productId 取 product
    if (!typeCode) {
      if (!productId) {
        return NextResponse.json({ ok: false, message: "参数不足" }, { status: 400 });
      }
      product = await prisma.product.findUnique({ where: { id: Number(productId) } });
      if (!product) return NextResponse.json({ ok: false, message: "产品不存在" }, { status: 404 });
      typeCode = resolveProductTypeFromProduct(product);
    }

    if (!typeCode) {
      return NextResponse.json({ ok: false, message: "无法识别品类" }, { status: 400 });
    }

    const productType = String(typeCode);

    // ③ 取基础价（审计必须明确：优先用 basePriceId）
    const base = basePriceId
      ? await prisma.productbaseprice.findUnique({ where: { id: Number(basePriceId) } })
      : await prisma.productbaseprice.findFirst({
          where: { productType },
          orderBy: { updatedAt: "desc" },
        });

    if (!base) {
      return NextResponse.json({ ok: false, message: "暂无基础价" }, { status: 400 });
    }

    // ④ 规格（与 generate-matrix 一样：保持 thickness/width/material 参与规则）
    const spec = {
      thickness: toNumberOrNull(thickness) || (thickness as any),
      width: toNumberOrNull(width) || (width as any),
      material: (material || (product as any)?.material || "").toString().trim() || null,
      usage: (usage || "").toString().trim() || null,
    };

    // ⑤ 规则
    const rawRules: ProductPriceRuleRow[] = await prisma.productpricerule.findMany({
      where: { productType, isActive: true },
    });

    const rules: PriceRuleRow[] = rawRules.map((r) => ({
      ...r,
      condition: r.condition || ("" as any),
    }));

    // ✅ 统一引擎计算（与 generate-matrix 完全一致）
    const out = computePriceByEngine({
      productType,
      spec,
      base: {
        basePrice: (base as any).basePrice || (0 as any),
        profitWithTax: (base as any).profitWithTax || (0 as any),
        discountRate: (base as any).discountRate || (0.08 as any),
        includeTax: (base as any).includeTax || (true as any),
      },
      rules,
    });

    return NextResponse.json({
      ok: true,
      result: {
        productId: productId ? Number(productId) : null,
        productType,
        baseId: base.id,
        basePrice: out.basePrice,
        ruleAdd: out.ruleAdd,
        profitAdd: out.profitAdd,
        taxRate: out.taxRate,
        includeTax: out.isInputTaxIncluded,
        finalPrice: out.finalTaxIncluded, // ✅ 含税销售价（取整后）
        finalPriceNet: out.finalNet, // ✅ 不含税销售价（取整后）
        rawTaxIncluded: out.rawTaxIncluded,
        rawNet: out.rawNet,
        hits: out.hits,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ ok: false, message: (err as Error)?.message }, { status: 500 });
  }
}
