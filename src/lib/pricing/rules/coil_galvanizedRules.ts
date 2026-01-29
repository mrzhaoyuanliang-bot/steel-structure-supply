//src/lib/pricing/rules/coil_galvanizedRules.ts
import { PriceRuleRow } from "../priceRuleTypes";

export default function coilGalvanizedRules(spec: unknown, rules: PriceRuleRow[]) {
  let total = 0;
  const hits = [];

  for (const r of rules) {
    if (
      (r as any).ruleType === "thickness" &&
      String((spec as any).thickness) === (r as any).condition
    ) {
      total += (r as any).adjustValue;
      hits.push(r);
    }
    if ((r as any).ruleType === "width" && String((spec as any).width) === (r as any).condition) {
      total += r.adjustValue;
      hits.push(r);
    }
    if ((r as any).ruleType === "material" && (spec as any).material === (r as any).condition) {
      total += (r as any).adjustValue;
      hits.push(r);
    }
  }

  return { total, hits };
}
