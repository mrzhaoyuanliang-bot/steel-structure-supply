// 单条带钢规格价格记录
export interface StripHotSpecItem {
  thickness: number; // 厚度 mm，例如 2.0
  width: number; // 宽度 mm，例如 295
  material: string; // 材质，例如 "Q235"

  // 成本信息（不含利润）
  costTaxIncluded: number; // 含税成本价（元/吨）
  costNet: number; // 不含税成本价（元/吨）

  // 规则相关（方便调试，也方便以后 AI 解释报价用）
  totalAdjust: number; // 这一规格相对于基础规格的“成本加价”总额
  ruleHits: {
    ruleId: number;
    ruleType: "thickness" | "width" | "material" | "usage" | "custom";
    condition: string | null;
    adjustValue: number;
  }[];

  // 元信息（可选）
  basePriceId: number; // 使用的 product_base_price.id
  generatedAt: string; // ISO 时间字符串
}
