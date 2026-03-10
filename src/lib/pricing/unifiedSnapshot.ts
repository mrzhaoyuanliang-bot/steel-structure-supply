// src/lib/pricing/unifiedSnapshot.ts
// ✅ 统一“快照/矩阵”行数据结构（Base / Pipe / Steel）
// - Base：product_base_price.specJson（已计算，前端只读）
// - Pipe：pipe_snapshot.snapshotJson（已计算，前端只读）
// - Steel：steel_snapshot.snapshotJson（已计算，前端只读）
//
// ✅ A 方案（你选的）：
// 1) 收藏 key 仍保持“同型号只收藏一条”（不含仓库/来源维度）—— buildRowKey
// 2) 报价列表展示要“同规格显示全部仓库”，去重时必须包含仓库维度
//    —— buildRowKeyWithWarehouse / uniqByKeyWithWarehouse（给 snapshotReader/quotes 用）
//
// ✅ 最小改法（本次新增）：来源维度（厂家/来源）
// - UnifiedQuoteRow 增加 sourceType/sourceKey/sourceName（不影响收藏 key）
// - 展示列表去重新增：buildRowKeyWithWarehouseAndSource / uniqByKeyWithWarehouseAndSource
//
// ✅ 关键修复（此前已有）：
// - WT 解析兜底：如果 spec 只是单个数字（例如“335”宽度），绝不能把它当 thickness
// - Base 矩阵：展示用 r.spec（你生成矩阵时的“展示规格”），解析用 r.specFull/stripSpec（用于拿到 thickness/width）
// - MODEL_THICKNESS（C/Z）：型号本体是 3 段数字（80*40*20），不能把最后一段当厚度
//   -> parseSpecMODEL_THICKNESS：仅当 >=4 段且最后一段是合理厚度（0< t <=30）才拆分
//   -> normalizeBaseMatrixRows：对 MODEL_THICKNESS 优先构造 “model/spec + thickness => model*thickness”
// - Steel 分支按 parseStrategy 分流：
//   - STEEL_HASH_RANGE：仍用 parseSteelSpecAndWeight（5#21-22）
//   - 其他（含 MODEL_THICKNESS / WT / AB_C / MAX_MIN）：统一走 parseByStrategy，保留 thickness

import { getParseStrategy } from "@/lib/productCatalog";

export type UnifiedQuoteRow = {
  productType: string;

  factory: string | null; // 兼容字段：历史用“factory”展示来源名
  warehouseName: string | null;

  /**
   * ✅ 新增：来源维度（厂家/供应商/人工导入…）
   * - 不参与收藏 key（收藏仍是“同型号只收藏一条”）
   * - 展示列表（多仓库/多来源）去重时可参与 dedupKey
   */
  sourceType?: string | null; // e.g. "FACTORY" | "SUPPLIER" | "MANUAL" ...
  sourceKey?: string | null; // 稳定唯一 key（未来供应商入口不会重来）
  sourceName?: string | null; // 展示名（例如“天钢”“大邱庄”）

  spec: string; // 展示规格（例如 145 / 6分 / 5#21-22 / 80*40*20）

  // ✅ 规格拆分（方便前端/比价器/收藏页随时用）
  width: number | null; // Base：宽；Pipe：可能为 null（“6分”类无法可靠转数字）
  thickness: string | null; // Base/Pipe/CZ：厚度；Steel：多数为 null，但 C/Z 需要保留
  material: string | null;

  // ✅ 价格（含税/不含税）
  priceTax: number; // 含税价
  priceNet: number | null; // 不含税价（登录后显示）

  // ✅ 重量（统一多字段透传）
  weight: number | null; // ✅ 保留兼容字段（对旧前端/旧逻辑最友好）
  weightPerMeter: number | null; // kg/m
  weightPerPiece: number | null; // kg/支
  pieceLengthM: number | null; // 支长（米），用于 pricePerPiece 计算等

  // ✅ 其它常用字段（快照里有就透传）
  inventory: string | null;
  pack: string | null;
  remark: string | null;

  // ✅ 经纬度（优先 row，其次表头）
  latitude: number | null;
  longitude: number | null;

  updatedAt: string; // ISO

  /**
   * ✅ 收藏 / 业务全局 key（不含仓库/来源维度）
   * - 同型号只收藏一条（防止“一收藏全收藏”）
   */
  key: string;

  /**
   * ✅ 仅调试用：来自哪类快照（不强依赖）
   */
  sourceTable?: "base" | "pipe" | "profile" | null;
};

export type PickRowsOptions = {
  /** 是否丢弃没有 priceTax 的行（默认 true） */
  dropInvalidPrice?: boolean;
};

type AnyRecord = Record<string, unknown>;

const asRecord = (v: unknown): AnyRecord => (v && typeof v === "object" ? (v as AnyRecord) : {});

