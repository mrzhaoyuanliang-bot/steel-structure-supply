//src/lib/pricing/rules/stripHotRules.ts
import { PriceRuleRow } from "../priceRuleTypes";

export default function stripHotRules(spec: unknown, rules: any[]) {
  let total = 0;
  const hits: unknown[] = [];

  // ✅ thickness/width 兜底：优先 toNum，其次提取字符串内数字
  const t = toNum((spec as any).thickness) ?? extractFirstNumber((spec as any).thickness);
  const w = toNum((spec as any).width) ?? extractFirstNumber((spec as any).width);
  const m = normText((spec as any).material).toUpperCase();

  // ✅ 可控 debug（需要时你再开）
  const DEBUG = process.env.PRICE_RULE_DEBUG === "1";
  if (DEBUG) {
    // 注意：不要打印整个 rules（会爆）
    console.log("[stripHotRules] spec:", { t, w, m, raw: spec });
  }

  for (const r of rules || []) {
    const ruleType = normText((r as any).ruleType);
    const condRaw = normText((r as any).condition);

    /* -----------------------
     * 厚度加价规则
     * ruleType = "thickness"
     * 支持：2.5 / >=2.0 / 2.0-2.3
     * ----------------------- */
    if (ruleType === "thickness") {
      if (t !== null && matchNumberCondition(t, condRaw)) {
        total += Number((r as any).adjustValue || 0);
        hits.push({
          id: (r as any).id,
          ruleType: "thickness",
          condition: condRaw,
          adjustValue: Number((r as any).adjustValue || 0),
        });
      }
    }

    /* -----------------------
     * 宽度加价规则
     * ruleType = "width"
     * 支持：>=600 / >=800
     * ----------------------- */
    if (ruleType === "width") {
      if (w !== null && matchNumberCondition(w, condRaw)) {
        total += Number((r as any).adjustValue || 0);
        hits.push({
          id: (r as any).id,
          ruleType: "width",
          condition: condRaw,
          adjustValue: Number((r as any).adjustValue || 0),
        });
      }
      continue;
    }

    /* -----------------------
     * 材质加价规则
     * ruleType = "material"
     * ----------------------- */
    if (ruleType === "material") {
      if (m && m === condRaw.toUpperCase()) {
        total += Number((r as any).adjustValue || 0);
        hits.push({
          id: (r as any).id,
          ruleType: "material",
          condition: condRaw,
          adjustValue: Number((r as any).adjustValue || 0),
        });
      }
      continue;
    }

    /* -----------------------
     * 自定义规则
     * 支持完整表达式：&& || >= <= !=
     * ----------------------- */
    if (ruleType === "custom") {
      if (matchCustomExpression({ t, w, m }, condRaw)) {
        total += Number((r as any).adjustValue || 0);
        hits.push({
          id: (r as any).id,
          ruleType: "custom",
          condition: condRaw,
          adjustValue: Number((r as any).adjustValue || 0),
        });
      }
      continue;
    }
  }

  return { total, hits };
}

/* -----------------------------------------------------------
   工具函数：归一化文本（去空格、×转*）
 ----------------------------------------------------------- */
function normText(v: any) {
  return String(v ?? "")
    .trim()
    .replace(/[×✕✖]/g, "*");
}

/* -----------------------------------------------------------
   工具函数：提取首个数字
   用途："50*50" -> 50
 ----------------------------------------------------------- */
function extractFirstNumber(s: any) {
  const match = String(s ?? "").match(/\d+/);
  return match ? Number(match[0]) : null;
}

/* -----------------------------------------------------------
   工具函数：安全转数字（失败兜底为 null）
 ----------------------------------------------------------- */
function toNum(v: any) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/* -----------------------------------------------------------
   工具函数：数值条件匹配（支持 > >= <= != ==）
   用途：t>=1.5  w>600
 ----------------------------------------------------------- */
function matchNumberCondition(value: number | null, expr: string): boolean {
  if (value === null) return false;

  // 处理常见的数值比较表达式
  const patterns = [
    /^>\s*(\d+(?:\.\d+)?)/, // >1.5
    /^>=\s*(\d+(?:\.\d+)?)/, // >=1.5
    /^<\s*(\d+(?:\.\d+)?)/, // <1.5
    /^<=\s*(\d+(?:\.\d+)?)/, // <=1.5
    /^!=\s*(\d+(?:\.\d+)?)/, // !=1.5
    /^==\s*(\d+(?:\.\d+)?)/, // ==1.5
  ];

  for (const pattern of patterns) {
    const match = expr.match(pattern);
    if (match) {
      const target = Number(match[1]);
      if (pattern.source.startsWith(">")) return value > target;
      if (pattern.source.startsWith(">=")) return value >= target;
      if (pattern.source.startsWith("<")) return value < target;
      if (pattern.source.startsWith("<=")) return value <= target;
      if (pattern.source.startsWith("!=")) return value !== target;
      if (pattern.source.startsWith("==")) return value === target;
    }
  }

  return false;
}

/* -----------------------------------------------------------
   ✅ 表达式匹配（带安全过滤 + "裸比较默认 t"）
   支持变量：t, w, m
   示例：t>=1.5 && w>600
 ----------------------------------------------------------- */
function matchCustomExpression(
  spec: { t: number | null; w: number | null; m: string },
  rule: string
): boolean {
  // 1) 规范变量名
  let expr = rule
    .replace(/thickness/gi, "t")
    .replace(/width/gi, "w")
    .replace(/material/gi, `"${spec.m}"`);

  // 2) ✅ 裸比较：">=2.0" -> "t>=2.0"
  if (/^(>=|<=|>|<|==|!=)\s*(\d+(?:\.\d+)?)\s*$/.test(expr.trim())) {
    expr = `t${expr}`;
  }

  // 3) ✅ 安全过滤
  const allowed = /^[0-9tw.\s<>=!&|()"+*\-\/]+$/i;
  if (!allowed.test(expr)) {
    console.error("❌ 自定义规则包含非法字符：", rule);
    return false;
  }

  try {
    const fn = new Function("t", "w", "m", `return (${expr});`);
    return !!fn(spec.t, spec.w, spec.m);
  } catch (e) {
    console.error("❌ 自定义规则解析失败：", rule, e);
    return false;
  }
}
