// src/lib/budget/calculate.ts

import type {
  BudgetInputKey,
  BudgetLineCalculation,
  BudgetPricingUnit,
  BudgetProductConfig,
  BudgetRowDraft,
  BudgetSummaryData,
} from "@/lib/budget/types";

const STEEL_FACTOR = 0.00785;

function toNumber(value: string | number | null | undefined) {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

function round(value: number, digits = 3) {
  const base = 10 ** digits;
  return Math.round(value * base) / base;
}

function formatNumberText(value: string) {
  return String(value || "")
    .trim()
    .replace(/[×xX]/g, "*");
}

export function buildBudgetSpecTextFromValues(params: {
  model: string;
  values: Partial<Record<BudgetInputKey, string>>;
  product?: BudgetProductConfig | null;
}) {
  const { model: rawModel, values, product } = params;
  const model = formatNumberText(rawModel);
  const thickness = formatNumberText(values.thickness || "");
  const width = formatNumberText(values.width || "");
  const sideA = formatNumberText(values.sideA || "");
  const sideB = formatNumberText(values.sideB || "");
  const diameter = formatNumberText(values.diameter || "");

  if (!product) return model;

  if (product.formulaKind === "strip" || product.formulaKind === "flat_bar") {
    if (width && thickness) return `${width}*${thickness}`;
  }

  if (product.formulaKind === "square_tube") {
    if (sideA && sideB && thickness) return `${sideA}*${sideB}*${thickness}`;
    if (sideA && sideB) return `${sideA}*${sideB}`;
  }

  if (product.formulaKind === "round_pipe") {
    if (diameter && thickness) return `${diameter}*${thickness}`;
    if (diameter) return diameter;
  }

  if (product.formulaKind === "round_bar") {
    if (diameter) return diameter;
  }

  if (product.formulaKind === "cz_purlin" && model && thickness) {
    return `${model}*${thickness}`;
  }

  return model;
}

export function buildBudgetSpecText(row: BudgetRowDraft, product?: BudgetProductConfig | null) {
  return buildBudgetSpecTextFromValues({
    model: row.model,
    values: row.values,
    product,
  });
}

export function calculateBudgetLine(
  row: BudgetRowDraft,
  product?: BudgetProductConfig | null
): BudgetLineCalculation {
  const quantity = toNumber(row.quantity);
  const unitPrice = toNumber(row.unitPrice);
  const lengthM = toNumber(row.values.length);
  const thickness = toNumber(row.values.thickness);
  const width = toNumber(row.values.width);
  const sideA = toNumber(row.values.sideA);
  const sideB = toNumber(row.values.sideB);
  const diameter = toNumber(row.values.diameter);
  const stripWidth = toNumber(row.values.stripWidth);

  let kgPerM: number | null = null;
  const formulaLabel = product?.formulaText || "请选择产品类型";

  if (product) {
    switch (product.formulaKind) {
      case "strip":
      case "flat_bar":
        if (width > 0 && thickness > 0) kgPerM = width * thickness * STEEL_FACTOR;
        break;
      case "square_tube":
        if (sideA > 0 && sideB > 0 && thickness > 0) {
          kgPerM =
            Math.abs(sideA - sideB) < 0.0001
              ? 4 * thickness * (sideA - thickness) * STEEL_FACTOR
              : 2 * thickness * (sideA + sideB - 2 * thickness) * STEEL_FACTOR;
        }
        break;
      case "round_pipe":
        if (diameter > 0 && thickness > 0) {
          kgPerM = Math.PI * (diameter * thickness - thickness * thickness) * STEEL_FACTOR;
        }
        break;
      case "round_bar":
        if (diameter > 0) {
          kgPerM = ((Math.PI * diameter * diameter) / 4) * STEEL_FACTOR;
        }
        break;
      case "cz_purlin":
        if (stripWidth > 0 && thickness > 0) kgPerM = stripWidth * thickness * STEEL_FACTOR;
        break;
      case "section_lookup":
        if (row.sectionWeightKgPerM && row.sectionWeightKgPerM > 0) kgPerM = row.sectionWeightKgPerM;
        break;
      default:
        kgPerM = null;
    }
  }

  const kgPerPiece = kgPerM && lengthM > 0 ? kgPerM * lengthM : null;

  let totalWeightKg = 0;
  let amount = 0;

  if (row.pricingUnit === "吨") {
    totalWeightKg = quantity * 1000;
    amount = quantity * unitPrice;
  } else if (row.pricingUnit === "米") {
    totalWeightKg = (kgPerM || 0) * quantity;
    amount = quantity * unitPrice;
  } else if (row.pricingUnit === "支") {
    totalWeightKg = (kgPerPiece || 0) * quantity;
    amount = quantity * unitPrice;
  }

  const totalWeightTon = totalWeightKg / 1000;
  const averageTonPrice = totalWeightTon > 0 && amount > 0 ? amount / totalWeightTon : null;

  return {
    specText: buildBudgetSpecText(row, product),
    formulaLabel,
    kgPerM: kgPerM ? round(kgPerM, 3) : null,
    kgPerPiece: kgPerPiece ? round(kgPerPiece, 3) : null,
    totalWeightKg: round(totalWeightKg, 3),
    totalWeightTon: round(totalWeightTon, 3),
    amount: round(amount, 2),
    averageTonPrice: averageTonPrice ? round(averageTonPrice, 2) : null,
    hasEnoughParams: !!product && (row.pricingUnit === "吨" ? quantity > 0 : totalWeightKg > 0),
  };
}

export function convertTonPriceToUnitPrice(
  tonPrice: number,
  pricingUnit: BudgetPricingUnit,
  metrics: Pick<BudgetLineCalculation, "kgPerM" | "kgPerPiece">
) {
  if (!Number.isFinite(tonPrice) || tonPrice <= 0) return null;
  if (pricingUnit === "吨") return round(tonPrice, 2);
  if (pricingUnit === "米") {
    if (!metrics.kgPerM) return null;
    return round((tonPrice * metrics.kgPerM) / 1000, 2);
  }
  if (pricingUnit === "支") {
    if (!metrics.kgPerPiece) return null;
    return round((tonPrice * metrics.kgPerPiece) / 1000, 2);
  }
  return null;
}

export function summarizeBudgetLines(lines: BudgetLineCalculation[]) {
  const totalRows = lines.filter((line) => line.hasEnoughParams || line.amount > 0).length;
  const totalWeightKg = round(lines.reduce((sum, line) => sum + line.totalWeightKg, 0), 3);
  const totalAmount = round(lines.reduce((sum, line) => sum + line.amount, 0), 2);
  const totalAmountNoTax = round(totalAmount / 1.13, 2);
  const totalWeightTon = round(totalWeightKg / 1000, 3);
  const averageTonPrice = totalWeightTon > 0 && totalAmount > 0 ? round(totalAmount / totalWeightTon, 2) : null;

  const summary: BudgetSummaryData = {
    totalRows,
    totalWeightKg,
    totalWeightTon,
    totalAmount,
    totalAmountNoTax,
    averageTonPrice,
  };

  return summary;
}
