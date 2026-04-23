import { PRODUCT_CATALOG_MAP, resolveProductCode } from "@/lib/productCatalog";
import {
  isFlatBarProductType,
  isRoundSteelProductType,
  normalizeDqzsteelImportSpec,
} from "@/lib/importers/dqzsteelSpec";

const IMPORT_SUPPORTED_CODES = new Set([
  "galvanized_square_rect_pipe",
  "strip_galvanized_square_rect_pipe",
  "square_rect_pipe",
  "zam_square_rect_pipe",
  "pipe_black",
  "pipe_gi",
  "strip_galvanized_round_pipe",
  "zam_round_pipe",
  "spiral_weld_pipe",
  "angle_steel",
  "angle_steel_gi",
  "u_steel",
  "u_steel_gi",
  "h_steel",
  "i_beam",
  "i_beam_gi",
  "flat_bar",
  "flat_hot_steel",
  "flat_gi_steel",
  "round_steel",
  "round_gi_steel",
]);

// 明确覆盖：先走手工映射，再走 catalog 智能匹配
export const dqzsteelProductMap: Record<string, string> = {
  镀锌钢管: "pipe_gi",
  镀锌带圆管: "strip_galvanized_round_pipe",
  镀锌方管: "galvanized_square_rect_pipe",
  镀锌矩形管: "galvanized_square_rect_pipe",
  镀锌矩形方管: "galvanized_square_rect_pipe",
  镀锌方矩管: "galvanized_square_rect_pipe",
  镀锌带方矩管: "strip_galvanized_square_rect_pipe",
  方管: "square_rect_pipe",
  方矩管: "square_rect_pipe",
  矩形管: "square_rect_pipe",
  矩形方管: "square_rect_pipe",
  锌铝镁圆管: "zam_round_pipe",
  锌铝镁方矩管: "zam_square_rect_pipe",
  焊接钢管: "pipe_black",
  角钢: "angle_steel",
  镀锌角钢: "angle_steel_gi",
  槽钢: "u_steel",
  镀锌槽钢: "u_steel_gi",
  H型钢: "h_steel",
  H型钢材: "h_steel",
  工字钢: "i_beam",
  镀锌工字钢: "i_beam_gi",
  扁钢: "flat_bar",
  热轧扁钢: "flat_hot_steel",
  镀锌扁钢: "flat_gi_steel",
  圆钢: "round_steel",
  热轧圆钢: "round_steel",
  镀锌圆钢: "round_gi_steel",
};

function normalizeName(input: string) {
  return input
    .trim()
    .replace(/[（）]/g, "")
    .replace(/\s+/g, "")
    .replace(/钢管/g, "管")
    .replace(/焊接管/g, "焊管")
    .replace(/方矩管/g, "方矩管");
}

export function resolveDqzsteelProductCode(dqzProductName: string): string | null {
  const raw = (dqzProductName || "").trim();
  if (!raw) return null;

  const manual = dqzsteelProductMap[raw];
  if (manual && IMPORT_SUPPORTED_CODES.has(manual)) return manual;

  const normalized = normalizeName(raw);
  const normalizedManual = dqzsteelProductMap[normalized];
  if (normalizedManual && IMPORT_SUPPORTED_CODES.has(normalizedManual)) return normalizedManual;

  const byCatalog = resolveProductCode(raw) || resolveProductCode(normalized);
  if (byCatalog && IMPORT_SUPPORTED_CODES.has(byCatalog)) return byCatalog;

  // 最后兜底：按 catalog label/alias 的包含关系匹配（与下拉品类保持一致）
  for (const code of IMPORT_SUPPORTED_CODES) {
    const item = PRODUCT_CATALOG_MAP[code];
    if (!item) continue;
    const label = normalizeName(item.label || "");
    if (label && normalized.includes(label)) return code;
    if (Array.isArray(item.alias)) {
      const hit = item.alias.some((a) => {
        const n = normalizeName(a || "");
        return n && normalized.includes(n);
      });
      if (hit) return code;
    }
  }

  return null;
}

function parseSpecSides(spec: string): [number, number] | null {
  const parts = (spec || "")
    .replace(/[×xX]/g, "*")
    .split("*")
    .map((s) => Number(String(s || "").trim()))
    .filter((n) => Number.isFinite(n));
  if (parts.length < 2) return null;
  return [parts[0], parts[1]];
}

export function resolveDqzsteelProductCodeWithSpec(
  dqzProductName: string,
  spec: string
): string | null {
  const name = (dqzProductName || "").trim();
  const normalized = normalizeName(name);
  const directCode = resolveDqzsteelProductCode(dqzProductName);
  const normalizedSpec = normalizeDqzsteelImportSpec({
    spec,
    productName: name,
    productType: directCode,
  });

  if (directCode && (isFlatBarProductType(directCode) || isRoundSteelProductType(directCode))) {
    return directCode;
  }

  if (
    name.includes("方矩管") ||
    normalized.includes("方矩管") ||
    name.includes("方管") ||
    name.includes("矩形") ||
    normalized.includes("方管") ||
    normalized.includes("矩形")
  ) {
    const sides = parseSpecSides(normalizedSpec);
    if (!sides) return resolveDqzsteelProductCode(dqzProductName);
    if (name.includes("锌铝镁") || normalized.includes("锌铝镁")) {
      return "zam_square_rect_pipe";
    }
    if (name.includes("镀锌带") || normalized.includes("镀锌带")) {
      return "strip_galvanized_square_rect_pipe";
    }
    if (name.includes("镀锌") || normalized.includes("镀锌")) {
      return "galvanized_square_rect_pipe";
    }
    return "square_rect_pipe";
  }

  return directCode;
}
