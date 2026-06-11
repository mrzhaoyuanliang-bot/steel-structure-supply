// src/lib/pricing/priceRules.ts

import { PriceRuleRow } from "./priceRuleTypes";
import { loadRuleModule } from "@/lib/loadRuleModule";

/**
 * 规则模块统一签名：
 *   输入：spec + rules
 *   输出：{ total, hits }
 */
type RuleModuleFn = (spec: unknown, rules: PriceRuleRow[]) => { total: number; hits: unknown[] };

type RuleResult = { total: number; hits: unknown[] };
type AnyRecord = Record<string, unknown>;

function toRecord(value: unknown): AnyRecord | null {
  return value && typeof value === "object" ? (value as AnyRecord) : null;
}

function ruleScopePriority(rule: PriceRuleRow) {
  return String(rule.sourceName || "").trim() ? 2 : 1;
}

function ruleKey(rule: PriceRuleRow) {
  return `${String(rule.ruleType || "")
    .trim()
    .toLowerCase()}|${String(rule.condition || "").trim()}`;
}

function compareRuleFreshness(a: PriceRuleRow, b: PriceRuleRow) {
  const aTime = a.updatedAt instanceof Date ? a.updatedAt.getTime() : 0;
  const bTime = b.updatedAt instanceof Date ? b.updatedAt.getTime() : 0;
  if (aTime !== bTime) return aTime - bTime;
  return Number(a.id || 0) - Number(b.id || 0);
}

/**
 * 同一 ruleType + condition 同时存在通用和厂家专属时，厂家专属覆盖通用。
 * 这避免「通用 220 + 天钢专属 210」被累加成 430。
 */
function preferScopedRules(rules: PriceRuleRow[]) {
  const bestByKey = new Map<string, PriceRuleRow>();

  for (const rule of rules) {
    const key = ruleKey(rule);
    const current = bestByKey.get(key);
    if (!current) {
      bestByKey.set(key, rule);
      continue;
    }

    const nextPriority = ruleScopePriority(rule);
    const currentPriority = ruleScopePriority(current);
    if (
      nextPriority > currentPriority ||
      (nextPriority === currentPriority && compareRuleFreshness(rule, current) > 0)
    ) {
      bestByKey.set(key, rule);
    }
  }

  return Array.from(bestByKey.values());
}

/**
 * ✅ 合并两个结果：按 rule id 去重（防止重复加价）
 * - hits 里如果有 id：用 id 去重
 * - 没有 id：用 ruleType|condition|adjustValue 做弱去重
 */
function mergeRuleResults(a: RuleResult, b: RuleResult): RuleResult {
  const map = new Map<string, unknown>();

  const put = (h: unknown) => {
    const record = toRecord(h);
    const idValue = record?.id;
    const idKey = idValue !== undefined && idValue !== null ? `id:${String(idValue)}` : null;

    const weakKey = `wk:${String(record?.ruleType ?? "")}|${String(record?.condition ?? record?.label ?? "")}|${String(
      record?.adjustValue ?? ""
    )}`;

    const key = idKey ?? weakKey;
    if (!map.has(key)) map.set(key, h);
  };

  (a.hits || []).forEach(put);
  (b.hits || []).forEach(put);

  const hits = Array.from(map.values());

  // ✅ total 以 hits 的 adjustValue 求和为准，避免模块 total 与 hits 不一致导致重复/缺失
  const total = hits.reduce((sum: number, h) => {
    const record = toRecord(h);
    return sum + Number(record?.adjustValue || 0);
  }, 0);

  return { total, hits };
}

export function applyPriceRules(productType: string, spec: unknown, rules: PriceRuleRow[]) {
  const mod = loadRuleModule(productType) as RuleModuleFn | null;
  const effectiveRules = preferScopedRules(rules);

  // ✅ 先跑模块（如果有）
  const modRes: RuleResult = mod ? mod(spec, effectiveRules) : { total: 0, hits: [] };

  // ✅ 再跑 fallback（保证 width 区间 / <= >= / ✅ spec 型号 能命中）
  const fbRes: RuleResult = defaultRuleLogic(spec, effectiveRules);

  // ✅ 合并去重（最终结果）
  return mergeRuleResults(modRes, fbRes);
}

/* ============================================================
   🌟 默认通用规则计算逻辑（fallback）
   - 保留 thickness / width / material / usage
   - ✅ 新增：spec / specification / model 匹配（型号/规格字符串）
   - ✅ 增强：C/Z 型钢的“展开宽 stripWidth”也能命中 width / stripWidth 规则
============================================================ */

