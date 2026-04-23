// src/lib/steelWeightFormula.ts

export function calcRoundBarKgPerMeter(diameterMm: number): number | null {
  if (!(diameterMm > 0)) return null;
  return 0.00617 * diameterMm * diameterMm;
}

export function calcRoundPipeKgPerMeter(
  outerDiameterMm: number,
  thicknessMm: number
): number | null {
  if (!(outerDiameterMm > thicknessMm && thicknessMm > 0)) return null;
  return 0.02466 * (outerDiameterMm - thicknessMm) * thicknessMm;
}

export function calcRectPipeKgPerMeter(
  sideAMm: number,
  sideBMm: number,
  thicknessMm: number
): number | null {
  if (!(sideAMm > 0 && sideBMm > 0 && thicknessMm > 0)) return null;
  if (!(sideAMm > thicknessMm && sideBMm > thicknessMm)) return null;
  return 0.0157 * (sideAMm + sideBMm - 2 * thicknessMm) * thicknessMm;
}

export function calcFlatBarKgPerMeter(widthMm: number, thicknessMm: number): number | null {
  if (!(widthMm > 0 && thicknessMm > 0)) return null;
  return widthMm * thicknessMm * 0.00785;
}

export function calcStripKgPerMeter(widthMm: number, thicknessMm: number): number | null {
  return calcFlatBarKgPerMeter(widthMm, thicknessMm);
}
