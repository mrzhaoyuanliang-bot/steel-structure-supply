// src/lib/seo/productSlug.ts
type ProductSlugSeed = {
  name?: string | null;
  category?: string | null;
  spec?: string | null;
  material?: string | null;
  standard?: string | null;
  productType?: string | null;
};

const PRODUCT_TYPE_MAP: Array<[string, string]> = [
  ["strip_hot", "hot-rolled-steel-strip"],
  ["strip_galvanized", "galvanized-steel-strip"],
  ["coil_galvanized", "galvanized-steel-coil"],
  ["coil_color", "color-coated-steel-coil"],
  ["c_steel", "c-steel"],
  ["z_steel", "z-steel"],
  ["i_beam", "i-beam"],
  ["i_beam_gi", "galvanized-i-beam"],
  ["flat_bar", "flat-bar"],
  ["flat_hot_steel", "hot-rolled-flat-bar"],
  ["flat_gi_steel", "galvanized-flat-bar"],
  ["round_steel", "round-bar"],
  ["round_gi_steel", "galvanized-round-bar"],
];

const CN_MAP: Array<[string, string]> = [
  ["热轧带钢", "hot-rolled-steel-strip"],
  ["镀锌带钢", "galvanized-steel-strip"],
  ["镀锌卷板", "galvanized-steel-coil"],
  ["镀锌卷", "galvanized-steel-coil"],
  ["彩涂卷", "color-coated-steel-coil"],
  ["彩钢卷", "color-coated-steel-coil"],
  ["c型钢", "c-steel"],
  ["c 型钢", "c-steel"],
  ["z型钢", "z-steel"],
  ["z 型钢", "z-steel"],
  ["工字钢", "i-beam"],
  ["镀锌工字钢", "galvanized-i-beam"],
  ["i型钢", "i-beam"],
  ["扁钢", "flat-bar"],
  ["热轧扁钢", "flat-bar"],
  ["镀锌扁钢", "galvanized-flat-bar"],
  ["圆钢", "round-bar"],
  ["热轧圆钢", "round-bar"],
  ["镀锌圆钢", "galvanized-round-bar"],
  ["方管", "square-pipe"],
  ["镀锌方管", "galvanized-square-pipe"],
  ["矩形管", "rectangular-pipe"],
  ["钢卷", "steel-coil"],
  ["钢带", "steel-strip"],
  ["钢管", "steel-pipe"],
  ["镀锌", "galvanized"],
  ["热轧", "hot-rolled"],
];

export function sanitizeSlug(input: string): string {
  return String(input || "")
    .toLowerCase()
    .replace(/[×*]/g, "x")
    .replace(/[_\s]+/g, "-")
    .replace(/[^a-z0-9.-]/g, "-")
    .replace(/\.(?=\d)/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function normalizeSpec(spec?: string | null): string {
  const raw = String(spec || "")
    .trim()
    .toLowerCase();
  if (!raw) return "";
  return sanitizeSlug(raw.replace(/\s+/g, ""));
}

function detectProductPhrase(seed: ProductSlugSeed): string {
  const productType = String(seed.productType || "").toLowerCase();
  for (const [k, v] of PRODUCT_TYPE_MAP) {
    if (productType.includes(k)) return v;
  }

  const haystack =
    `${String(seed.name || "")} ${String(seed.category || "")} ${String(seed.material || "")} ` +
    `${String(seed.standard || "")}`.toLowerCase();
  for (const [k, v] of CN_MAP) {
    if (haystack.includes(k.toLowerCase())) return v;
  }

  return "steel-product";
}

function extractEnglishTokens(seed: ProductSlugSeed): string[] {
  const source =
    `${String(seed.name || "")} ${String(seed.category || "")} ${String(seed.material || "")} ` +
    `${String(seed.standard || "")} ${String(seed.productType || "")}`.toLowerCase();

  const codeMatches = source.match(/\b[a-z]*\d+[a-z0-9-]*\b/g) || [];
  const wordMatches = source.match(/\b[a-z]{3,}\b/g) || [];
  const candidates = [...codeMatches, ...wordMatches]
    .map((token) => sanitizeSlug(token))
    .filter((token) => token && token !== "steel" && token !== "product");
  return Array.from(new Set(candidates)).slice(0, 3);
}

export function buildProductSlugBase(seed: ProductSlugSeed): string {
  const phrase = detectProductPhrase(seed);
  const spec = normalizeSpec(seed.spec);
  const englishTokens = extractEnglishTokens(seed);
  const withPhrase = englishTokens.includes(phrase) ? englishTokens : [...englishTokens, phrase];
  const parts = spec ? [...withPhrase, spec] : withPhrase;
  const slug = sanitizeSlug(parts.join("-"));
  return slug || "steel-product";
}

export function withNumericSuffix(base: string, seq: number): string {
  const safeBase = sanitizeSlug(base) || "steel-product";
  if (seq <= 0) return safeBase;
  return `${safeBase}-${String(seq).padStart(3, "0")}`;
}

export async function ensureUniqueProductSlug(
  base: string,
  exists: (slug: string) => Promise<boolean>
): Promise<string> {
  let seq = 0;
  while (seq < 10000) {
    const candidate = withNumericSuffix(base, seq);
    if (!(await exists(candidate))) return candidate;
    seq += 1;
  }
  throw new Error(`无法分配唯一产品 slug: ${base}`);
}
