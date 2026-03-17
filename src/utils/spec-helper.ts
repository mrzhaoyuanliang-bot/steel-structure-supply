export function normalizeSearchSpec(input: string | null | undefined): string {
  return String(input || "")
    .trim()
    .replace(/[×xX＊]/g, "*")
    .replace(/吋/g, "寸")
    .replace(/寸半/g, "1.5寸")
    .replace(/寸2/g, "1.2寸")
    .replace(/寸5/g, "1.5寸")
    .replace(/\s+/g, "");
}

function canonicalNumberish(part: string): string {
  const text = String(part || "").trim();
  if (!text) return "";
  const n = Number(text);
  return Number.isFinite(n) ? String(n) : text;
}

export function supportsFirstTwoSwap(parseStrategy?: string | null): boolean {
  return (
    parseStrategy === "AB_C" ||
    parseStrategy === "ABC_T" ||
    parseStrategy === "MODEL_THICKNESS"
  );
}

const ROUND_PIPE_ALIAS_MAP: Array<{ inch: string; diameters: string[] }> = [
  { inch: "1寸", diameters: ["32", "33.7"] },
  { inch: "1.2寸", diameters: ["38", "42", "42.4"] },
  { inch: "1.5寸", diameters: ["48", "48.3"] },
  { inch: "2寸", diameters: ["60", "60.3"] },
  { inch: "2.5寸", diameters: ["76", "76.1"] },
  { inch: "3寸", diameters: ["89", "88.9"] },
  { inch: "4寸", diameters: ["102", "108", "114", "114.3"] },
  { inch: "5寸", diameters: ["133", "140"] },
  { inch: "6寸", diameters: ["159", "165"] },
];

const ROUND_PIPE_PRODUCT_CODES = new Set([
  "pipe_black",
  "pipe_gi",
  "strip_galvanized_round_pipe",
  "zam_round_pipe",
  "spiral_weld_pipe",
]);

export function isRoundPipeSearchProduct(productType?: string | null): boolean {
  const code = String(productType || "").trim();
  return !!code && ROUND_PIPE_PRODUCT_CODES.has(code);
}

export function getRoundPipeSpecAliases(spec?: string | null): string[] {
  const normalized = normalizeSearchSpec(spec);
  if (!normalized) return [];

  const out = new Set<string>([normalized]);
  for (const entry of ROUND_PIPE_ALIAS_MAP) {
    const inch = normalizeSearchSpec(entry.inch);
    const diameters = entry.diameters.map((item) => normalizeSearchSpec(item)).filter(Boolean);
    if (normalized === inch || diameters.includes(normalized)) {
      out.add(inch);
      diameters.forEach((item) => out.add(item));
    }
  }
  return Array.from(out);
}

export function buildSearchSpecAliases(params: {
  spec?: string | null;
  thickness?: string | number | null;
  parseStrategy?: string | null;
  productType?: string | null;
}): string[] {
  const spec = normalizeSearchSpec(params.spec);
  const thickness = canonicalNumberish(String(params.thickness ?? "").trim());
  const out = new Set<string>();

  const addAlias = (value: string) => {
    const normalized = normalizeSearchSpec(value);
    if (!normalized) return;
    out.add(normalized);
  };

  addAlias(spec);
  if (spec && thickness) addAlias(`${spec}*${thickness}`);

  if (isRoundPipeSearchProduct(params.productType)) {
    for (const alias of getRoundPipeSpecAliases(spec)) {
      addAlias(alias);
      if (alias && thickness) addAlias(`${alias}*${thickness}`);
    }
  }

  const parts = spec.split("*").filter(Boolean).map(canonicalNumberish);
  if (parts.length >= 2 && supportsFirstTwoSwap(params.parseStrategy)) {
    const first = parts[0] || "";
    const second = parts[1] || "";
    if (first && second && first !== second) {
      const swapped = [second, first, ...parts.slice(2)].join("*");
      addAlias(swapped);
      if (thickness) addAlias(`${swapped}*${thickness}`);
    }
  }

  return Array.from(out);
}

/**
 * 智能处理钢材规格，支持镜像翻转 (例如 "335*2.5" <-> "2.5*335")
 * 确保 SEO 和 调价系统 都能识别不同写法
 */
export function getSpecVariants(spec: string | null | undefined): string[] {
  const cleanSpec = normalizeSearchSpec(spec);
  if (!cleanSpec) return [];

  const variants = new Set<string>([cleanSpec]);
  if (cleanSpec.includes("*")) {
    const parts = cleanSpec.split("*");
    if (parts.length === 2) {
      const reversed = `${parts[1].trim()}*${parts[0].trim()}`;
      if (reversed !== cleanSpec) variants.add(reversed);
    }
  }

  return Array.from(variants);
}
