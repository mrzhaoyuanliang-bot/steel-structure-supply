// src/lib/weightCatalog.ts

import { getCatalogItem, isBasePriceProduct, resolveProductCode } from "@/lib/productCatalog";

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
 * - 型钢类：/weights/weight-steel-section?productType=...&q=...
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
    qs.unshift("mode=pipe");
    return `/weights/universal?${qs.join("&")}`;
  }

  if (flow === "profile") {
    const profileQs = [`productType=${encodeQ(code)}`];
    if (spec) profileQs.push(`q=${encodeQ(spec)}`);

    const kind = pickProfileKind(code);
    if (kind) profileQs.push(`kind=${encodeQ(kind)}`);
    return `/weights/weight-steel-section?${profileQs.join("&")}`;
  }

  return `/weights/universal?${qs.join("&")}`;
}
