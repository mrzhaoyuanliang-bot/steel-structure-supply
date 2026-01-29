// src/lib/pricing/rules/cSteelRules.ts
import { PriceRuleRow } from "../priceRuleTypes";

/**
 * ✅ C 型钢规则（新）：按 model / thickness 做加减
 * - model: "80*40*20"
 * - thickness: "2.5"
 *
 * 你以后要对某个型号单独加价、或对某个厚度加价，都能用这一套。
 */
export default function cSteelRules(spec: unknown, rules: PriceRuleRow[]) {
  let total = 0;
  const hits: PriceRuleRow[] = [];

  const model = String((spec as any).model ?? (spec as any).spec ?? "").trim();
  const thickness = String((spec as any).thickness ?? "").trim();

  for (const r of rules) {
    if (r.ruleType === "model" && model && model === String(r.condition).trim()) {
      total += r.adjustValue;
      hits.push(r);
    }
    if (r.ruleType === "thickness" && thickness && thickness === String(r.condition).trim()) {
      total += r.adjustValue;
      hits.push(r);
    }
  }

  return { total, hits };
}
