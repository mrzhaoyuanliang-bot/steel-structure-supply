// src/lib/weightCalc.ts
"use client";

// ✅ 钢材理论重量：默认密度 7.85 g/cm³
// - 面积(mm²) * 0.00785 => kg/m
// - 管类卡片默认显示 6m/支（kg/pc）

import { getCatalogItem } from "@/lib/productCatalog";

const K = 0.00785; // mm² -> kg/m

export type WeightDisplay =
  | { ok: true; mode: "kg_per_m"; value: number; label: string }
  | { ok: true; mode: "kg_per_pc"; value: number; label: string; lengthM: number }
  | { ok: false; reason: string };

function normSpec(s: string) {
  return String(s || "")
    .replace(/[ΦφØ]/g, "")
    .replace(/×/g, "*")
    .replace(/\s+/g, "")
    .trim();
}

function numsFromSpec(spec: string) {
  const s = normSpec(spec);
  const m = s.match(/(\d+(\.\d+)?)/g);
  return (m || []).map(Number).filter((n) => Number.isFinite(n));
}

function normalizeSizeKey(input: string) {
  // 统一 size key：把 100×50×20 / 100*50*20 / 100＊50＊20 之类都归一
  return normSpec(input).replace(/[*]+/g, "*").replace(/^\*/g, "").replace(/\*$/g, "");
}

function looksLikeThickness(n: number) {
  // C/Z 厚度通常在 1.0~6.0（也可能到 10）
  return n > 0 && n <= 20;
}

/**
 * 从 "100*50*20*2.5" 拆出：
 * - model = "100*50*20"
 * - thk = 2.5
 */
function parseModelAndThicknessForCZ(specRaw: string): { model: string; thk: number } | null {
  const spec = normalizeSizeKey(specRaw);
  const ns = numsFromSpec(spec);
  if (ns.length < 2) return null;

  // 优先：最后一位像厚度 => 作为 thk
  const last = ns[ns.length - 1];
  if (!looksLikeThickness(last)) return null;

  // 型号部分：通常前三段（100*50*20）
  // 如果用户输入更多段（极少），也只取前 3 段做型号匹配
  const modelNums = ns.slice(0, ns.length - 1);
  if (modelNums.length < 3) {
    // 如果用户只给了两段（不常见），也尽量拼出来
    const model2 = modelNums.map((x) => String(x)).join("*");
    return { model: normalizeSizeKey(model2), thk: last };
  }

  const model = normalizeSizeKey(
    modelNums
      .slice(0, 3)
      .map((x) => String(x))
      .join("*")
  );
  return { model, thk: last };
}

/** ✅ 统一：项目用 productCatalog.ts 的 code */
export function isPipeType(productCode?: string | null) {
  const pt = String(productCode || "").trim();
  if (!pt) return false;

  // 圆管：pipe_black / pipe_gi / spiral_weld_pipe 等
  if (pt.startsWith("pipe_") || pt.includes("pipe")) return true;

  // 方矩管：square_rect_pipe / galvanized_square_rect_pipe / 新增镀锌带 / 锌铝镁
  if (
    pt === "square_rect_pipe" ||
    pt === "galvanized_square_rect_pipe" ||
    pt === "strip_galvanized_square_rect_pipe" ||
    pt === "zam_square_rect_pipe"
  ) {
    return true;
  }

  return false;
}

export function isCoilOrStripType(productCode?: string | null) {
  const pt = String(productCode || "").trim();
  if (!pt) return false;

  // 板带/卷：strip_hot / strip_galvanized / coil_galvanized / coil_color ...
  return (
    pt.includes("strip") || pt.includes("coil") || pt.includes("sheet") || pt.includes("plate")
  );
}

export function isProfileType(productCode?: string | null) {
  const pt = String(productCode || "").trim();
  if (!pt) return false;
  const item = getCatalogItem(pt);
  return item?.category === "型钢";
}

export function isMeterOnlySteelType(productCode?: string | null) {
  const pt = String(productCode || "").trim();
  return pt === "round_steel" || pt === "round_gi_steel";
}

/** ✅ C/Z：从产品词典拿“展开宽 stripWidth”，不允许任何兜底推导 */
function getCZStripWidthFromCatalog(productCode: string, model: string): number | null {
  const it = getCatalogItem(productCode);
  if (!it) return null;

  const key = normalizeSizeKey(model);

  // 1) 优先 specList 映射（你现在已经在 productCatalog 里做了）
  if (Array.isArray(it.specList) && it.specList.length) {
    const hit = it.specList.find((x) => normalizeSizeKey(String(x.size || "")) === key);
    const sw = (hit as { stripWidth?: number | null }).stripWidth;
    if (typeof sw === "number" && Number.isFinite(sw) && sw > 0) return sw;
  }

  // 2) 次选：modelList + widthList 同步索引（如果你未来这么组织）
  if (Array.isArray(it.modelList) && Array.isArray(it.widthList)) {
    const idx = it.modelList.findIndex((m) => normalizeSizeKey(String(m)) === key);
    if (idx >= 0) {
      const sw = it.widthList[idx];
      if (typeof sw === "number" && Number.isFinite(sw) && sw > 0) return sw;
    }
  }

  return null;
}

