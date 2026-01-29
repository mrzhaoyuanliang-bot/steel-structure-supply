// src/lib/matrix/c_steel.ts
// C 型钢矩阵：从 productCatalog.specList 生成（展开宽用于米重/规则）

import { PRODUCT_CATALOG } from "@/lib/productCatalog";

type SpecRow = {
  size: string;
  thickness: number;
  stripWidth?: number | null;
  weight?: number | null;
};

function toFixed4(n: number) {
  return Number(n.toFixed(4));
}

/**
 * ✅ 米重（kg/m）
 * thickness(mm) * stripWidth(mm) * 7.85 / 1000
 */
function calcWeightByStripWidth(thicknessMm: number, stripWidthMm: number) {
  return toFixed4((thicknessMm * stripWidthMm * 7.85) / 1000);
}

export function generateSpecs() {
  const product = PRODUCT_CATALOG.find((p) => p.code === "c_steel");
  if (!product) return [];

  const materialDefault = product.materialList?.[0] || "Q235";
  const rows = (product.specList || []) as SpecRow[];

  return rows
    .filter((r) => (r as any).size && (r as any).thickness)
    .map((r) => {
      const size = String(r.size).trim();
      const thicknessNum = Number(r.thickness);
      const thickness = String(r.thickness);

      const stripWidth = r.stripWidth ?? null;

      // ✅ weight：优先吃 specList 手填 weight；否则按展开宽算
      const weight =
        stripWidth && stripWidth > 0
          ? r.weight != null && Number(r.weight) > 0
            ? Number(r.weight)
            : calcWeightByStripWidth(thicknessNum, stripWidth)
          : undefined;

      return {
        // ✅ 型号（不带厚度）
        size,
        model: size,
        specification: size,

        // ✅ 厚度单独列
        thickness,

        // ✅ 默认材质
        material: materialDefault,

        // ✅ 展开宽：写 stripWidth，同时把 width 也写成展开宽（让 width 规则继续可用）
        ...(stripWidth && stripWidth > 0 ? { stripWidth, width: String(stripWidth) } : {}),

        // ✅ 米重
        ...(weight !== undefined ? { weight } : {}),
      };
    });
}