function normText(v: unknown) {
  return String(v ?? "").trim();
}

/** 规格字符串归一：去空格、×转*、全角符号处理、统一大写 */
function normSpecText(v: unknown) {
  return normText(v)
    .replace(/\s+/g, "")
    .replace(/[×✕✖]/g, "*")
    .replace(/（/g, "(")
    .replace(/）/g, ")")
    .replace(/：/g, ":")
    .toUpperCase();
}

/**
 * ✅ 字符串规则匹配：
 * - "=xxx" 精确匹配
 * - "~xxx" 正则匹配（JS RegExp，忽略大小写）
 * - 默认：包含匹配（contains）
 */
function matchStringCondition(valueRaw: unknown, conditionRaw: unknown): boolean {
  const value = normSpecText(valueRaw);
  const cond = normSpecText(conditionRaw);
  if (!value || !cond) return false;

  if (cond.startsWith("=")) {
    const target = cond.slice(1);
    return value === target;
  }

  if (cond.startsWith("~")) {
    const pattern = cond.slice(1);
    try {
      const re = new RegExp(pattern, "i");
      return re.test(value);
    } catch {
      return false;
    }
  }

  return value.includes(cond);
}

/** 提取字符串中的第一个数字（支持：375mm / 375×2.5 / 375*2.5） */
function extractFirstNumber(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const s = normText(v);
  if (!s) return null;

  const m = s.match(/(\d+(\.\d+)?)/);
  if (!m) return null;

  const n = Number(m[1]);
  return Number.isFinite(n) ? n : null;
}

/** 允许 "2." 这种输入 */
function toNum(v: unknown): number | null {
  const s = normText(v);
  if (!s) return null;
  const s2 = s.endsWith(".") ? s.slice(0, -1) : s;
  const n = Number(s2);
  return Number.isFinite(n) ? n : null;
}

function sameNum(a: number | null, b: number | null, eps = 1e-6) {
  if (a === null || b === null) return false;
  return Math.abs(a - b) <= eps;
}

/** 支持：<=355、>=355、355-415、355~415、355—415、纯数字 */
function matchNumberCondition(value: number, conditionRaw: string): boolean {
  const c = normText(conditionRaw).replace(/\s+/g, "");

  // <=355 / <355 / >=355 / >355
  let m = c.match(/^(<=|>=|<|>)(\d+(\.\d+)?)$/);
  if (m) {
    const op = m[1];
    const x = Number(m[2]);
    if (!Number.isFinite(x)) return false;
    if (op === "<=") return value <= x;
    if (op === "<") return value < x;
    if (op === ">=") return value >= x;
    if (op === ">") return value > x;
  }

  // 355-415 / 355~415 / 355—415 / 355–415
  m = c.match(/^(\d+(\.\d+)?)(-|~|—|–)(\d+(\.\d+)?)$/);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[4]);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
    const min = Math.min(a, b);
    const max = Math.max(a, b);
    return value >= min && value <= max; // ✅ 含边界
  }

  // 纯数字：按相等
  m = c.match(/^(\d+(\.\d+)?)$/);
  if (m) {
    const x = Number(m[1]);
    if (!Number.isFinite(x)) return false;
    return Math.abs(value - x) < 1e-9;
  }

  return false;
}

