// src/lib/specParser.ts
/**
 * parseSpec v1.2
 * 钢材规格智能解析（兼容旧版 + 修复厚宽顺序 + 支持更稳健的三段识别）
 */

export interface ParsedSpec {
  thickness: number | null;
  width: number | null;
  height: number | null;
  diameter: number | null;
  model: string | null;
}

export interface ParsedSteelHashRangeSpec {
  model: string | null;
  weightText: string | null;
  normalizedCompact: string;
  normalizedStarred: string;
}

const isFiniteNumber = (n: unknown) => typeof n === "number" && Number.isFinite(n);

function normalizeSteelHashRangeInput(input: string) {
  return String(input || "")
    .trim()
    .replace(/[×xX]/g, "*")
    .replace(/[－—–~～]/g, "-")
    .replace(/\s+/g, "");
}

export function parseSteelHashRangeSpec(input: string): ParsedSteelHashRangeSpec {
  const raw = normalizeSteelHashRangeInput(input);
  if (!raw) {
    return {
      model: null,
      weightText: null,
      normalizedCompact: "",
      normalizedStarred: "",
    };
  }

  const idx = raw.indexOf("#");
  if (idx < 0) {
    return {
      model: null,
      weightText: null,
      normalizedCompact: raw,
      normalizedStarred: raw,
    };
  }

  const model = raw.slice(0, idx + 1);
  const tail = raw.slice(idx + 1).replace(/^\*/g, "");
  const matchedWeight = tail.match(/^([0-9]+(?:\.[0-9]+)?(?:-[0-9]+(?:\.[0-9]+)?)?)$/);
  const weightText = matchedWeight ? matchedWeight[1] : null;

  if (!weightText) {
    return {
      model,
      weightText: null,
      normalizedCompact: model,
      normalizedStarred: model,
    };
  }

  return {
    model,
    weightText,
    normalizedCompact: `${model}${weightText}`,
    normalizedStarred: `${model}*${weightText}`,
  };
}

export function getSteelHashRangeWeight(input: string): number | null {
  const { weightText } = parseSteelHashRangeSpec(input);
  if (!weightText) return null;

  if (!weightText.includes("-")) {
    const num = Number(weightText);
    return Number.isFinite(num) ? num : null;
  }

  const [a, b] = weightText.split("-");
  const na = Number(a);
  const nb = Number(b);
  if (Number.isFinite(na) && Number.isFinite(nb)) return Number((((na + nb) / 2).toFixed(3)));
  if (Number.isFinite(na)) return na;
  if (Number.isFinite(nb)) return nb;
  return null;
}

export function buildSteelHashRangeCandidates(input: string): string[] {
  const raw = normalizeSteelHashRangeInput(input);
  if (!raw) return [];

  const parsed = parseSteelHashRangeSpec(raw);
  const out = new Set<string>();
  out.add(raw);
  if (parsed.normalizedCompact) out.add(parsed.normalizedCompact);
  if (parsed.normalizedStarred) out.add(parsed.normalizedStarred);
  if (parsed.model) out.add(parsed.model);
  return Array.from(out).filter(Boolean);
}

/**
 * ⭐ 核心：自动判断厚度/宽度（解决 2.5*355 与 355*2.5 都能正确）
 * 经验规则（可按你业务再调）：
 * - 厚度常见：0 < t <= 20
 * - 宽度常见：w >= 30
 */
function normalizeThicknessWidth(a: number, b: number) {
  const A_SMALL = a > 0 && a <= 20;
  const B_SMALL = b > 0 && b <= 20;
  const A_BIG = a >= 30;
  const B_BIG = b >= 30;

  // 明确一大一小：大=宽，小=厚
  if (A_BIG && B_SMALL) return { width: a, thickness: b };
  if (B_BIG && A_SMALL) return { width: b, thickness: a };

  // 都不明确：默认按“厚*宽”（匹配你后台输入习惯：2.5*355）
  return { thickness: a, width: b };
}

