// src/app/api/admin/steel-profile/route.ts

import { NextResponse, NextRequest } from "next/server";
import { Prisma, PrismaClient } from "@prisma/client";

// 建议从 lib 导入全局实例
// import { prisma } from "@/lib/prisma";
const prisma = new PrismaClient();

export const runtime = "nodejs";

type LooseRecord = Record<string, unknown>;

const asRecord = (value: unknown): LooseRecord | null =>
  value && typeof value === "object" ? (value as LooseRecord) : null;

const toNumber = (value: unknown, fallback = 0) => {
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) ? num : fallback;
};

const toStringSafe = (value: unknown, fallback = "") =>
  typeof value === "string" ? value : value == null ? fallback : String(value);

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

// ==========================================
// POST: 保存矩阵 + 核心计算 + 快照
// ==========================================
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const bodyRecord = asRecord(body) || {};
    const {
      profileType,
      factory,
      rows,
      warehouseName,
      latitude,
      longitude,
      discountRate,
      profitWithTax,
      profitWithoutTax,
      includeTax, // ⭐ 新增：进价是否含税 (true/false)
    } = bodyRecord;

    const profileTypeStr = toStringSafe(profileType).trim();
    const factoryStr = toStringSafe(factory).trim();
    const warehouseNameStr = toStringSafe(warehouseName).trim();
    const warehouseNameValue = warehouseNameStr || null;
    const latitudeNum = latitude != null ? toNumber(latitude) : null;
    const longitudeNum = longitude != null ? toNumber(longitude) : null;

    if (!profileTypeStr || !factoryStr) {
      return NextResponse.json({ ok: false, error: "缺少必要字段" }, { status: 400 });
    }

    // 格式化数值
    const taxRate = discountRate ? toNumber(discountRate) : 0.08;
    const profitTax = profitWithTax ? toNumber(profitWithTax) : 0;
    const profitNoTax = profitWithoutTax ? toNumber(profitWithoutTax) : 0;
    const isInputTaxIncluded = includeTax !== false; // 默认为 true (含税进价)
    const SURCHARGE_RATE = 1.0033; // 系数

    await prisma.$transaction(async (tx) => {
      // 1. 维护供应商
      let supplier = await tx.supplier.findFirst({ where: { name: factoryStr } });
      if (!supplier) {
        supplier = await tx.supplier.create({
          data: {
            name: factoryStr,
            shortName: factoryStr,
            warehouseName: warehouseNameValue,
            latitude: latitudeNum,
            longitude: longitudeNum,
          },
        });
      } else {
        await tx.supplier.update({
          where: { id: supplier.id },
          data: { warehouseName: warehouseNameValue, latitude: latitudeNum, longitude: longitudeNum },
        });
      }

      // 2. 维护规则
      await tx.supplierRule.upsert({
        where: {
          supplierId_productType: { supplierId: supplier.id, productType: profileTypeStr },
        },
        update: {
          discountRateOverride: taxRate,
          profitWithTaxOverride: profitTax,
          profitWithoutTaxOverride: profitNoTax,
        },
        create: {
          supplierId: supplier.id,
          productType: profileTypeStr,
          discountRateOverride: taxRate,
          profitWithTaxOverride: profitTax,
          profitWithoutTaxOverride: profitNoTax,
        },
      });

      // 3. 维护价格行 (先删后加)
      await tx.steelProfilePrice.deleteMany({
        where: { profileType: profileTypeStr, factory: factoryStr },
      });

      // 🔥 核心：计算每行价格
      const calculatedRows = (Array.isArray(rows) ? rows : []).map((row) => {
        const rowRecord = asRecord(row) || {};
        const inputPrice = toNumber(rowRecord.priceTax); // 前端填写的“进价”

        let rawTaxIncluded = 0;
        let rawNet = 0;

        if (isInputTaxIncluded) {
          // === 场景 A: 含税进价 ===
          // 1. 含税报价 = (含税进价 + 含税利润) * 1.0033
          rawTaxIncluded = (inputPrice + profitTax) * SURCHARGE_RATE;
          // 2. 不含税报价 = 含税进价 * (1 - 税点) + 不含税利润
          rawNet = inputPrice * (1 - taxRate) + profitNoTax;
        } else {
          // === 场景 B: 不含税进价 ===
          // 3. 含税报价 = (不含税进价 + 含税利润) / (1 - 税点)
          rawTaxIncluded = (inputPrice + profitTax) / (1 - taxRate);
          // 4. 不含税报价 = 不含税进价 + 不含税利润
          rawNet = inputPrice + profitNoTax;
        }

        // 取整
        const finalPriceTax = steelRound(rawTaxIncluded);
        const finalPriceNet = steelRound(rawNet);

        return {
          profileType: profileTypeStr,
          factory: factoryStr,
          spec: toStringSafe(rowRecord.spec, ""),
          weightPerMeter: toNumber(rowRecord.weightPerMeter),

          // ⭐ 存入计算后的最终价格
          priceTax: finalPriceTax,
          priceNet: finalPriceNet,

          warehouseName: warehouseNameValue,
          latitude: latitudeNum,
          longitude: longitudeNum,
        };
      });

      if (calculatedRows.length > 0) {
        await tx.steelProfilePrice.createMany({
          data: calculatedRows,
        });
      }

      // 4. 保存快照
      // 为了前端回显方便，我们把原始输入值(body)存进去
      // 为了预览方便，我们也把计算结果(calculatedRows)存进去
      const snapshotPayload = {
        ...bodyRecord,
        calculatedRows,
      } as Prisma.InputJsonValue;

      await tx.steelSnapshot.create({
        data: {
          profileType: profileTypeStr,
          factory: factoryStr,
          warehouseName: warehouseNameValue,
          latitude: latitudeNum,
          longitude: longitudeNum,
          snapshotJson: snapshotPayload,
        },
      });
    });

    return NextResponse.json({ ok: true, message: "保存并计算成功" });
  } catch (err) {
    console.error(err);
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "服务器错误" },
      { status: 500 }
    );
  }
}

