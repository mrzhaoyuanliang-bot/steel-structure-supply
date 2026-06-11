// src/lib/matrix/strip_hot.ts

import { calcStripKgPerMeter } from "@/lib/steelWeightFormula";

/**
 * 热轧带钢规格矩阵模块（通用矩阵 API 专用）
 * - spec：展示用（带钢=宽度）
 * - specFull：解析/搜索用（宽*厚）
 * - width/thickness/material：结构化字段（规则/索引用）
 * - weight：米重 kg/m
 */

function calcWeightKgPerM(thicknessMm: number, widthMm: number) {
  const kg = calcStripKgPerMeter(widthMm, thicknessMm);
  return kg == null ? null : Number(kg.toFixed(4));
}

export function generateSpecs(product: Record<string, unknown>) {
  const thicknessList = Array.isArray(product.thicknessList) ? product.thicknessList : [];
  const widthList = Array.isArray(product.widthList) ? product.widthList : [];
  const materialList = Array.isArray(product.materialList) ? product.materialList : [];

  const result: unknown[] = [];

  for (const thk of thicknessList) {
    const t = Number(thk);
    if (!Number.isFinite(t) || t <= 0) continue;

    for (const w of widthList) {
      const width = Number(w);
      if (!Number.isFinite(width) || width <= 0) continue;

      for (const mat of materialList) {
        const material = String(mat || "").trim();
        if (!material) continue;

        result.push({
          // ✅ 结构化字段
          thickness: String(t),
          width, // ✅ 数值（后面 normalizeBaseMatrixRows 会 toNum）
          material,

          // ✅ 展示：带钢展示用“宽度”
          spec: String(width),

          // ✅ 解析/搜索：宽*厚
          specFull: `${width}*${t}`,

          // ✅ 米重 kg/m
          weight: calcWeightKgPerM(t, width),

          extra: {},
        });
      }
    }
  }

  return result;
}
