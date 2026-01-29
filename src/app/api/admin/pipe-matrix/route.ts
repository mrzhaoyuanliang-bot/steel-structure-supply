import { NextResponse, NextRequest } from "next/server";
import { PrismaClient } from "@prisma/client";

// 建议从 lib 导入以防连接数爆炸
// import { prisma } from "@/lib/prisma";
const prisma = new PrismaClient();

export const runtime = "nodejs";

/**
 * 🛠️ 辅助函数：钢铁行业取整规则
 * 个位 < 3 舍去 (变成0)
 * 个位 >= 3 进位 (变成10)
 */
function steelRound(num: number): number {
  const integerPart = Math.floor(num);
  const unitDigit = integerPart % 10;
  const tenPart = Math.floor(integerPart / 10) * 10;
  return unitDigit < 3 ? tenPart : tenPart + 10;
}

/* ======================================================
   POST：保存管类矩阵 (含复杂计算逻辑)
====================================================== */
export async function POST(req: Request) {
  try {
    const body = await req.json();

    const {
      productType,
      factory,
      warehouseName,
      latitude,
      longitude,
      discountRate,
      profitWithTax,
      profitWithoutTax,
      includeTax,
      rows,
    } = body;

    if (!productType || !factory || !rows || !Array.isArray(rows)) {
      return NextResponse.json({ ok: false, error: "缺少必要字段" }, { status: 400 });
    }

    const lat = latitude ? Number(latitude) : null;
    const lng = longitude ? Number(longitude) : null;

    const taxRate = discountRate ? Number(discountRate) : 0.08;
    const profitTax = profitWithTax ? Number(profitWithTax) : 0;
    const profitNoTax = profitWithoutTax ? Number(profitWithoutTax) : 0;
    const isInputTaxIncluded = includeTax !== false;
    const SURCHARGE_RATE = 1.0033;

    console.log(`[PipeMatrix] 正在保存: ${factory}, 进价含税=${isInputTaxIncluded}`);

    await prisma.$transaction(async (tx) => {
      // A. 维护供应商
      let supplier = await tx.supplier.findFirst({ where: { name: factory } });
      if (!supplier) {
        supplier = await tx.supplier.create({
          data: {
            name: factory,
            shortName: factory,
            warehouseName,
            latitude: lat,
            longitude: lng,
            isActive: true,
          },
        });
      } else {
        await tx.supplier.update({
          where: { id: supplier.id },
          data: { warehouseName, latitude: lat, longitude: lng },
        });
      }

      // B. 维护规则
      await tx.supplierRule.upsert({
        where: { supplierId_productType: { supplierId: supplier.id, productType } },
        update: {
          discountRateOverride: taxRate,
          profitWithTaxOverride: profitTax,
          profitWithoutTaxOverride: profitNoTax,
        },
        create: {
          supplierId: supplier.id,
          productType,
          discountRateOverride: taxRate,
          profitWithTaxOverride: profitTax,
          profitWithoutTaxOverride: profitNoTax,
        },
      });

      // C. 删除旧数据
      await tx.pipeMatrix.deleteMany({
        where: { productType, factory },
      });

      // D. 准备新数据
      const matrixRows = rows.map((r: any) => {
        const specStr = String(r.spec || r.specRaw).replace("×", "x");
        const sideVal = parseFloat(specStr.split(/x|\*/)[0]);
        const inputPrice = Number(r.priceTax || 0);

        let rawTaxIncluded = 0;
        let rawNet = 0;

        if (isInputTaxIncluded) {
          rawTaxIncluded = (inputPrice + profitTax) * SURCHARGE_RATE;
          rawNet = inputPrice * (1 - taxRate) + profitNoTax;
        } else {
          rawTaxIncluded = (inputPrice + profitTax) / (1 - taxRate);
          rawNet = inputPrice + profitNoTax;
        }

        const finalPriceTax = steelRound(rawTaxIncluded);
        const finalPriceNet = steelRound(rawNet);

        return {
          productType,
          factory,
          specRaw: r.spec || r.specRaw,
          side: isNaN(sideVal) ? 0 : sideVal,
          thickness: Number(r.thickness),
          priceTax: finalPriceTax,
          priceNet: finalPriceNet,
          supplierId: supplier!.id,
          warehouseName,
          latitude: lat,
          longitude: lng,
        };
      });

      if (matrixRows.length > 0) {
        await tx.pipeMatrix.createMany({ data: matrixRows });
      }

      // E. 保存快照
      const snapshotPayload = {
        ...body,
        calculatedRows: matrixRows,
      };

      await tx.pipeSnapshot.create({
        data: {
          productType,
          factory,
          warehouseName: warehouseName || (null as any),
          latitude: lat || (null as any),
          longitude: lng || (null as any),
          snapshotJson: snapshotPayload,
        },
      });
    });

    return NextResponse.json({ ok: true, message: "保存并计算成功" });
  } catch (err: any) {
    console.error("❌ 保存失败:", err);
    return NextResponse.json({ ok: false, error: err.message }, { status: 500 });
  }
}

/* ======================================================
   GET：读取数据
====================================================== */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const productType = searchParams.get("productType");
    const factory = searchParams.get("factory");

    // 1. 列表模式
    if (!productType && !factory) {
      const rules = await prisma.supplierRule.findMany({
        include: { supplier: true },
        orderBy: { updatedAt: "desc" },
      });
      return NextResponse.json({
        ok: true,
        list: rules.map((r) => ({
          id: r.id,
          productType: r.productType,
          factory: r.supplier.name,
          warehouseName: r.supplier.warehouseName,
          discountRate: r.discountRateOverride,
          profitWithTax: r.profitWithTaxOverride,
          updatedAt: r.updatedAt,
        })),
      });
    }

    // 2. 详情模式
    // ⭐ 修复 TS 错误：在进入 where 查询前，确保它们不为 null
    if (!productType || !factory) {
      return NextResponse.json({ ok: false, error: "缺少参数" }, { status: 400 });
    }

    const snapshot = await prisma.pipeSnapshot.findFirst({
      where: {
        productType: productType, // 此时 TS 知道它不是 null
        factory: factory,
      },
      orderBy: { createdAt: "desc" },
    });

    if (snapshot && snapshot.snapshotJson) {
      return NextResponse.json({ ok: true, data: snapshot.snapshotJson });
    }

    return NextResponse.json({ ok: true, data: null });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message }, { status: 500 });
  }
}

/* ======================================================
   DELETE：删除配置
====================================================== */
export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const productType = searchParams.get("productType");
    const factory = searchParams.get("factory");

    // ⭐ 修复 TS 错误：显式检查，确保非空
    if (!productType || !factory) {
      return NextResponse.json({ ok: false, error: "缺少参数" }, { status: 400 });
    }

    await prisma.$transaction(async (tx) => {
      // 此时 TS 会推断 productType 和 factory 为 string
      await tx.pipeMatrix.deleteMany({ where: { productType, factory } });
      await tx.pipeSnapshot.deleteMany({ where: { productType, factory } });

      const supplier = await tx.supplier.findFirst({ where: { name: factory } });
      if (supplier) {
        await tx.supplierRule.deleteMany({
          where: { supplierId: supplier.id, productType },
        });
      }
    });

    return NextResponse.json({ ok: true });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message }, { status: 500 });
  }
}
