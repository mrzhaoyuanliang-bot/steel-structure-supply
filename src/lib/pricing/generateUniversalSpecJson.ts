// src/lib/pricing/generateUniversalSpecJson.ts
// ⭐ 以后所有文件都要写路径注释（已记住）

import { PrismaClient } from "@prisma/client";
import { PRODUCT_CATALOG } from "@/lib/productCatalog";

const prisma = new PrismaClient();

/* ============================================================
   类型：让 TS 与数据库结构完全一致（condition 允许 null）
============================================================ */
type PriceRuleRow = {
  id: number;
  productType: string;
  ruleType: string;
  condition: string | null; // ⭐ FIX: 允许 null，否则 TS 报错
  adjustValue: number;
  remark: string | null;
  isActive: boolean;
  updatedAt: Date;
};

/* ============================================================
   📦 通用规格矩阵生成器（旧逻辑完整保留）
============================================================ */
export async function generateUniversalSpecJson(basePriceId: number) {
  /* ---------- 1）读取基础价 ---------- */
  const base = await prisma.productbaseprice.findUnique({
    where: { id: basePriceId },
  });

  if (!base) return [];

  /* ---------- 2）从 productCatalog 取规格清单 ---------- */
  const product = PRODUCT_CATALOG.find((p) => p.code === base.productType);
  if (!product) return [];

  const { thicknessList = [], widthList = [], materialList = [] } = product;

  /* ---------- 3）生成全部规格组合（笛卡尔积） ---------- */
  const specs: Array<{
    thickness: string | number;
    width: string | number;
    material: string;
  }> = [];

  const tList = thicknessList.length ? thicknessList : ["-"];
  const wList = widthList.length ? widthList : ["-"];
  const mList = materialList.length ? materialList : ["-"];

  for (const t of tList) {
    for (const w of wList) {
      for (const m of mList) {
        specs.push({
          thickness: t,
          width: w,
          material: m,
        });
      }
    }
  }

  /* ---------- 4）读取所有规则 ---------- */
  const rules: PriceRuleRow[] = await prisma.productpricerule.findMany({
    where: { productType: base.productType, isActive: true },
  });

  /* ---------- 5）计算规则加价（旧逻辑完整保留） ---------- */
  function calcAdjust(spec: { thickness: unknown; width: unknown; material: string }) {
    let total = 0;

    for (const r of rules) {
      // ❗ condition 是 string|null，null 自动跳过
      if (r.ruleType === "thickness" && r.condition === String(spec.thickness)) {
        total += r.adjustValue;
      }

      if (r.ruleType === "width" && r.condition === String(spec.width)) {
        total += r.adjustValue;
      }

      if (r.ruleType === "material" && r.condition === spec.material) {
        total += r.adjustValue;
      }
    }

    return total;
  }

  /* ---------- 6）计算最终矩阵（保留旧计算方式） ---------- */
  const result = specs.map((spec) => {
    const adjust = calcAdjust(spec);
    const baseCost = base.basePrice;

    return {
      ...spec,
      costWithTax: Number((baseCost + adjust).toFixed(2)),
      costWithoutTax: Number(((baseCost + adjust) * (1 - base.discountRate)).toFixed(2)),
      adjustValue: adjust,
    };
  });

  return result;
}
