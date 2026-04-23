// src/lib/measurement-mode.ts

import { isPipeType, isProfileType } from "@/lib/steelWeight";

export type MeasurementMode = "PIECE_SPLIT" | "CASE_AND_WEIGHT" | "WEIGHT_ONLY";

type MeasurementModeInput = {
  measurementMode?: string | null;
  productType?: string | null;
  productName?: string | null;
};

function normalizeMode(value?: string | null): MeasurementMode | null {
  const mode = String(value || "")
    .trim()
    .toUpperCase();
  if (mode === "PIECE_SPLIT" || mode === "CASE_AND_WEIGHT" || mode === "WEIGHT_ONLY") {
    return mode;
  }
  return null;
}

function resolveModeByProductType(productType?: string | null): MeasurementMode | null {
  const pt = String(productType || "")
    .trim()
    .toLowerCase();
  if (!pt) return null;

  if (pt.includes("strip") || pt.includes("coil")) {
    return "CASE_AND_WEIGHT";
  }

  if (pt.includes("sheet") || pt.includes("plate")) {
    return "WEIGHT_ONLY";
  }

  if (isPipeType(pt) || isProfileType(pt) || pt.includes("pipe") || pt.includes("tube")) {
    return "PIECE_SPLIT";
  }

  return null;
}

function resolveModeByNameFallback(productName?: string | null): MeasurementMode | null {
  const name = String(productName || "").trim();
  if (!name) return null;

  // Fallback only. 正式规则应优先走 measurementMode / productType。
  if (name.includes("带钢") || name.includes("卷")) {
    return "CASE_AND_WEIGHT";
  }

  if (name.includes("板")) {
    return "WEIGHT_ONLY";
  }

  if (
    name.includes("管") ||
    name.includes("方矩") ||
    name.includes("角钢") ||
    name.includes("槽钢") ||
    name.includes("工字钢") ||
    name.includes("H型钢")
  ) {
    return "PIECE_SPLIT";
  }

  return null;
}

export function getMeasurementMode(input?: MeasurementModeInput | null): MeasurementMode {
  const explicitMode = normalizeMode(input?.measurementMode);
  if (explicitMode) return explicitMode;

  const productTypeMode = resolveModeByProductType(input?.productType);
  if (productTypeMode) return productTypeMode;

  return resolveModeByNameFallback(input?.productName) || "PIECE_SPLIT";
}

export function isPieceSplitMode(input?: MeasurementModeInput | null) {
  return getMeasurementMode(input) === "PIECE_SPLIT";
}

export function isCaseAndWeightMode(input?: MeasurementModeInput | null) {
  return getMeasurementMode(input) === "CASE_AND_WEIGHT";
}

export function isWeightOnlyMode(input?: MeasurementModeInput | null) {
  return getMeasurementMode(input) === "WEIGHT_ONLY";
}

export function isPieceSplitItem(input?: MeasurementModeInput | null) {
  return isPieceSplitMode(input);
}

export function isCaseAndWeightItem(input?: MeasurementModeInput | null) {
  return isCaseAndWeightMode(input);
}

export function isWeightOnlyItem(input?: MeasurementModeInput | null) {
  return isWeightOnlyMode(input);
}
