const ROUND_STEEL_TYPES = new Set(["round_steel", "round_gi_steel"]);
const MODEL_THICKNESS_TYPES = new Set(["c_steel", "z_steel"]);

function cleanText(value: unknown): string {
  const text = String(value ?? "").trim();
  if (!text) return "";

  const normalized = text.toLowerCase();
  if (
    normalized === "-" ||
    normalized === "—" ||
    normalized === "null" ||
    normalized === "undefined"
  ) {
    return "";
  }

  return text;
}

function normalizeSpecSeparators(value: string): string {
  return value
    .replace(/[xX＊*]/g, "×")
    .replace(/\s*×\s*/g, "×")
    .trim();
}

function sameNumericText(a: string, b: string): boolean {
  const na = Number(a.trim());
  const nb = Number(b.trim());
  if (!Number.isFinite(na) || !Number.isFinite(nb)) return false;
  return Math.abs(na - nb) < 1e-9;
}

export function isRoundSteelPriceType(productType: unknown): boolean {
  return ROUND_STEEL_TYPES.has(cleanText(productType));
}

export function isModelThicknessPriceType(productType: unknown): boolean {
  return MODEL_THICKNESS_TYPES.has(cleanText(productType));
}

export function shouldMergeThicknessIntoSpec(productType: unknown, thickness: unknown): boolean {
  if (!cleanText(thickness)) return false;
  if (isRoundSteelPriceType(productType)) return false;
  return true;
}

export function shouldShowSeparateThicknessColumn(
  productType: unknown,
  thickness: unknown
): boolean {
  const thicknessText = cleanText(thickness);
  if (!thicknessText) return false;
  if (isRoundSteelPriceType(productType)) return false;
  return !shouldMergeThicknessIntoSpec(productType, thicknessText);
}

export function renderPriceSpecWithThickness({
  productType,
  spec,
  thickness,
  fallback = "—",
}: {
  productType?: unknown;
  spec?: unknown;
  thickness?: unknown;
  fallback?: string;
}): string {
  const specText = cleanText(spec);
  const thicknessText = cleanText(thickness);
  const normalizedSpec = specText ? normalizeSpecSeparators(specText) : "";

  if (!shouldMergeThicknessIntoSpec(productType, thicknessText)) {
    return normalizedSpec || fallback;
  }

  if (!normalizedSpec) return thicknessText || fallback;

  const parts = normalizedSpec
    .split("×")
    .map((part) => part.trim())
    .filter(Boolean);
  const last = parts[parts.length - 1] || "";

  if (last && (last === thicknessText || sameNumericText(last, thicknessText))) {
    return normalizedSpec;
  }

  return `${normalizedSpec}×${thicknessText}`;
}
