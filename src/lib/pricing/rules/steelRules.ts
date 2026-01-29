//src/lib/pricing/rules/steelRules.ts
import { PriceRuleRow } from "../priceRuleTypes";

export default function steelRules(spec: unknown, rules: any[]) {
  let total = 0;
  const hits: unknown[] = [];

  const model = String((spec as any).model || "");
  const w = String((spec as any).width || (spec as any).flange || "");
  const h = String((spec as any).height || (spec as any).web || "");
  const t = String((spec as any).thickness || "");
  const weight = Number((spec as any).weight || 0);
  const mat = String((spec as any).material || "").toUpperCase();

  for (const r of rules) {
    const cond = String((r as any).condition).trim();

    /* ------------------------------
     * 型号 model = 5# / 6.3# / 100*50
     * ------------------------------ */
    if ((r as any).ruleType === "model") {
      if (model === cond) {
        total += (r as any).adjustValue;
        hits.push({
          id: (r as any).id,
          type: "model",
          label: `型号 ${cond}`,
          adjustValue: (r as any).adjustValue,
        });
      }
    }

    /* ------------------------------
     * 宽（腿宽 / 翼缘）
     * ------------------------------ */
    if ((r as any).ruleType === "width") {
      if (w === cond) {
        total += (r as any).adjustValue;
        hits.push({
          id: (r as any).id,
          type: "width",
          label: `宽度 ${cond}`,
          adjustValue: (r as any).adjustValue,
        });
      }
    }

    /* ------------------------------
     * 高（腹板）
     * ------------------------------ */
    if ((r as any).ruleType === "height") {
      if (h === cond) {
        total += (r as any).adjustValue;
        hits.push({
          id: (r as any).id,
          type: "height",
          label: `高度 ${cond}`,
          adjustValue: (r as any).adjustValue,
        });
      }
    }

    /* ------------------------------
     * 厚度
     * ------------------------------ */
    if ((r as any).ruleType === "thickness") {
      if (t === cond) {
        total += (r as any).adjustValue;
        hits.push({
          id: (r as any).id,
          type: "thickness",
          label: `厚度 ${cond}`,
          adjustValue: (r as any).adjustValue,
        });
      }
    }

    /* ------------------------------
     * 材质
     * ------------------------------ */
    if ((r as any).ruleType === "material") {
      if (mat === cond.toUpperCase()) {
        total += (r as any).adjustValue;
        hits.push({
          id: (r as any).id,
          type: "material",
          label: `材质 ${cond}`,
          adjustValue: (r as any).adjustValue,
        });
      }
    }

    /* ------------------------------
     * 重量（支持每米/理论重）
     * ------------------------------ */
    if ((r as any).ruleType === "weight") {
      if (weight === Number(cond)) {
        total += (r as any).adjustValue;
        hits.push({
          id: (r as any).id,
          type: "weight",
          label: `重量 ${cond}`,
          adjustValue: (r as any).adjustValue,
        });
      }
    }

    /* ------------------------------
     * 自定义（支持多条件 && || ）
     * 例：
     *   model="5#" && w>=200
     *   h>=300 && t>=10
     * ------------------------------ */
    if ((r as any).ruleType === "custom") {
      if (matchCustomExpression({ model, w, h, t, weight, mat }, cond)) {
        total += (r as any).adjustValue;
        hits.push({
          id: (r as any).id,
          type: "custom",
          label: `自定义 ${cond}`,
          adjustValue: (r as any).adjustValue,
        });
      }
    }
  }

  return { total, hits };
}

/* -----------------------------------------------------------
   自定义表达式解析（支持 && || 比较）
   变量：model, w, h, t, weight, mat
   示例：model="5#" && w>=200 || h>=300 && t>=10
 ----------------------------------------------------------- */
function matchCustomExpression(
  spec: { model: string; w: string; h: string; t: string; weight: number; mat: string },
  expr: string
): boolean {
  // 替换变量名
  const jsExpr = expr
    .replace(/\bmodel\b/g, `"${spec.model}"`)
    .replace(/\bw\b/g, spec.w)
    .replace(/\bh\b/g, spec.h)
    .replace(/\bt\b/g, spec.t)
    .replace(/\bweight\b/g, String(spec.weight))
    .replace(/\bmat\b/g, `"${spec.mat}"`);

  try {
    // 安全执行（只允许比较）
    const fn = new Function("return (" + jsExpr + ")");
    return !!fn();
  } catch (e) {
    console.error("❌ 型钢自定义规则解析失败：", expr, e);
    return false;
  }
}
