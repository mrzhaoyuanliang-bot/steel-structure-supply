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
const prisma = globalForPrisma.prisma || new PrismaClient();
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
  sourceType: string | null;
  sourceName: string | null;
  updatedAt: Date;
}

type LooseRecord = Record<string, unknown>;

const asRecord = (value: unknown): LooseRecord | null =>
  value && typeof value === "object" ? (value as LooseRecord) : null;

function pickTypeCode(row: unknown) {
  const record = asRecord(row);
  if (!record) return null;
  const value =
    record.productType ||
    record.profileType ||
    record.product_type ||
    record.profile_type ||
    record.categoryCode ||
    record.category_code ||
    null;
  return value != null ? String(value) : null;
}

function resolveProductTypeFromProduct(product: unknown) {
  const direct = pickTypeCode(product);
  if (direct) return String(direct);

  const productRecord = asRecord(product);
  const name = typeof productRecord?.name === "string" ? productRecord.name : null;
  const category = typeof productRecord?.category === "string" ? productRecord.category : null;

  const catalog =
    (name ? PRODUCT_CATALOG.find((p) => p.label === name) : undefined) ||
    (name ? PRODUCT_CATALOG.find((p) => p.alias.includes(name)) : undefined) ||
    (category ? PRODUCT_CATALOG.find((p) => p.alias.includes(category)) : undefined);

  return catalog?.code || null;
}

function toStr(v: unknown): string {
  return v ? String(v).trim() : "";
}

function normalizeSourceName(v: unknown): string | null {
  const s = toStr(v);
  return s ? s : null;
}

function sourceWhereForQuery(sourceNameParam: string | null) {
  if (!sourceNameParam) {
    return { OR: [{ sourceName: null }, { sourceName: "" }] };
  }
  return {
    OR: [{ sourceName: sourceNameParam }, { sourceName: null }, { sourceName: "" }],
  };
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const bodyRecord = asRecord(body) || {};
    const { productId, thickness, width, material, usage, snapshotType, snapshotId, basePriceId } =
      bodyRecord;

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
      thickness: toNumberOrNull(thickness) ?? thickness,
      width: toNumberOrNull(width) ?? width,
      material:
        String(material || asRecord(product)?.material || "")
          .toString()
          .trim() || null,
      usage:
        String(usage || "")
          .toString()
          .trim() || null,
    };

    // ⑤ 规则：按基础价来源取「厂家专属 + 通用」，再由规则引擎做专属覆盖。
    const factoryName = normalizeSourceName(asRecord(base)?.sourceName || asRecord(base)?.factory);
    const rawRules: ProductPriceRuleRow[] = await prisma.productpricerule.findMany({
      where: {
        productType,
        isActive: true,
        ...sourceWhereForQuery(factoryName),
      },
      orderBy: [{ ruleType: "asc" }, { condition: "asc" }],
    });

    const rules: PriceRuleRow[] = rawRules.map((r) => ({
      ...r,
      condition: r.condition || "",
      remark: r.remark || null,
    }));

    // ✅ 统一引擎计算（与 generate-matrix 完全一致）
    const out = computePriceByEngine({
      productType,
      spec,
      base: {
        basePrice: base.basePrice || 0,
        profitWithTax: base.profitWithTax || 0,
        profitWithoutTax: base.profitWithoutTax || 0,
        discountRate: base.discountRate || 0.08,
        includeTax: base.includeTax ?? true,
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
  } catch (err) {
    return NextResponse.json(
      { ok: false, message: err instanceof Error ? err.message : "服务器异常" },
      { status: 500 }
    );
  }
}
