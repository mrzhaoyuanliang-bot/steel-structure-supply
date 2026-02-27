// src/lib/pricing/rules/zSteelRules.ts
import { PriceRuleRow } from "../priceRuleTypes";

/**
 * ✅ Z 型钢规则：同 C 型钢（model / thickness）
 */
export default function zSteelRules(spec: unknown, rules: PriceRuleRow[]) {
  let total = 0;
  const hits: PriceRuleRow[] = [];

  const specRecord =
    spec && typeof spec === "object" ? (spec as Record<string, unknown>) : {};
  const model = String(specRecord.model ?? specRecord.spec ?? "").trim();
  const thickness = String(specRecord.thickness ?? "").trim();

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