/** ✅ 计算米重（kg/m），无法解析则返回 null */
export function calcKgPerMeter(productCode?: string | null, spec?: string | null) {
  const pt = String(productCode || "").trim();
  const raw = String(spec || "").trim();
  const ns = numsFromSpec(raw);
  if (!pt || ns.length === 0) return null;

  // 板带/卷/扁钢：宽*厚（自动识别厚更小）
  if (
    isCoilOrStripType(pt) ||
    pt === "flat_bar" ||
    pt === "flat_hot_steel" ||
    pt === "flat_gi_steel"
  ) {
    if (ns.length < 2) return null;
    const a = ns[0],
      b = ns[1];
    const t = Math.min(a, b);
    const w = Math.max(a, b);
    return w * t * K;
  }

  // ✅ C/Z：只允许 “型号(100*50*20) + 厚度(2.5)” => 用词典 stripWidth * t
  // ❌ 禁止：用边相加算展开宽
  // ❌ 禁止：用 “215*2.5” 这种展开宽*厚绕过词典
  if (pt === "c_steel" || pt === "z_steel") {
    const parsed = parseModelAndThicknessForCZ(raw);
    if (!parsed) return null;

    const sw = getCZStripWidthFromCatalog(pt, parsed.model);
    if (!sw) return null; // ✅ 词典没命中就直接不显示（你要的）
    return sw * parsed.thk * K;
  }

  // 方矩管：A*A*T 用方管公式；A*B*T 用矩管公式
  if (
    pt === "square_rect_pipe" ||
    pt === "galvanized_square_rect_pipe" ||
    pt === "strip_galvanized_square_rect_pipe" ||
    pt === "zam_square_rect_pipe"
  ) {
    if (ns.length < 3) return null;
    const A = ns[0],
      B = ns[1],
      t = ns[2];
    if (!(A > 0 && B > 0 && t > 0)) return null;
    const isSquare = Math.abs(A - B) <= 1e-6;
    if (isSquare) {
      if (!(A > t)) return null;
      const area = 4 * t * (A - t);
      return area * K;
    }
    if (!(A > 2 * t && B > 2 * t)) return null;
    const area = 2 * t * (A + B - 2 * t);
    return area * K;
  }

  // 圆管：D*T（spec: 48*3.5）
  if (
    pt === "pipe_black" ||
    pt === "pipe_gi" ||
    pt === "strip_galvanized_round_pipe" ||
    pt === "zam_round_pipe" ||
    pt === "spiral_weld_pipe" ||
    pt.startsWith("pipe_")
  ) {
    if (ns.length < 2) return null;
    const D = ns[0],
      t = ns[1];
    if (!(D > 0 && t > 0 && D > 2 * t)) return null;
    const area = Math.PI * (D * t - t * t);
    return area * K;
  }

  // 圆钢/螺纹：D
  if (pt === "round_bar" || pt === "rebar" || pt === "round_steel" || pt === "round_gi_steel") {
    const D = ns[0];
    if (!(D > 0)) return null;
    const area = (Math.PI * D * D) / 4;
    return area * K;
  }

  return null;
}

/**
 * ✅ 卡片展示：卷类显示米重；管类显示支重(默认6m)
 */
export function getWeightDisplayForCard(input: {
  productCode?: string | null;
  spec?: string | null;
  defaultPipeLengthM?: number; // 默认 6
}): WeightDisplay {
  const pt = String(input.productCode || "").trim();
  const spec = String(input.spec || "").trim();
  const kgm = calcKgPerMeter(pt, spec);
  if (!kgm) return { ok: false, reason: "无法从型号解析重量" };

  if (isPipeType(pt)) {
    const len = Number.isFinite(input.defaultPipeLengthM as unknown)
      ? Number(input.defaultPipeLengthM)
      : 6;
    const lengthM = len > 0 ? len : 6;
    const kgpc = kgm * lengthM;
    return {
      ok: true,
      mode: "kg_per_pc",
      value: kgpc,
      label: `${kgpc.toFixed(2)} kg/支`,
      lengthM,
    };
  }

  return { ok: true, mode: "kg_per_m", value: kgm, label: `${kgm.toFixed(3)} kg/m` };
}
