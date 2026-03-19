const FLAT_BAR_PRODUCT_TYPES = new Set(["flat_bar", "flat_hot_steel", "flat_gi_steel"]);
const ROUND_STEEL_PRODUCT_TYPES = new Set(["round_steel", "round_gi_steel"]);
const SQUARE_RECT_PIPE_PRODUCT_TYPES = new Set([
  "square_rect_pipe",
  "galvanized_square_rect_pipe",
  "strip_galvanized_square_rect_pipe",
  "zam_square_rect_pipe",
]);

function normalizeBaseSpec(spec: string) {
  return String(spec || "")
    .replace(/[×xX]/g, "*")
    .replace(/\s+/g, "")
    .trim();
}

function normalizePart(part: string) {
  return String(part || "").trim();
}

function splitSpecParts(spec: string) {
  return normalizeBaseSpec(spec).split("*").map(normalizePart).filter(Boolean);
}

function isFlatBarName(name: string) {
  const text = String(name || "").replace(/\s+/g, "");
  return /扁钢/.test(text);
}

function isRoundSteelName(name: string) {
  const text = String(name || "").replace(/\s+/g, "");
  return /圆钢/.test(text);
}

function isSquareRectPipeName(name: string) {
  const text = String(name || "").replace(/\s+/g, "");
  return /方矩管|方管|矩形管|矩形方管/.test(text);
}

export function normalizeDqzsteelRawSpec(spec: string) {
  return normalizeBaseSpec(spec);
}

export function normalizeFlatBarSpec(spec: string) {
  const normalized = normalizeBaseSpec(spec);
  const parts = splitSpecParts(normalized);
  if (parts.length <= 2) return normalized;
  const first = parts[0] || "";
  const last = parts[parts.length - 1] || "";
  return first && last ? `${first}*${last}` : normalized;
}

export function normalizeRoundSteelSpec(spec: string) {
  return normalizeBaseSpec(spec);
}

export function normalizeSquareRectPipeSpec(spec: string) {
  return normalizeBaseSpec(spec);
}

export function normalizeDqzsteelImportSpec(params: {
  spec: string;
  productType?: string | null;
  productName?: string | null;
}) {
  const productType = String(params.productType || "").trim();
  const productName = String(params.productName || "").trim();
  const normalized = normalizeBaseSpec(params.spec);

  if (!normalized) return "";

  if (FLAT_BAR_PRODUCT_TYPES.has(productType) || isFlatBarName(productName)) {
    return normalizeFlatBarSpec(normalized);
  }

  if (ROUND_STEEL_PRODUCT_TYPES.has(productType) || isRoundSteelName(productName)) {
    return normalizeRoundSteelSpec(normalized);
  }

  if (SQUARE_RECT_PIPE_PRODUCT_TYPES.has(productType) || isSquareRectPipeName(productName)) {
    return normalizeSquareRectPipeSpec(normalized);
  }

  return normalized;
}

export function isFlatBarProductType(productType?: string | null) {
  return FLAT_BAR_PRODUCT_TYPES.has(String(productType || "").trim());
}

export function isRoundSteelProductType(productType?: string | null) {
  return ROUND_STEEL_PRODUCT_TYPES.has(String(productType || "").trim());
}

export function isSquareRectPipeProductType(productType?: string | null) {
  return SQUARE_RECT_PIPE_PRODUCT_TYPES.has(String(productType || "").trim());
}
