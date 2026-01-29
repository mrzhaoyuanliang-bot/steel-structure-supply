// src/lib/matrix/z_steel.ts
// Z 型钢矩阵：从 productCatalog.specList 生成（展开宽用于米重/规则）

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
  const product = PRODUCT_CATALOG.find((p) => p.code === "z_steel");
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

      const weight =
        stripWidth && stripWidth > 0
          ? r.weight != null && Number(r.weight) > 0
            ? Number(r.weight)
            : calcWeightByStripWidth(thicknessNum, stripWidth)
          : undefined;

      return {
        size,
        model: size,
        specification: size,
        thickness,
        material: materialDefault,

        ...(stripWidth && stripWidth > 0 ? { stripWidth, width: String(stripWidth) } : {}),
        ...(weight !== undefined ? { weight } : {}),
      };
    });
}
