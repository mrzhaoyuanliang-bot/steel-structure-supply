import { NextRequest, NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
export const runtime = "nodejs";

/**
 * POST：保存/覆盖 供应商规则
 * body: { supplierId, productType, discountRateOverride?, profitWithTaxOverride?, profitWithoutTaxOverride? }
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      supplierId,
      productType,
      discountRateOverride,
      profitWithTaxOverride,
      profitWithoutTaxOverride,
    } = body;

    if (!supplierId || !productType) {
      return NextResponse.json(
        { ok: false, error: "缺少 supplierId 或 productType" },
        { status: 400 }
      );
    }

    const exist = await prisma.supplierRule.findFirst({
      where: { supplierId: Number(supplierId), productType },
    });

    const data = {
      discountRateOverride:
        discountRateOverride !== undefined && discountRateOverride !== null
          ? Number(discountRateOverride)
          : null,
      profitWithTaxOverride:
        profitWithTaxOverride !== undefined && profitWithTaxOverride !== null
          ? Number(profitWithTaxOverride)
          : null,
      profitWithoutTaxOverride:
        profitWithoutTaxOverride !== undefined && profitWithoutTaxOverride !== null
          ? Number(profitWithoutTaxOverride)
          : null,
    };

    if (exist) {
      await prisma.supplierRule.update({
        where: { id: exist.id },
        data,
      });
    } else {
      await prisma.supplierRule.create({
        data: {
          supplierId: Number(supplierId),
          productType,
          ...data,
        },
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("❌ save supplier rule error:", err);
    return NextResponse.json({ ok: false, error: "保存供应商规则失败" }, { status: 500 });
  }
}

/**
 * GET：读取全部供应商规则（方便前端一次性合并）
 */
export async function GET() {
  try {
    const rows = await prisma.supplierRule.findMany({
      orderBy: [{ supplierId: "asc" }, { productType: "asc" }],
    });

    return NextResponse.json({ ok: true, items: rows });
  } catch (err) {
    console.error("❌ get supplier rules error:", err);
    return NextResponse.json({ ok: false, error: "读取供应商规则失败" }, { status: 500 });
  }
}

/**
 * DELETE：删除一条规则
 * /api/admin/supplier-rules?id=123
 */
export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const idParam = searchParams.get("id");
    const id = idParam ? Number(idParam) : NaN;

    if (!id || Number.isNaN(id)) {
      return NextResponse.json({ ok: false, error: "缺少 id" }, { status: 400 });
    }

    await prisma.supplierRule.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("❌ delete supplier rule error:", err);
    return NextResponse.json({ ok: false, error: "删除供应商规则失败" }, { status: 500 });
  }
}