function toStr(v: unknown): string {
  return String(v ?? "").trim();
}
function toNum(v: unknown): number | null {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
function toISO(d: unknown): string {
  const dt =
    d instanceof Date
      ? d
      : new Date(typeof d === "string" || typeof d === "number" ? d : String(d ?? ""));
  return Number.isFinite(dt.getTime()) ? dt.toISOString() : new Date().toISOString();
}
function normSep(s: string) {
  return toStr(s).replace(/[×xX]/g, "*").replace(/\s+/g, "");
}
function normUpper(s: unknown) {
  const v = toStr(s);
  return v ? v.toUpperCase() : "";
}
function normLower(s: unknown) {
  const v = toStr(s);
  return v ? v.toLowerCase() : "";
}
function normWarehouseKey(v: unknown) {
  // ✅ 仓库用于“展示列表去重”的维度：尽量稳定
  const s = toStr(v);
  if (!s) return "UNKNOWN";
  return normLower(
    s
      .replace(/\s+/g, "")
      .replace(/[()（）【】\[\]{}]/g, "")
      .replace(/[·•]/g, "")
      .replace(/[-_]/g, "")
  );
}
function normSourceKey(v: unknown) {
  // ✅ 来源用于“展示列表去重”的维度：尽量稳定
  const s = toStr(v);
  if (!s) return "UNKNOWN";
  return normLower(
    s
      .replace(/\s+/g, "")
      .replace(/[()（）【】\[\]{}]/g, "")
      .replace(/[·•]/g, "")
      .replace(/[-_]/g, "")
  );
}

function isLikelyThicknessNum(n: number) {
  // C/Z 厚度通常 1.0~6.0，放宽到 30 以兼容其它
  return Number.isFinite(n) && n > 0 && n <= 30;
}

/**
 * ✅ 公共工具：解析 "145*1.2" / "145×1.2" / "145x1.2"
 * 返回：w=第一段，t=第二段
 */
export function parseSpecWT(spec: string): { w: number | null; t: number | null } {
  const s = normSep(spec);
  if (!s) return { w: null, t: null };

  const m = s.match(/([0-9]+(?:\.[0-9]+)?)\*([0-9]+(?:\.[0-9]+)?)/);
  if (!m) return { w: null, t: null };

  const w = Number(m[1]);
  const t = Number(m[2]);

  return {
    w: Number.isFinite(w) ? w : null,
    t: Number.isFinite(t) ? t : null,
  };
}

/**
 * ✅ 解析 A*B*C（方/矩管）：A*B=specification，C=thickness
 */
export function parseSpecAB_C(specRaw: string): {
  spec: string;
  thickness: string | null;
  a: number | null;
  b: number | null;
} {
  const s = normSep(specRaw);
  if (!s) return { spec: "标准规格", thickness: null, a: null, b: null };

  const parts = s.split("*").filter(Boolean);
  if (parts.length < 3)
    return { spec: toStr(specRaw) || "标准规格", thickness: null, a: null, b: null };

  const a = toNum(parts[0]);
  const b = toNum(parts[1]);
  const t = toNum(parts[2]);

  const spec = `${toStr(parts[0])}*${toStr(parts[1])}`;
  return {
    spec,
    thickness: t != null ? String(t) : toStr(parts[2]) || null,
    a,
    b,
  };
}

/**
 * ✅ 解析 MAX_MIN（圆管）：A*B（大数=specification，小数=thickness）
 */
export function parseSpecMAX_MIN(specRaw: string): {
  spec: string;
  thickness: string | null;
  max: number | null;
  min: number | null;
} {
  const s = normSep(specRaw);
  const show = toStr(specRaw) || "标准规格";
  if (!s) return { spec: show, thickness: null, max: null, min: null };

  const parts = s.split("*").filter(Boolean);
  if (parts.length < 2) return { spec: show, thickness: null, max: null, min: null };

  const n1 = toNum(parts[0]);
  const n2 = toNum(parts[1]);

  // ✅ 两段都能转数字：严格按大/小分配
  if (n1 != null && n2 != null) {
    const max = Math.max(n1, n2);
    const min = Math.min(n1, n2);
    return {
      spec: String(max),
      thickness: String(min),
      max,
      min,
    };
  }

  // ✅ 有一段是“6分/1寸”这类：spec 维持原样，厚度尽量取最后一段的数字
  const firstPart = toStr(parts[0]);
  const last = parts[parts.length - 1];
  const m = String(last).match(/([0-9]+(?:\.[0-9]+)?)/);
  const t = m?.[1] ?? null;

  // 例如：2.5寸*2.5 -> spec=2.5寸，thickness=2.5
  if (parts.length >= 2 && firstPart) {
    return { spec: firstPart, thickness: t, max: null, min: null };
  }

  return { spec: show.replace(/[×xX]/g, "*").trim(), thickness: t, max: null, min: null };
}

/**
 * ✅ 解析 MODEL_THICKNESS（C/Z 型钢）：model*thickness
 * 例： "80*40*20*2.5" => spec="80*40*20", thickness="2.5"
 */
export function parseSpecMODEL_THICKNESS(specRaw: string): {
  spec: string;
  thickness: string | null;
} {
  const s = normSep(specRaw);
  const show = toStr(specRaw) || "标准规格";
  if (!s) return { spec: show, thickness: null };

  const parts = s.split("*").filter(Boolean);
  if (parts.length < 4) {
    // ✅ 3 段（80*40*20）是型号本体，不拆
    return { spec: show.replace(/[×xX]/g, "*").trim(), thickness: null };
  }

  const last = parts[parts.length - 1];
  const mm = String(last).match(/^([0-9]+(?:\.[0-9]+)?)$/);
  const t = mm ? Number(mm[1]) : NaN;

  if (!isLikelyThicknessNum(t)) {
    // ✅ 最后一段不像厚度：不拆
    return { spec: show.replace(/[×xX]/g, "*").trim(), thickness: null };
  }

  const model = parts.slice(0, -1).join("*") || show;
  return { spec: model, thickness: String(t) };
}

/** Steel：5#21-22 / 5#*21-22 */
export function splitSteelModelWeight(specRaw: string): {
  model: string | null;
  weightText: string | null;
  specNormalized: string;
} {
  const s0 = toStr(specRaw);
  if (!s0) return { model: null, weightText: null, specNormalized: "标准规格" };

  const s = s0.replace(/\s+/g, "");
  const idx = s.indexOf("#");
  if (idx < 0) return { model: null, weightText: null, specNormalized: s0 };

  const left = s.slice(0, idx + 1);
  let right = s.slice(idx + 1);
  right = right.replace(/^\*/g, "");

  const m = right.match(/^([0-9]+(?:\.[0-9]+)?(?:-[0-9]+(?:\.[0-9]+)?)?)$/);
  const weightText = m ? m[1] : null;

  const specNormalized = weightText ? `${left}${weightText}` : s0;
  const model = left;

  return { model, weightText, specNormalized };
}

function parseSteelSpecAndWeight(specRaw: string): { spec: string; weight: number | null } {
  const { weightText, specNormalized } = splitSteelModelWeight(specRaw);

  let weightNum: number | null = null;
  if (weightText) {
    if (weightText.includes("-")) {
      const [a, b] = weightText.split("-");
      const na = toNum(a);
      const nb = toNum(b);
      if (na != null && nb != null) weightNum = (na + nb) / 2;
      else if (na != null) weightNum = na;
      else if (nb != null) weightNum = nb;
    } else {
      weightNum = toNum(weightText);
    }
  }

  return { spec: specNormalized, weight: weightNum };
}

/**
 * ✅ 兼容旧 snapshotReader：导出 normalizeNumericTokens
 */
export function normalizeNumericTokens(input: unknown): number[] {
  const s = String(input ?? "").trim();
  if (!s) return [];

  const t = s.replace(/[×xX]/g, "*").replace(/\s+/g, "");
  const ms = t.match(/[0-9]+(?:\.[0-9]+)?/g) || [];
  const nums = ms.map((x) => Number(x)).filter((n) => Number.isFinite(n));

  return nums;
}

/**
 * 兼容 specJson / snapshotJson 可能的 rows/data/array 结构
 */
function pickRows(input: unknown): unknown[] {
  if (!input) return [];
  if (Array.isArray(input)) return input;
  const row = asRecord(input);
  if (Array.isArray(row["calculatedRows"])) return row["calculatedRows"]; // ✅ 优先
  if (Array.isArray(row["rows"])) return row["rows"];
  if (Array.isArray(row["data"])) return row["data"];
  return [];
}

/** Base 矩阵：把 width/thickness 拼成 spec（仅作为兜底） */
function buildSpecFromWidthThickness(row: unknown): string | null {
  const r = asRecord(row);
  const w = toNum(r["width"]);
  const t = toNum(r["thickness"]);
  if (w && t && w > 0 && t > 0) return `${w}*${t}`;
  return null;
}

/** 统一提取“含税价”字段名 */
function pickPriceTax(row: unknown): number | null {
  const r = asRecord(row);
  const candidates = [
    r["priceTax"],
    r["price_tax"],
    r["priceTaxIncluded"],
    r["costTaxIncluded"],
    r["taxPrice"],
    r["price"],
    r["price_with_tax"],
  ];
  for (const v of candidates) {
    const n = toNum(v);
    if (n != null && n > 0) return n;
  }
  return null;
}

/** 统一提取“不含税价”字段名 */
function pickPriceNet(row: unknown): number | null {
  const r = asRecord(row);
  const candidates = [
    r["priceNet"],
    r["price_no_tax"],
    r["priceNoTax"],
    r["costNet"],
    r["price_without_tax"],
  ];
  for (const v of candidates) {
    const n = toNum(v);
    if (n != null && n > 0) return n;
  }
  return null;
}

/** ✅ 统一提取“米重 kg/m” */
function pickWeightPerMeter(row: unknown): number | null {
  const r = asRecord(row);
  const candidates = [
    r["weightPerMeter"],
    r["weight_per_meter"],
    r["meterWeight"],
    r["kgPerMeter"],
    r["kg_per_meter"],
    r["weight"], // ✅ Base 矩阵里你现在用 weight 表示米重（kg/m）
  ];
  for (const v of candidates) {
    const n = toNum(v);
    if (n != null && n > 0) return n;
  }
  return null;
}

/** ✅ 统一提取“支重 kg/支” */
function pickWeightPerPiece(row: unknown): number | null {
  const r = asRecord(row);
  const candidates = [
    r["weightPerPiece"],
    r["weight_per_piece"],
    r["pieceWeight"],
    r["piece_weight"],
  ];
  for (const v of candidates) {
    const n = toNum(v);
    if (n != null && n > 0) return n;
  }
  return null;
}

/** ✅ 统一提取“支长（米）” */
function pickPieceLengthM(row: unknown): number | null {
  const r = asRecord(row);
  const candidates = [
    r["pieceLengthM"],
    r["piece_length_m"],
    r["lengthM"],
    r["length_m"],
    r["pieceLength"],
  ];
  for (const v of candidates) {
    const n = toNum(v);
    if (n != null && n > 0) return n;
  }
  return null;
}

/** ✅ 统一提取 inventory */
function pickInventory(row: unknown): string | null {
  const r = asRecord(row);
  const candidates = [
    r["inventory"],
    r["stock"],
    r["hasStock"],
    r["available"],
  ];
  for (const v of candidates) {
    const s = toStr(v);
    if (s) return s;
  }
  return null;
}

function pickPack(row: unknown): string | null {
  const r = asRecord(row);
  const candidates = [r["pack"], r["package"], r["bundle"], r["packText"]];
  for (const c of candidates) {
    const s = toStr(c);
    if (s) return s;
  }
  return null;
}

/** ✅ 统一提取 remark */
function pickRemark(row: unknown): string | null {
  const r = asRecord(row);
  const candidates = [r["remark"], r["note"], r["memo"]];
  for (const v of candidates) {
    const s = toStr(v);
    if (s) return s;
  }
  return null;
}

/** ✅ 统一提取 lat/lng：row 优先，其次表头 */
function pickLat(row: unknown, fallback: unknown): number | null {
  const r = asRecord(row);
  return toNum(r["latitude"]) ?? toNum(r["lat"]) ?? toNum(fallback);
}
function pickLng(row: unknown, fallback: unknown): number | null {
  const r = asRecord(row);
  return toNum(r["longitude"]) ?? toNum(r["lng"]) ?? toNum(fallback);
}

/** ✅ 兼容旧逻辑：weight（单字段）尽量给个“最有意义”的值 */
function pickWeightCompat(
  row: unknown,
  prefer: { steelParsed?: number | null } = {}
): number | null {
  const s = prefer.steelParsed;
  if (s != null && Number.isFinite(s) && s > 0) return s;

  const wp = pickWeightPerPiece(row);
  if (wp != null) return wp;

  const wm = pickWeightPerMeter(row);
  if (wm != null) return wm;

  const candidates = [asRecord(row)["weight"]];
  for (const v of candidates) {
    const n = toNum(v);
    if (n != null && n > 0) return n;
  }
  return null;
}

/* ============================================================
   ✅ 按 productCatalog.parseStrategy 统一解析 spec / thickness / width
   ============================================================ */

function parseByStrategy(
  productType: string,
  specRaw: string
): { spec: string; thickness: string | null; width: number | null } {
  const strategy = getParseStrategy(productType);

  // ✅ C/Z：MODEL_THICKNESS（model*thickness）
  if (strategy === "MODEL_THICKNESS") {
    const r = parseSpecMODEL_THICKNESS(specRaw);
    return { spec: r.spec, thickness: r.thickness, width: null };
  }

  // 默认：尽量走 WT（很多地方用的是宽*厚）
  if (!strategy || strategy === "WT") {
    const s = normSep(specRaw);
    if (!s) return { spec: "标准规格", thickness: null, width: null };

    // ✅ 1) 严格匹配 "A*B"
    const m = s.match(/^([0-9]+(?:\.[0-9]+)?)\*([0-9]+(?:\.[0-9]+)?)$/);
    if (m) {
      const a = Number(m[1]);
      const b = Number(m[2]);
      // ✅ 防呆：有人写反了（1.2*295）就交换，保证 spec 始终 宽*厚
      if (Number.isFinite(a) && Number.isFinite(b)) {
        if (a < b) return { spec: `${b}*${a}`, thickness: String(a), width: b };
        return { spec: `${a}*${b}`, thickness: String(b), width: a };
      }
    }

    // ✅ 2) 兜底：如果只有一个数字（例如“335”宽度），绝不能把它当 thickness
    const tokens = normalizeNumericTokens(s);
    if (tokens.length === 1) {
      const only = tokens[0];
      if (Number.isFinite(only) && only > 30)
        return { spec: toStr(specRaw) || String(only), thickness: null, width: only };
      if (Number.isFinite(only) && isLikelyThicknessNum(only))
        return { spec: toStr(specRaw) || String(only), thickness: String(only), width: null };
      return { spec: toStr(specRaw) || "标准规格", thickness: null, width: null };
    }

    // ✅ 3) 多段但不严格匹配：只在“最后一段像厚度”时才给 thickness
    const parts = s.split("*").filter(Boolean);
    const last = parts[parts.length - 1] || "";
    const mm = String(last).match(/^([0-9]+(?:\.[0-9]+)?)$/);
    const tNum = mm ? Number(mm[1]) : NaN;

    return {
      spec: toStr(specRaw) || "标准规格",
      thickness: isLikelyThicknessNum(tNum) ? String(tNum) : null,
      width: null,
    };
  }

  if (strategy === "AB_C") {
    const r = parseSpecAB_C(specRaw);
    return { spec: r.spec, thickness: r.thickness, width: null };
  }

  if (strategy === "MAX_MIN") {
    const r = parseSpecMAX_MIN(specRaw);
    return { spec: r.spec, thickness: r.thickness, width: null };
  }

  if (strategy === "STEEL_HASH_RANGE") {
    const { spec } = parseSteelSpecAndWeight(specRaw);
    return { spec, thickness: null, width: null };
  }

  return { spec: toStr(specRaw) || "标准规格", thickness: null, width: null };
}

/* ============================================================
   ✅ 收藏/去重 key：必须“同型号只收藏一条”（不含仓库/来源维度）
   ============================================================ */

/** ✅ 收藏 key（不含仓库/来源维度）：同型号只收藏一条 */
export function buildRowKey(x: {
  productType: string;
  spec: string;
  thickness?: string | null;
  material?: string | null;
}) {
  const pt = toStr(x.productType);
  const strategy = getParseStrategy(pt);

  const specNorm = normSep(x.spec);
  const m = normUpper(x.material) || "UNDEFINED";
  const t = toStr(x.thickness ?? "");

  // ✅ 钢：spec 已经含 “5#21-22” 全量表达，厚度固定为空
  if (strategy === "STEEL_HASH_RANGE") {
    return `S|${pt}|${toStr(x.spec)}|M:${m}`;
  }

  // ✅ 其它：必须带 thickness（包含 MODEL_THICKNESS / WT / AB_C / MAX_MIN）
  return `P|${pt}|${specNorm}|T:${t}|M:${m}`;
}

/** ✅ 收藏 key（含仓库维度，仓库缺失则退回型号级） */
export function buildFavoriteKey(x: {
  productType: string;
  spec: string;
  thickness?: string | null;
  material?: string | null;
  warehouseName?: string | null;
  factory?: string | null;
}) {
  const baseKey = buildRowKey({
    productType: x.productType,
    spec: x.spec,
    thickness: x.thickness ?? null,
    material: x.material ?? null,
  });

  const wh = normWarehouseKey(x.warehouseName || x.factory || "");
  if (!wh || wh === "UNKNOWN") return baseKey;
  return `${baseKey}|W:${wh}`;
}

/**
 * ✅ 展示列表去重 key（包含仓库维度）：
 * - 同规格显示全部仓库（天钢 / 大邱庄 都能出现）
 * - ⚠️ 不要用于收藏表的 key
 */
export function buildRowKeyWithWarehouse(x: {
  productType: string;
  spec: string;
  thickness?: string | null;
  material?: string | null;
  warehouseName?: string | null;
  factory?: string | null;
}) {
  const baseKey = buildRowKey({
    productType: x.productType,
    spec: x.spec,
    thickness: x.thickness ?? null,
    material: x.material ?? null,
  });

  const wh = normWarehouseKey(x.warehouseName || x.factory || "");
  return `${baseKey}|W:${wh}`;
}

/**
 * ✅ 展示列表去重 key（包含仓库 + 来源维度）：
 * - 同规格同仓库，但不同厂家来源，也不会互相覆盖
 * - ⚠️ 不要用于收藏表的 key
 */
export function buildRowKeyWithWarehouseAndSource(x: {
  productType: string;
  spec: string;
  thickness?: string | null;
  material?: string | null;

  warehouseName?: string | null;
  factory?: string | null;

  sourceType?: string | null;
  sourceKey?: string | null;
  sourceName?: string | null;
}) {
  const withW = buildRowKeyWithWarehouse({
    productType: x.productType,
    spec: x.spec,
    thickness: x.thickness ?? null,
    material: x.material ?? null,
    warehouseName: x.warehouseName ?? null,
    factory: x.factory ?? null,
  });

  // ✅ 优先 sourceKey，其次 sourceName/factory
  const srcRaw = toStr(x.sourceKey) || toStr(x.sourceName) || toStr(x.factory) || "";
  const src = normSourceKey(srcRaw);
  const st = normUpper(x.sourceType) || "UNKNOWN";

  return `${withW}|SRC:${st}:${src}`;
}

export function splitUnifiedKey(key: string): {
  productType: string;
  spec: string;
  thickness: string | null;
  material: string | null;
  warehouseName: string | null;
} {
  const k = String(key || "").trim();
  if (!k) {
    return { productType: "", spec: "", thickness: null, material: null, warehouseName: null };
  }

  const partsAll = k.split("|").map((x) => x.trim());
  const wPart = partsAll.find((p) => /^W:/i.test(p));
  const warehouseName = wPart ? toStr(wPart.split(":")[1]) || null : null;

  // ✅ 兼容：带 W:/SRC: 的 key（展示列表），先去掉尾部仓库/来源段再解析
  const kNoExt = k.replace(/\|W:.*$/i, "").replace(/\|SRC:.*$/i, "");

  if (kNoExt.startsWith("P|")) {
    const parts = kNoExt.split("|").map((x) => x.trim());
    const productType = parts[1] || "";
    const spec = parts[2] || "";
    const tPart = parts.find((p) => /^T:/i.test(p));
    const mPart = parts.find((p) => /^M:/i.test(p));
    return {
      productType,
      spec,
      thickness: tPart ? toStr(tPart.split(":")[1]) || null : null,
      material: mPart ? normUpper(mPart.split(":")[1]) || null : null,
      warehouseName,
    };
  }

  if (kNoExt.startsWith("S|")) {
    const parts = kNoExt.split("|").map((x) => x.trim());
    const productType = parts[1] || "";
    const spec = parts[2] || "";
    const mPart = parts.find((p) => /^M:/i.test(p));
    return {
      productType,
      spec,
      thickness: null,
      material: mPart ? normUpper(mPart.split(":")[1]) || null : null,
      warehouseName,
    };
  }

  // 兼容旧 "__" key
  const parts = kNoExt.split("__");
  return {
    productType: parts[0] || "",
    spec: parts[1] || "",
    thickness: parts[2] || null,
    material: parts[3] || null,
    warehouseName,
  };
}

/* ============================================================
   A) Base：product_base_price.specJson → UnifiedQuoteRow[]
   ============================================================ */
export function normalizeBaseMatrixRows(
  productType: string,
  baseRow: {
    factory?: unknown;
    warehouseName?: unknown;
    latitude?: unknown;
    longitude?: unknown;
    updatedAt?: unknown;
    specJson?: unknown;

    // ✅ 新增：来源字段（来自 product_base_price 表头）
    sourceType?: unknown;
    sourceKey?: unknown;
    sourceName?: unknown;
  },
  opt: PickRowsOptions = {}
): UnifiedQuoteRow[] {
  const dropInvalidPrice = opt.dropInvalidPrice !== false;

  const base = asRecord(baseRow);
  const rows = pickRows(base["specJson"]);

  const factory = toStr(base["factory"]) || null;
  const warehouseName = toStr(base["warehouseName"]) || null;
  const updatedAt = toISO(base["updatedAt"]);

  // ✅ 来源字段（Base）
  const sourceType = toStr(base["sourceType"]) || (factory ? "FACTORY" : null);
  const sourceName = toStr(base["sourceName"]) || factory || null;
  const sourceKey =
    toStr(base["sourceKey"]) || (sourceName ? `FACTORY:${sourceName}` : null);

  const out: UnifiedQuoteRow[] = [];
  for (const r of rows) {
    const row = asRecord(r);
    const strategy = getParseStrategy(productType);

    // 1) 展示规格（优先 r.spec）
    const displaySpec = toStr(
      row["spec"] ||
        row["model"] ||
        row["specification"] ||
        row["name"] ||
        row["size"] ||
        row["specRaw"] ||
        buildSpecFromWidthThickness(r) ||
        "标准规格"
    )
      .replace(/[×xX]/g, "*")
      .trim();

    // 2) 解析源（优先 specFull/stripSpec）
    let parseSource = "";

    if (strategy === "MODEL_THICKNESS") {
      const model = toStr(
        row["model"] ||
          row["spec"] ||
          row["specification"] ||
          row["specRaw"] ||
          row["name"] ||
          row["size"] ||
          ""
      );
      const t = toStr(row["thickness"] || row["thk"] || row["t"] || "");
      parseSource = model && t ? `${model}*${t}` : model;
    } else {
      parseSource = toStr(
        row["specFull"] ||
          row["stripSpec"] ||
          row["specRaw"] ||
          buildSpecFromWidthThickness(r) ||
          row["spec"] ||
          row["model"] ||
          row["name"] ||
          ""
      );
    }

    const parsed = parseByStrategy(productType, parseSource || displaySpec);

    // 3) thickness：优先 row.thickness
    const tRowNum = toNum(row["thickness"]);
    const thickness =
      tRowNum != null
        ? String(tRowNum)
        : ((toStr(row["thickness"]) || null) ?? parsed.thickness ?? null);

    // 4) width：优先 row.width（数值）
    let width = toNum(row["width"]);
    if (width == null) width = parsed.width;

    const material = toStr(row["material"]) || null;

    const priceTax = pickPriceTax(r);
    const priceNet = pickPriceNet(r);
    if (dropInvalidPrice && (priceTax == null || priceTax <= 0)) continue;

    const lat = pickLat(r, base["latitude"]);
    const lng = pickLng(r, base["longitude"]);

    const weightPerMeter = pickWeightPerMeter(r);
    const weightPerPiece = pickWeightPerPiece(r);
    const pieceLengthM = pickPieceLengthM(r);

    const inventory = pickInventory(r);
    const pack = pickPack(r);
    const remark = pickRemark(r);

    const weight = pickWeightCompat(r);

    out.push({
      productType,
      factory,
      warehouseName,

      // ✅ 来源字段（Base 表头）
      sourceType,
      sourceKey,
      sourceName,

      // ✅ 展示规格：用 displaySpec
      spec: displaySpec || parsed.spec || "标准规格",

      width,
      thickness,
      material,

      priceTax: priceTax ?? 0,
      priceNet,

      weight,
      weightPerMeter,
      weightPerPiece,
      pieceLengthM,

      inventory,
      pack,
      remark,

      latitude: lat,
      longitude: lng,

      updatedAt,

      // ✅ 收藏 key（含仓库）：必须包含 thickness/material
      key: buildFavoriteKey({
        productType,
        spec: displaySpec || parsed.spec || "标准规格",
        thickness,
        material,
        warehouseName,
        factory,
      }),

      sourceTable: "base",
    });
  }
  return out;
}

/* ============================================================
   B) Pipe：pipe_snapshot.snapshotJson → UnifiedQuoteRow[]
   ============================================================ */
export function normalizePipeSnapshotRows(
  productType: string,
  snap: {
    factory?: unknown;
    warehouseName?: unknown;
    latitude?: unknown;
    longitude?: unknown;
    createdAt?: unknown;
    snapshotJson?: unknown;
  },
  opt: PickRowsOptions = {}
): UnifiedQuoteRow[] {
  const dropInvalidPrice = opt.dropInvalidPrice !== false;

  const snapRow = asRecord(snap);
  const rows = pickRows(snapRow["snapshotJson"]);

  const factory = toStr(snapRow["factory"]) || null;
  const warehouseName = toStr(snapRow["warehouseName"]) || null;
  const updatedAt = toISO(snapRow["createdAt"]);

  // ✅ 最小改法：Pipe/Steel 暂无供应商表，先用 factory 作为来源
  const sourceType = factory ? "FACTORY" : null;
  const sourceName = factory || null;
  const sourceKey = sourceName ? `FACTORY:${sourceName}` : null;

  const out: UnifiedQuoteRow[] = [];
  for (const r of rows) {
    const row = asRecord(r);
    const rawSpec =
      toStr(row["specRaw"]) ||
      toStr(row["spec"]) ||
      (row["side"] != null && row["thickness"] != null
        ? `${toStr(row["side"])}*${toStr(row["thickness"])}`
        : "") ||
      "标准规格";

    const parsed = parseByStrategy(productType, rawSpec);

    const thickness =
      parsed.thickness ??
      (toNum(row["thickness"]) != null ? String(toNum(row["thickness"])) : null);

    let width: number | null = toNum(row["width"]);
    if (width == null) width = toNum(row["side"]);
    if (width == null) width = parsed.width;

    const material = toStr(row["material"]) || null;

    const priceTax = pickPriceTax(r);
    const priceNet = pickPriceNet(r);
    if (dropInvalidPrice && (priceTax == null || priceTax <= 0)) continue;

    const lat = pickLat(r, snapRow["latitude"]);
    const lng = pickLng(r, snapRow["longitude"]);

    const weightPerMeter = pickWeightPerMeter(r);
    const weightPerPiece = pickWeightPerPiece(r);
    const pieceLengthM = pickPieceLengthM(r);

    const inventory = pickInventory(r);
    const pack = pickPack(r);
    const remark = pickRemark(r);

    const weight = pickWeightCompat(r);

    const spec = parsed.spec;

    out.push({
      productType,
      factory,
      warehouseName,

      sourceType,
      sourceKey,
      sourceName,

      spec,
      width,
      thickness,
      material,
      priceTax: priceTax ?? 0,
      priceNet,

      weight,
      weightPerMeter,
      weightPerPiece,
      pieceLengthM,

      inventory,
      pack,
      remark,

      latitude: lat,
      longitude: lng,

      updatedAt,

      // ✅ 收藏 key（含仓库）
      key: buildFavoriteKey({
        productType,
        spec,
        thickness,
        material,
        warehouseName,
        factory,
      }),

      sourceTable: "pipe",
    });
  }
  return out;
}

/* ============================================================
   C) Steel：steel_snapshot.snapshotJson → UnifiedQuoteRow[]
   ============================================================ */
export function normalizeSteelSnapshotRows(
  productType: string,
  snap: {
    factory?: unknown;
    warehouseName?: unknown;
    latitude?: unknown;
    longitude?: unknown;
    createdAt?: unknown;
    snapshotJson?: unknown;
  },
  opt: PickRowsOptions = {}
): UnifiedQuoteRow[] {
  const dropInvalidPrice = opt.dropInvalidPrice !== false;

  const snapRow = asRecord(snap);
  const rows = pickRows(snapRow["snapshotJson"]);

  const factory = toStr(snapRow["factory"]) || null;
  const warehouseName = toStr(snapRow["warehouseName"]) || null;
  const updatedAt = toISO(snapRow["createdAt"]);

  // ✅ 最小改法：Pipe/Steel 暂无供应商表，先用 factory 作为来源
  const sourceType = factory ? "FACTORY" : null;
  const sourceName = factory || null;
  const sourceKey = sourceName ? `FACTORY:${sourceName}` : null;

  const out: UnifiedQuoteRow[] = [];
  for (const r of rows) {
    const row = asRecord(r);
    const rawSpec = toStr(row["spec"] || row["specRaw"]) || "标准规格";
    const strategy = getParseStrategy(productType);

    let spec = "标准规格";
    let thickness: string | null = null;
    let steelParsedWeight: number | null = null;

    if (strategy === "STEEL_HASH_RANGE") {
      const parsed = parseSteelSpecAndWeight(rawSpec);
      spec = parsed.spec;
      steelParsedWeight = parsed.weight;
      thickness = null;
    } else {
      const parsed = parseByStrategy(productType, rawSpec);
      spec = parsed.spec;
      thickness = parsed.thickness;
    }

    const material = toStr(row["material"]) || null;

    const priceTax = pickPriceTax(r);
    const priceNet = pickPriceNet(r);
    if (dropInvalidPrice && (priceTax == null || priceTax <= 0)) continue;

    const lat = pickLat(r, snapRow["latitude"]);
    const lng = pickLng(r, snapRow["longitude"]);

    const weightPerMeter = pickWeightPerMeter(r);
    const weightPerPiece = pickWeightPerPiece(r);
    const pieceLengthM = pickPieceLengthM(r);

    const inventory = pickInventory(r);
    const pack = pickPack(r);
    const remark = pickRemark(r);

    const weight = pickWeightCompat(r, { steelParsed: steelParsedWeight });

    out.push({
      productType,
      factory,
      warehouseName,

      sourceType,
      sourceKey,
      sourceName,

      spec,

      width: null,
      thickness,

      material,

      priceTax: priceTax ?? 0,
      priceNet,

      weight,
      weightPerMeter,
      weightPerPiece,
      pieceLengthM,

      inventory,
      pack,
      remark,

      latitude: lat,
      longitude: lng,

      updatedAt,

      // ✅ 收藏 key（含仓库）
      key: buildFavoriteKey({
        productType,
        spec,
        thickness,
        material,
        warehouseName,
        factory,
      }),

      sourceTable: "profile",
    });
  }
  return out;
}

/** ✅ 去重（按 row.key）：用于“收藏维度去重”（同型号只留一条） */
export function uniqByKey(rows: UnifiedQuoteRow[], take?: number): UnifiedQuoteRow[] {
  const m = new Map<string, UnifiedQuoteRow>();
  for (const r of rows) {
    let dedupKey = String(r.key || "").trim();
    try {
      const meta = splitUnifiedKey(dedupKey);
      dedupKey = buildRowKey({
        productType: meta.productType,
        spec: meta.spec,
        thickness: meta.thickness ?? null,
        material: meta.material ?? null,
      });
    } catch {
      // ignore
    }
    if (!m.has(dedupKey)) m.set(dedupKey, r);
  }
  const arr = Array.from(m.values());
  return typeof take === "number" ? arr.slice(0, Math.max(0, take)) : arr;
}

/**
 * ✅ 去重（包含仓库维度）：用于“报价列表展示（同规格多仓库）”
 */
export function uniqByKeyWithWarehouse(rows: UnifiedQuoteRow[], take?: number): UnifiedQuoteRow[] {
  const m = new Map<string, UnifiedQuoteRow>();
  for (const r of rows) {
    const dedupKey = buildRowKeyWithWarehouse({
      productType: r.productType,
      spec: r.spec,
      thickness: r.thickness ?? null,
      material: r.material ?? null,
      warehouseName: r.warehouseName ?? null,
      factory: r.factory ?? null,
    });
    if (!m.has(dedupKey)) m.set(dedupKey, r);
  }
  const arr = Array.from(m.values());
  return typeof take === "number" ? arr.slice(0, Math.max(0, take)) : arr;
}

/**
 * ✅ 去重（包含仓库 + 来源维度）：用于“报价列表展示（同规格多仓库 + 多厂家来源）”
 */
export function uniqByKeyWithWarehouseAndSource(
  rows: UnifiedQuoteRow[],
  take?: number
): UnifiedQuoteRow[] {
  const m = new Map<string, UnifiedQuoteRow>();
  for (const r of rows) {
    const dedupKey = buildRowKeyWithWarehouseAndSource({
      productType: r.productType,
      spec: r.spec,
      thickness: r.thickness ?? null,
      material: r.material ?? null,

      warehouseName: r.warehouseName ?? null,
      factory: r.factory ?? null,

      sourceType: r.sourceType ?? null,
      sourceKey: r.sourceKey ?? null,
      sourceName: r.sourceName ?? null,
    });
    if (!m.has(dedupKey)) m.set(dedupKey, r);
  }
  const arr = Array.from(m.values());
  return typeof take === "number" ? arr.slice(0, Math.max(0, take)) : arr;
}
