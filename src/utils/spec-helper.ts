export function normalizeSearchSpec(input: string | null | undefined): string {
  return String(input || "")
    .trim()
    .replace(/[×xX＊]/g, "*")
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

export function buildSearchSpecAliases(params: {
  spec?: string | null;
  thickness?: string | number | null;
  parseStrategy?: string | null;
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