/**
 * ⭐ 三段识别：在 3 个数字里尽量找“厚度”（通常最小且 <= 20）
 * - 常见矩形管/方管：宽*高*厚（50*100*3）
 * - 你的后台也可能录入：厚*宽*高（3*50*100）
 * 我们做：如果能明确找出厚度，就把剩下两个按出现顺序当 width/height
 */
function normalize3(numbers: number[]) {
  const [n0, n1, n2] = numbers;

  // 找“明显像厚度”的候选：<=20 且 >0
  const candidates = numbers.map((v, idx) => ({ v, idx })).filter((x) => x.v > 0 && x.v <= 20);

  // 只有一个候选：最稳
  if (candidates.length === 1) {
    const tIdx = candidates[0].idx;
    const thickness = candidates[0].v;
    const rest = numbers.filter((_, i) => i !== tIdx);
    return { thickness, width: rest[0] ?? null, height: rest[1] ?? null };
  }

  // 多个候选 or 没候选：退回旧逻辑（默认宽*高*厚）
  return { width: n0 ?? null, height: n1 ?? null, thickness: n2 ?? null };
}

export function parseSpec(raw: string): ParsedSpec {
  let str = (raw || "").toString().trim();

  const empty: ParsedSpec = {
    thickness: null,
    width: null,
    height: null,
    diameter: null,
    model: null,
  };
  if (!str) return empty;

  // 统一规范符号
  str = str
    .replace(/[×✖️Xx＊]/g, "*")
    .replace(/，|,/g, " ")
    .replace(/（/g, "(")
    .replace(/）/g, ")")
    .replace(/㎜|mm|MM/g, "")
    .replace(/\s+/g, " ")
    .trim();

  // 1) 捕获型号（5#、10#、12#等）
  let model: string | null = null;
  const modelMatch = str.match(/(\d+(?:\.\d+)?\s*#)/);
  if (modelMatch) model = modelMatch[1].replace(/\s+/g, "");

  // 2) 捕获 Φ（管材）
  let diameter: number | null = null;

  // 优先用严格模式抓：Φ89*4
  const diaStrict = str.match(/^[Φφ]\s*(\d+(?:\.\d+)?)(?:\s*\*\s*(\d+(?:\.\d+)?))?/i);
  if (diaStrict) {
    diameter = Number(diaStrict[1]);
    const t = diaStrict[2] != null ? Number(diaStrict[2]) : null;

    return {
      diameter: isFiniteNumber(diameter) ? diameter : null,
      thickness: isFiniteNumber(t) ? t : null,
      width: null,
      height: null,
      model,
    };
  }

  // 3) 捕获数字序列（用于 * 表达式）
  const numbers = str.match(/\d+(\.\d+)?/g)?.map((n) => Number(n)) || [];

  let width: number | null = null;
  let height: number | null = null;
  let thickness: number | null = null;

  // 一段：厚度 或型号
  if (numbers.length === 1) {
    thickness = model ? null : numbers[0];
    return { thickness, width, height, diameter, model };
  }

  // 两段：厚*宽 或 宽*厚（自动纠正）
  if (numbers.length === 2) {
    const a = numbers[0];
    const b = numbers[1];
    const tw = normalizeThicknessWidth(a, b);
    thickness = tw.thickness ?? null;
    width = tw.width ?? null;
    return { thickness, width, height, diameter, model };
  }

  // 三段：宽*高*厚 或 厚*宽*高（自动纠正厚度）
  if (numbers.length === 3) {
    const n = normalize3(numbers);
    thickness = isFiniteNumber(n.thickness) ? n.thickness : null;
    width = isFiniteNumber(n.width) ? n.width : null;
    height = isFiniteNumber(n.height) ? n.height : null;
    return { thickness, width, height, diameter, model };
  }

  // 超过三段：先尽量按前三段处理（你后续如果有更复杂规则再扩展）
  if (numbers.length > 3) {
    const n = normalize3(numbers.slice(0, 3));
    thickness = isFiniteNumber(n.thickness) ? n.thickness : null;
    width = isFiniteNumber(n.width) ? n.width : null;
    height = isFiniteNumber(n.height) ? n.height : null;
    return { thickness, width, height, diameter, model };
  }

  return { thickness, width, height, diameter, model };
}