export function defaultRuleLogic(spec: unknown, rules: PriceRuleRow[]) {
  let total = 0;
  const hits: unknown[] = [];
  const specRecord = toRecord(spec) || {};

  // ✅ 厚度：严格数字
  const specThick = toNum(specRecord.thickness);

  // ✅ 宽度：优先 width，其次 stripWidth（C/Z 展开宽）
  // - 这样：你以前录入 ruleType=width condition=375 也能命中 C/Z
  const specWidth =
    extractFirstNumber(specRecord.width) ?? extractFirstNumber(specRecord.stripWidth) ?? null;

  // ✅ 展开宽（单独保留，给 ruleType=stripWidth 用）
  const specStripWidth = extractFirstNumber(specRecord.stripWidth);

  // ✅ 字符串字段 trim
  const specMaterial = normText(specRecord.material);
  const specUsage = normText(specRecord.usage);

  // ✅ 型号/规格（用于 C/Z 型钢、管材型号等）
  const specModel = normText(specRecord.model);
  const specSpecification = normText(specRecord.specification);
  const specSpec = normText(specRecord.spec); // 有的地方会把 “型号*厚度” 放在 spec
  const specSize = normText(specRecord.size); // 有的矩阵模块叫 size（如 80*40*20）
  const specRaw = normText(specRecord.specRaw);

  // 我们用于匹配的候选串（按优先级）：
  // - 全量规格（含厚度）优先：spec / specRaw
  // - 其次：specification / model / size
  const fullSpecCandidates = [specSpec, specRaw].filter(Boolean);
  const baseSpecCandidates = [specSpecification, specModel, specSize].filter(Boolean);

  for (const r of rules) {
    const typeRaw = normText(r.ruleType);
    const ruleType = typeRaw.toLowerCase();
    const condRaw = normText(r.condition);

    // -------------------------
    // 厚度加价：纯数字相等
    // -------------------------
    if (ruleType === "thickness") {
      const cond = toNum(condRaw);
      if (sameNum(specThick, cond)) {
        total += r.adjustValue;
        hits.push({
          id: r.id,
          ruleType: r.ruleType,
          condition: condRaw,
          adjustValue: r.adjustValue,
          label: `thickness:+${r.adjustValue}`,
        });
      }
      continue;
    }

    // -------------------------
    // 宽度加价：<= / >= / 区间 / 纯数字
    // ✅ 兼容：C/Z 用 stripWidth 也能命中 width
    // -------------------------
    if (ruleType === "width") {
      if (specWidth !== null && matchNumberCondition(specWidth, condRaw)) {
        total += r.adjustValue;
        hits.push({
          id: r.id,
          ruleType: r.ruleType,
          condition: condRaw,
          adjustValue: r.adjustValue,
          label: `width:+${r.adjustValue}`,
        });
      }
      continue;
    }

    // -------------------------
    // ✅ 展开宽加价（更语义化）
    // 以后你前端可以新增一个 “展开宽” 的 ruleType（stripWidth）
    // -------------------------
    if (ruleType === "stripwidth") {
      if (specStripWidth !== null && matchNumberCondition(specStripWidth, condRaw)) {
        total += r.adjustValue;
        hits.push({
          id: r.id,
          ruleType: r.ruleType,
          condition: condRaw,
          adjustValue: r.adjustValue,
          label: `stripWidth:+${r.adjustValue}`,
        });
      }
      continue;
    }

    // -------------------------
    // 材质加价：字符串相等
    // -------------------------
    if (ruleType === "material") {
      if (specMaterial && specMaterial === condRaw) {
        total += r.adjustValue;
        hits.push({
          id: r.id,
          ruleType: r.ruleType,
          condition: condRaw,
          adjustValue: r.adjustValue,
          label: `material:+${r.adjustValue}`,
        });
      }
      continue;
    }

    // -------------------------
    // 用途加价：字符串相等
    // -------------------------
    if (ruleType === "usage") {
      if (specUsage && specUsage === condRaw) {
        total += r.adjustValue;
        hits.push({
          id: r.id,
          ruleType: r.ruleType,
          condition: condRaw,
          adjustValue: r.adjustValue,
          label: `usage:+${r.adjustValue}`,
        });
      }
      continue;
    }

    // -------------------------
    // ✅ 型号/规格加价（关键补齐）
    // 支持 ruleType: spec / specification / model
    // -------------------------
    if (ruleType === "spec") {
      const okFull =
        fullSpecCandidates.length > 0 &&
        fullSpecCandidates.some((v) => matchStringCondition(v, condRaw));
      const okBase =
        baseSpecCandidates.length > 0 &&
        baseSpecCandidates.some((v) => matchStringCondition(v, condRaw));

      if (okFull || okBase) {
        total += r.adjustValue;
        hits.push({
          id: r.id,
          ruleType: r.ruleType,
          condition: condRaw,
          adjustValue: r.adjustValue,
          label: `spec:+${r.adjustValue}`,
        });
      }
      continue;
    }

    if (ruleType === "specification" || ruleType === "model") {
      const okBase =
        baseSpecCandidates.length > 0 &&
        baseSpecCandidates.some((v) => matchStringCondition(v, condRaw));

      if (okBase) {
        total += r.adjustValue;
        hits.push({
          id: r.id,
          ruleType: r.ruleType,
          condition: condRaw,
          adjustValue: r.adjustValue,
          label: `${ruleType}:+${r.adjustValue}`,
        });
      }
      continue;
    }
  }

  return { total, hits };
}
