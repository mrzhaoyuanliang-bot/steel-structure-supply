// src/lib/pricing/priceRuleTypes.ts

/**
 * PriceRuleRow 用于 “统一规则引擎 applyPriceRules”
 *
 * 注意：
 *  - ruleType: string
 *  - condition: string（必须是 string，不允许 null）
 *  - adjustValue: number
 *
 * generate-matrix / price-preview 会把 DB 值 ProductPriceRuleRow（string|null）转成 PriceRuleRow（string）
 */
export interface PriceRuleRow {
  id?: number; // DB 有就传，没有也不影响
  productType: string;
  ruleType: string;
  condition: string; // ❗最终规则引擎必须是 string
  adjustValue: number;
  remark?: string | null;
  isActive?: boolean;
  sourceType?: string | null;
  sourceName?: string | null;
  updatedAt?: Date;
}
