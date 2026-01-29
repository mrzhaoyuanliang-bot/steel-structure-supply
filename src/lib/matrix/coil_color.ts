// src/lib/matrix/coil_color.ts

function calcWeightKgPerM(thicknessMm: number, widthMm: number) {
  return Number((thicknessMm * widthMm * 0.00785).toFixed(4));
}

export function generateSpecs(product: any) {
  const thicknessList = (product as any).thicknessList || [];
  const widthList = (product as any).widthList || [];
  const colorList = (product as any).colorList || [];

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
