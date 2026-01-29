//src/lib/pricing/rules/pipeRules.ts
import { PriceRuleRow } from "../priceRuleTypes";

export default function pipeRules(spec: unknown, rules: any[]) {
  let total = 0;
  const hits: unknown[] = [];

  const t = String((spec as any).thickness); // 壁厚
  const size = String((spec as any).size || ""); // 50*50
  const w = String((spec as any).width || ""); // 用于矩管
  const h = String((spec as any).height || ""); // 用于矩管
  const mat = String((spec as any).material || "").toUpperCase();

  for (const r of rules) {
    const cond = String((r as any).condition).trim();

    /* -----------------------
     * 壁厚加价（ruleType = "thickness"）
     * ----------------------- */
    if ((r as any).ruleType === "thickness") {
      if (t === cond) {
        total += (r as any).adjustValue;
        hits.push({
          id: (r as any).id,
          type: "thickness",
          label: `壁厚 ${cond}`,
          adjustValue: (r as any).adjustValue,
        });
      }
    }

    /* -----------------------
     * 尺寸加价（ruleType = "size"）
     * 支持：
     *   - 50*50
     *   - 40*80
     *   - "50*50 或 40*80" 等你未来扩展
     * ----------------------- */
    if ((r as any).ruleType === "size") {
      if (size === cond) {
        total += (r as any).adjustValue;
        hits.push({
          id: (r as any).id,
          type: "size",
          label: `尺寸 ${cond}`,
          adjustValue: (r as any).adjustValue,
        });
      }
    }

    /* -----------------------
     * 宽高加价（矩形管）
     * ruleType = "width" / "height"
     * ----------------------- */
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

    /* -----------------------
     * 材质加价（未来管类可能会有材质要求）
     * ----------------------- */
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

    /* -----------------------
     * 自定义（支持表达式）
     * 例：
     *   t>=1.5
     *   width>=50
     *   h>80
     *   size=="50*50"
     * ----------------------- */
    if ((r as any).ruleType === "custom") {
      const rule = cond.replace(/\s+/g, "");

      if (matchExpression({ t, size, w, h, mat }, rule)) {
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

/**
 * 自定义表达式解析
 *
 * 支持变量：
 *   t - 壁厚
 *   size - 尺寸（字符串）
 *   w - 宽度
 *   h - 高度
 *   mat - 材质
 */
function matchExpression(spec: unknown, rule: string) {
  const t = Number((spec as any).t);
  const w = Number((spec as any).w);
  const h = Number((spec as any).h);
  const size = String((spec as any).size);
  const mat = String((spec as any).mat);

  // 替换表达式变量
  const expr = rule
    .replace(/thickness/gi, "t")
    .replace(/width/gi, "w")
    .replace(/height/gi, "h")
    .replace(/size/gi, `"${size}"`)
    .replace(/material/gi, `"${mat}"`);

  try {
    const fn = new Function("t", "w", "h", "size", "mat", `return (${expr});`);
    return fn(t, w, h, size, mat);
  } catch (e) {
    console.error("❌ 管类自定义规则解析失败：", rule);
    return false;
  }
}
