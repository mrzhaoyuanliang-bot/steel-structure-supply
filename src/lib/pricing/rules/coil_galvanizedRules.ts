//src/lib/pricing/rules/coil_galvanizedRules.ts
import { PriceRuleRow } from "../priceRuleTypes";

type LooseRecord = Record<string, unknown>;

const asRecord = (value: unknown): LooseRecord | null =>
  value && typeof value === "object" ? (value as LooseRecord) : null;

export default function coilGalvanizedRules(spec: unknown, rules: PriceRuleRow[]) {
  let total = 0;
  const hits = [];

  const specRecord = asRecord(spec) || {};
  const thickness = String(specRecord.thickness ?? "");
  const width = String(specRecord.width ?? "");
  const material = String(specRecord.material ?? "");

  for (const r of rules) {
    if (r.ruleType === "thickness" && thickness === r.condition) {
      total += r.adjustValue;
      hits.push(r);
    }
    if (r.ruleType === "width" && width === r.condition) {
      total += r.adjustValue;
      hits.push(r);
    }
    if (r.ruleType === "material" && material === r.condition) {
      total += r.adjustValue;
      hits.push(r);
    }
  }

  return { total, hits };
}
