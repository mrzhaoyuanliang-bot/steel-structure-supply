// src/lib/weightCatalog.ts

import { getCatalogItem, isBasePriceProduct, resolveProductCode } from "@/lib/productCatalog";
import { ROUND_PIPE_ALIAS_TO_DIAMETER } from "@/lib/steelWeightCatalog";

type BuildWeightHrefInput = {
  // 兼容：你现在右侧传的是 productType，但我们也支持 productCode
  productCode?: string | null;
  productType?: string | null;

  // 规格（展示型号），例如：355*2.5
  spec?: string | null;

  // 材质，例如：Q235
  mat?: string | null;

  // 长度（米），用于管类/支重；带钢不强制
  lenM?: number | string | null;

  // 未来：如果你要支持 pipe 默认长度，也可继续扩展
  defaultPipeLengthM?: number;
};

function safeStr(v: unknown) {
  return String(v ?? "").trim();
}

function encodeQ(v: string) {
  return encodeURIComponent(v);
}

function normalizePipeSpec(input: string) {
  return String(input || "")
    .trim()
    .replace(/[ΦφØ]/g, "")
    .replace(/[×xX]/g, "*")
    .replace(/吋/g, "寸")
    .replace(/寸半/g, "1.5寸")
    .replace(/寸2/g, "1.2寸")
    .replace(/寸5/g, "1.5寸")
    .replace(/\s+/g, "");
}

function normalizeProfileSpec(input: string) {
  return String(input || "")
    .trim()
    .replace(/[＃]/g, "#")
    .replace(/[×xX]/g, "*")
    .replace(/#\*/g, "#")
    .replace(/\s+/g, "");
}

function parsePipeNumbers(input: string) {
  return (normalizePipeSpec(input).match(/\d+(?:\.\d+)?/g) || [])
    .map(Number)
    .filter((n) => Number.isFinite(n) && n > 0);
}

function getRoundPipeDiameterFromSpec(spec: string) {
  const normalized = normalizePipeSpec(spec);
  if (!normalized) return null;
  const head = normalized.split("*").filter(Boolean)[0] || normalized;
  if (ROUND_PIPE_ALIAS_TO_DIAMETER[head]) return ROUND_PIPE_ALIAS_TO_DIAMETER[head];
  const direct = Number(head);
  if (Number.isFinite(direct) && direct > 0) return direct;
  const fallback = head.match(/\d+(?:\.\d+)?/);
  return fallback ? Number(fallback[0]) : null;
}

function parseRoundPipeSpec(spec: string) {
  const normalized = normalizePipeSpec(spec);
  const numbers = parsePipeNumbers(normalized);
  const outerDiameterMm = getRoundPipeDiameterFromSpec(normalized);
  const thicknessMm = numbers.length >= 2 ? numbers[numbers.length - 1] : null;
  return { outerDiameterMm, thicknessMm };
}

function parseRectPipeSpec(spec: string) {
  const numbers = parsePipeNumbers(spec);
  return {
    sideAMm: numbers[0] ?? null,
    sideBMm: numbers[1] ?? numbers[0] ?? null,
    thicknessMm: numbers[2] ?? null,
  };
}

function isRectPipeCode(code: string) {
  return (
    code === "square_rect_pipe" ||
    code === "galvanized_square_rect_pipe" ||
    code === "strip_galvanized_square_rect_pipe" ||
    code === "zam_square_rect_pipe"
  );
}

function isRoundPipeCode(code: string) {
  return (
    code === "pipe_black" ||
    code === "pipe_gi" ||
    code === "strip_galvanized_round_pipe" ||
    code === "zam_round_pipe" ||
    code === "spiral_weld_pipe"
  );
}

function isBarSteelCode(code: string) {
  return (
    code === "flat_bar" ||
    code === "flat_hot_steel" ||
    code === "flat_gi_steel" ||
    code === "round_steel" ||
    code === "round_gi_steel"
  );
}

function pickProfileKind(code: string) {
  if (code === "angle_steel" || code === "angle_steel_gi") return "angle";
  if (
    code === "u_steel" ||
    code === "u_steel_gi" ||
    code === "channel_steel" ||
    code === "channel_gi_steel"
  ) {
    return "channel";
  }
  if (code === "i_beam" || code === "i_beam_gi" || code === "i_steel" || code === "i_steel_gi") {
    return "i";
  }
  if (code === "h_steel" || code === "h_beam") return "h";
  return "";
}

function getWeightFlow(code: string): "base" | "pipe" | "profile" | "other" {
  if (!code) return "other";
  if (isBarSteelCode(code)) return "base";
  if (isBasePriceProduct(code)) return "base";

  const item = getCatalogItem(code);
  if (item?.category === "管材") return "pipe";
  if (item?.category === "型钢") return "profile";
  return "other";
}

/**
 * ✅ 生成重量计算内链：
 * - 基础价格类：/weights/universal?mode=base&code=...&spec=...
 * - 管类：/weights/universal?mode=pipe&code=...&spec=...&len=...
 * - 型钢类：/weights/universal?mode=section&productType=...&q=...
 */
export function buildWeightHref(input: BuildWeightHrefInput) {
  const rawCode = safeStr(input.productCode || input.productType);
  const code = resolveProductCode(rawCode) || rawCode;
  if (!code) return "/weights";

  const flow = getWeightFlow(code);
  const spec = safeStr(input.spec);
  const mat = safeStr(input.mat);
  const len = safeStr(input.lenM ?? input.defaultPipeLengthM);

  const qs: string[] = [];
  qs.push(`code=${encodeQ(code)}`);

  if (spec) qs.push(`spec=${encodeQ(spec)}`);
  if (mat) qs.push(`mat=${encodeQ(mat)}`);
  if (len) qs.push(`len=${encodeQ(len)}`);

  if (flow === "base") {
    qs.unshift("mode=base");
    return `/weights/universal?${qs.join("&")}`;
  }

  if (flow === "pipe") {
    if (spec && isRoundPipeCode(code)) {
      const { outerDiameterMm, thicknessMm } = parseRoundPipeSpec(spec);
      if (outerDiameterMm != null) qs.push(`od=${encodeQ(String(outerDiameterMm))}`);
      if (thicknessMm != null) qs.push(`t=${encodeQ(String(thicknessMm))}`);
    }

    if (spec && isRectPipeCode(code)) {
      const { sideAMm, sideBMm, thicknessMm } = parseRectPipeSpec(spec);
      if (sideAMm != null) qs.push(`a=${encodeQ(String(sideAMm))}`);
      if (sideBMm != null) qs.push(`b=${encodeQ(String(sideBMm))}`);
      if (thicknessMm != null) qs.push(`c=${encodeQ(String(thicknessMm))}`);
    }

    qs.unshift("mode=pipe");
    return `/weights/universal?${qs.join("&")}`;
  }

  if (flow === "profile") {
    const normalizedProfileSpec = normalizeProfileSpec(spec);
    const profileQs = ["mode=section", `productType=${encodeQ(code)}`];
    if (normalizedProfileSpec) profileQs.push(`q=${encodeQ(normalizedProfileSpec)}`);

    const kind = pickProfileKind(code);
    if (kind) profileQs.push(`kind=${encodeQ(kind)}`);
    return `/weights/universal?${profileQs.join("&")}`;
  }

  return `/weights/universal?${qs.join("&")}`;
}
