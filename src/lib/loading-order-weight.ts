// src/lib/loading-order-weight.ts

type QuantityInput = {
  quantityTon?: number | null;
  quantityCase?: number | null;
  quantityPiece?: number | null;
  packCountPerUnit?: string | null;
  weightPerPieceKg?: number | null;
};

function toPositiveNumber(value: unknown) {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function roundWeight(value: number) {
  return Math.round(value * 1000) / 1000;
}

export function parsePiecesPerCase(packCountPerUnit?: string | null) {
  const text = String(packCountPerUnit || "").trim();
  if (!text) return null;

  const match = text.match(/(\d+(?:\.\d+)?)\s*支\s*\/\s*件/);
  if (!match) return null;

  return toPositiveNumber(match[1]);
}

export function calculateLoadingOrderItemWeight(input: QuantityInput) {
  const quantityTon = toPositiveNumber(input.quantityTon);
  const quantityCase = toPositiveNumber(input.quantityCase);
  const quantityPiece = toPositiveNumber(input.quantityPiece);
  const weightPerPieceKg = toPositiveNumber(input.weightPerPieceKg);
  const piecesPerCase = parsePiecesPerCase(input.packCountPerUnit);

  if (quantityTon != null) {
    const lineWeightKg = roundWeight(quantityTon * 1000);
    return {
      weightPerPieceKg,
      lineWeightKg,
      lineWeightTon: roundWeight(quantityTon),
    };
  }

  if (quantityPiece != null && weightPerPieceKg != null) {
    const lineWeightKg = roundWeight(quantityPiece * weightPerPieceKg);
    return {
      weightPerPieceKg,
      lineWeightKg,
      lineWeightTon: roundWeight(lineWeightKg / 1000),
    };
  }

  if (quantityCase != null && piecesPerCase != null && weightPerPieceKg != null) {
    const lineWeightKg = roundWeight(quantityCase * piecesPerCase * weightPerPieceKg);
    return {
      weightPerPieceKg,
      lineWeightKg,
      lineWeightTon: roundWeight(lineWeightKg / 1000),
    };
  }

  return {
    weightPerPieceKg,
    lineWeightKg: null,
    lineWeightTon: null,
  };
}

export function calculateLoadingOrderTotals(
  items: Array<{ lineWeightKg?: number | null; lineWeightTon?: number | null }>
) {
  const totalWeightKg = roundWeight(
    items.reduce((sum, item) => sum + (toPositiveNumber(item.lineWeightKg) || 0), 0)
  );
  const totalWeightTon = roundWeight(
    items.reduce(
      (sum, item) =>
        sum +
        (toPositiveNumber(item.lineWeightTon) ||
          ((toPositiveNumber(item.lineWeightKg) || 0) > 0
            ? (toPositiveNumber(item.lineWeightKg) || 0) / 1000
            : 0)),
      0
    )
  );

  return {
    totalWeightKg: totalWeightKg > 0 ? totalWeightKg : null,
    totalWeightTon: totalWeightTon > 0 ? totalWeightTon : null,
  };
}
