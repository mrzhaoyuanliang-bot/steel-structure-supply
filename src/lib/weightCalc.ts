// src/lib/weightCalc.ts
"use client";

import {
  formatWeightDisplay,
  isMeterOnlySteelType,
  isPipeType,
  isProfileType,
  resolveSteelWeight,
} from "@/lib/steelWeight";

export type WeightDisplay =
  | { ok: true; mode: "kg_per_m"; value: number; label: string }
  | { ok: true; mode: "kg_per_pc"; value: number; label: string; lengthM?: number }
  | { ok: false; reason: string };

export { isMeterOnlySteelType, isPipeType, isProfileType };

export function calcKgPerMeter(productCode?: string | null, spec?: string | null) {
  return resolveSteelWeight({ productType: productCode, spec })?.kgPerMeter ?? null;
}

export function getWeightDisplayForCard(input: {
  productCode?: string | null;
  spec?: string | null;
  defaultPipeLengthM?: number;
}): WeightDisplay {
  const result = resolveSteelWeight({
    productType: input.productCode,
    spec: input.spec,
    lengthMeter: input.defaultPipeLengthM,
  });

  if (!result) return { ok: false, reason: "无法从型号解析重量" };
  if (result.source === "pending") return { ok: false, reason: result.note || "待补充" };

  if (result.displayUnit === "kg/pcs" && result.displayValue != null) {
    return {
      ok: true,
      mode: "kg_per_pc",
      value: result.displayValue,
      label: formatWeightDisplay(result).replace("kg/pcs", "kg/支"),
      lengthM: result.defaultLengthMeter,
    };
  }

  if (result.displayUnit === "kg/m" && result.displayValue != null) {
    return {
      ok: true,
      mode: "kg_per_m",
      value: result.displayValue,
      label: formatWeightDisplay(result),
    };
  }

  return { ok: false, reason: result.note || "暂无理论重量" };
}
