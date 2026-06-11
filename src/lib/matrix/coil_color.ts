// src/lib/matrix/coil_color.ts

import { calcStripKgPerMeter } from "@/lib/steelWeightFormula";

function calcWeightKgPerM(thicknessMm: number, widthMm: number) {
  const kg = calcStripKgPerMeter(widthMm, thicknessMm);
  return kg == null ? null : Number(kg.toFixed(4));
}

export function generateSpecs(product: Record<string, unknown>) {
  const thicknessList = Array.isArray(product.thicknessList) ? product.thicknessList : [];
  const widthList = Array.isArray(product.widthList) ? product.widthList : [];
  const colorList = Array.isArray(product.colorList) ? product.colorList : [];

  const specs: unknown[] = [];

  for (const t0 of thicknessList) {
    const t = Number(t0);
    if (!Number.isFinite(t) || t <= 0) continue;

    for (const w0 of widthList) {
      const width = Number(w0);
      if (!Number.isFinite(width) || width <= 0) continue;

      for (const c0 of colorList) {
        const color = String(c0 ?? "").trim();

        specs.push({
          thickness: String(t),
          width,
          color,

          spec: String(width),
          specFull: `${width}*${t}`,

          weight: calcWeightKgPerM(t, width),
        });
      }
    }
  }

  return specs;
}