// ==========================================
// GET: 获取列表 or 详情
// ==========================================
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const profileType = searchParams.get("profileType");
    const factory = searchParams.get("factory");

    // 模式 1: 获取列表
    if (!factory) {
      const snapshots = await prisma.steelSnapshot.findMany({
        distinct: ["profileType", "factory"],
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          profileType: true,
          factory: true,
          warehouseName: true,
          createdAt: true,
        },
      });

      const list = snapshots.map((s) => ({
        id: s.id,
        productType: s.profileType,
        factory: s.factory,
        warehouseName: s.warehouseName,
        updatedAt: s.createdAt,
      }));

      return NextResponse.json({ ok: true, list });
    }

    // 模式 2: 获取详情
    if (!profileType) {
      return NextResponse.json({ ok: false, error: "缺少 profileType" });
    }

    const snapshot = await prisma.steelSnapshot.findFirst({
      where: { profileType, factory },
      orderBy: { createdAt: "desc" },
    });

    if (snapshot && snapshot.snapshotJson) {
      return NextResponse.json({ ok: true, ...(snapshot.snapshotJson as object) });
    }

    // 兜底查普通表
    const items = await prisma.steelProfilePrice.findMany({
      where: { profileType, factory },
      orderBy: { spec: "asc" },
    });

    return NextResponse.json({
      ok: true,
      items,
    });
  } catch (err) {
    console.error("GET Error:", err);
    return NextResponse.json({ ok: false, error: "获取数据失败" }, { status: 500 });
  }
}

// ==========================================
// DELETE: 删除
// ==========================================
export async function DELETE(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const profileType = searchParams.get("profileType");
  const factory = searchParams.get("factory");

  if (!profileType || !factory) return NextResponse.json({ ok: false });

  await prisma.$transaction(async (tx) => {
    await tx.steelProfilePrice.deleteMany({ where: { profileType, factory } });
    await tx.steelSnapshot.deleteMany({ where: { profileType, factory } });
    const supplier = await tx.supplier.findFirst({ where: { name: factory } });
    if (supplier) {
      await tx.supplierRule.deleteMany({
        where: { supplierId: supplier.id, productType: profileType },
      });
    }
  });
  return NextResponse.json({ ok: true });
}
