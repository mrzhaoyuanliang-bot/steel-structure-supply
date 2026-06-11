// src/lib/matrix/strip_galvanized.ts

import { calcStripKgPerMeter } from "@/lib/steelWeightFormula";

function calcWeightKgPerM(thicknessMm: number, widthMm: number) {
  const kg = calcStripKgPerMeter(widthMm, thicknessMm);
  return kg == null ? null : Number(kg.toFixed(4));
}

export function generateSpecs(product: Record<string, unknown>) {
  const thicknessList = Array.isArray(product.thicknessList) ? product.thicknessList : [];
  const widthList = Array.isArray(product.widthList) ? product.widthList : [];
  const materialList = Array.isArray(product.materialList) ? product.materialList : [];
  const zincList = Array.isArray(product.zincList) ? product.zincList : [];
  const specs: unknown[] = [];

  for (const t0 of thicknessList) {
    const t = Number(t0);
    if (!Number.isFinite(t) || t <= 0) continue;

    for (const w0 of widthList) {
      const width = Number(w0);
      if (!Number.isFinite(width) || width <= 0) continue;

      for (const m0 of materialList) {
        const material = String(m0 || "").trim();
        if (!material) continue;

        for (const z0 of zincList) {
          const zinc = String(z0 ?? "").trim();

          specs.push({
            thickness: String(t),
            width,
            material,
            zinc,

            spec: String(width),
            specFull: `${width}*${t}`,

            weight: calcWeightKgPerM(t, width),
          });
        }
      }
    }
  }

  return specs;
}
