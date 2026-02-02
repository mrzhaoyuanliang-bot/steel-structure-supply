// src/lib/pricing/rules/galvanizedStripRules.ts
import { PriceRuleRow } from "../priceRuleTypes";

/**
 * ⭐ 镀锌带钢规则（strip_galvanized）
 * 支持字段：
 *   - thickness   厚度（支持：1.5 / >=1.5 / 1.2-1.8）
 *   - width       宽度（支持：375 / >355 / <=355 / 355-415）
 *   - material    材质（Q195/Q235/Q355）
 *   - zinc        锌层（支持：60 / >=120）
 *   - custom      自定义表达式（例：zinc>=120 && t<1.5）
 */
export default function galvanizedStripRules(spec: unknown, rules: PriceRuleRow[]) {
  let total = 0;
  const hits: unknown[] = [];

  const specRecord =
    spec && typeof spec === "object" ? (spec as Record<string, unknown>) : {};

  // ✅ 数值化（兼容 "2." / "375" / 375）
  const t = toNumLoose(specRecord.thickness);
  const w = toNumLoose(specRecord.width);
  const mat = String(specRecord.material ?? "")
    .trim()
    .toUpperCase();
  const zinc = toNumLoose(specRecord.zinc) ?? 0;

  for (const r of rules || []) {
    const ruleType = String(r.ruleType ?? "").trim();
    const condRaw = String(r.condition ?? "").trim();

    // -------------------------
    // thickness：支持区间/比较符/纯数字
    // -------------------------
    if (ruleType === "thickness") {
      if (t != null && matchNumberCondition(t, condRaw)) {
        total += Number(r.adjustValue || 0);
        hits.push({
          ...r,
          label: `厚度 ${condRaw}`,
        });
      }
      continue;
    }

    // -------------------------
    // width：支持 >355 / 355-415 / <=355 / 375
    // -------------------------
    if (ruleType === "width") {
      if (w != null && matchNumberCondition(w, condRaw)) {
        total += Number(r.adjustValue || 0);
        hits.push({
          ...r,
          label: `宽度 ${condRaw}`,
        });
      }
      continue;
    }

    // -------------------------
    // material：字符串匹配
    // -------------------------
    if (ruleType === "material") {
      if (mat && mat === condRaw.toUpperCase()) {
        total += Number(r.adjustValue || 0);
        hits.push({
          ...r,
          label: `材质 ${condRaw}`,
        });
      }
      continue;
    }

    // -------------------------
    // zinc：支持 >=120 等
    // -------------------------
    if (ruleType === "zinc") {
      if (matchNumberCondition(Number(zinc || 0), condRaw)) {
        total += Number(r.adjustValue || 0);
        hits.push({
          ...r,
          label: `锌层 ${condRaw}`,
        });
      }
      continue;
    }

    // -------------------------
    // custom：保留你原来的强容错
    // -------------------------
    if (ruleType === "custom") {
      if (matchExpression({ t, w, mat, zinc }, condRaw, r)) {
        total += Number(r.adjustValue || 0);
        hits.push({
          ...r,
          label: `自定义规则：${condRaw}`,
        });
      }
      continue;
    }
  }

  return { total, hits };
}

/** 允许 "2." / " 375 " / 375 */
function toNumLoose(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  if (!s) return null;
  const s2 = s.endsWith(".") ? s.slice(0, -1) : s;
  const n = Number(s2);
  return Number.isFinite(n) ? n : null;
}

/**
 * ✅ 支持：
 * - <=355 / <355 / >=355 / >355
 * - 355-415 / 355~415 / 355—415 / 355–415
 * - 纯数字：375
 */
function matchNumberCondition(value: number, cond: string): boolean {
  const c = String(cond ?? "")
    .trim()
    .replace(/\s+/g, "");
  if (!c) return false;

  // 比较符：<=355 / >=355 / <355 / >355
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

  // 区间：355-415 / 355~415 / 355—415 / 355–415
  m = c.match(/^(\d+(\.\d+)?)(-|~|—|–)(\d+(\.\d+)?)$/);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[4]);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
    const min = Math.min(a, b);
    const max = Math.max(a, b);
    return value >= min && value <= max;
  }

  // 纯数字：按等于
  m = c.match(/^(\d+(\.\d+)?)$/);
  if (m) {
    const x = Number(m[1]);
    if (!Number.isFinite(x)) return false;
    return Math.abs(value - x) < 1e-9;
  }

  return false;
}

/**
 * custom 解析（强容错 + 强输出）
 * 目的：
 * 1) 自动纠正常见手误（=> / =< / 单等号 / mat 不加引号）
 * 2) 一旦失败，直接打印可复制的 JSON（包含 rule/expr/id）
 */
function matchExpression(spec: unknown, rule: string, row?: PriceRuleRow): boolean {
  const specRecord =
    spec && typeof spec === "object" ? (spec as Record<string, unknown>) : {};
  const t = Number(specRecord.t);
  const w = Number(specRecord.w);
  const mat = String(specRecord.mat ?? "");
  const zinc = Number(specRecord.zinc ?? 0);

  let expr = String(rule ?? "").trim();

  // ---- 0) 去掉外层 "return" / 末尾分号
  expr = expr.replace(/^\s*return\s+/i, "").replace(/;+\s*$/, "");

  // ---- 1) 全角符号兜底
  expr = expr
    .replace(/（/g, "(")
    .replace(/）/g, ")")
    .replace(/，/g, ",")
    .replace(/；/g, ";")
    .replace(/＝/g, "=")
    .replace(/＞/g, ">")
    .replace(/＜/g, "<")
    .replace(/！/g, "!");

  // ---- 2) 变量名归一化
  expr = expr
    .replace(/thickness/gi, "t")
    .replace(/width/gi, "w")
    .replace(/material/gi, "mat")
    .replace(/\bzinc\b/gi, "zinc");

  // ---- 3) 纠正常见手误：=> / =<
  expr = expr.replace(/=>/g, ">=").replace(/=</g, "<=");

  // ---- 4) 单等号 = 纠正成 ==（排除 >= <= != ==）
  expr = expr.replace(/([^=!<>])=([^=])/g, "$1==$2");

  // ---- 5) mat 比较没加引号
  expr = expr.replace(/\bmat\s*==\s*(Q\d+)\b/gi, 'mat=="$1"');
  expr = expr.replace(/\bmat\s*=\s*(Q\d+)\b/gi, 'mat=="$1"');

  // ---- 6) 白名单
  const allowed = /^[0-9a-zA-Z_\s\.\(\)\[\]"'=!<>+\-*/%&|?:,]+$/;
  if (!allowed.test(expr)) {
    console.error(
      "❌ 镀锌带钢 custom 含非法字符(JSON):\n" +
        JSON.stringify(
          { id: row?.id, rule, expr, reason: "contains illegal chars" },
          null,
          2
        )
    );
    return false;
  }

  try {
    const fn = new Function("t", "w", "mat", "zinc", "return (" + expr + ");");
    return !!fn(t, w, mat, zinc);
  } catch (err: unknown) {
    console.error(
      "❌ 镀锌带钢 custom 解析失败(JSON):\n" +
        JSON.stringify(
          { id: row?.id, rule, expr, err: String(err instanceof Error ? err.message : err) },
          null,
          2
        )
    );
    return false;
  }
}
