// 重构后的价格计算引擎
import {
  PriceCalculationResult,
  PriceRuleData,
  SpecData,
  BasePriceData,
  safeToNumber,
  safeToBoolean,
} from "@/types/common";
import { applyPriceRules } from "./priceRules";

/**
 * 价格计算配置
 */
export interface PricingConfig {
  basePrice: number;
  profitWithTax: number;
  profitWithoutTax: number;
  taxRate: number;
  includeTax: boolean;
  surchargeRate?: number;
}

/**
 * 价格计算输入
 */
export interface PricingInput {
  config: PricingConfig;
  spec: SpecData;
  productType: string;
  rules: PriceRuleData[];
}

/**
 * 价格计算策略接口
 */
export interface PricingStrategy {
  calculate(input: PricingInput): PriceCalculationResult;
  canHandle(productType: string): boolean;
}

/**
 * 标准价格计算策略
 */
export class StandardPricingStrategy implements PricingStrategy {
  private readonly DEFAULT_SURCHARGE_RATE = 1.0033;

  canHandle(_productType: string): boolean {
    void _productType;
    return true; // 标准策略处理所有产品类型
  }

  calculate(input: PricingInput): PriceCalculationResult {
    const { config, spec, rules } = input;

    // 1. 计算规则加价
    const { total: ruleAdd, hits } = applyPriceRules(input.productType, spec, rules);

    // 2. 计算基础价格
    const basePrice = safeToNumber(config.basePrice, 0);
    const profitAdd = safeToNumber(config.profitWithTax, 0);
    const profitNoTaxAdd = safeToNumber(config.profitWithoutTax, 0);
    const taxRate = safeToNumber(config.taxRate, 0.08);
    const isInputTaxIncluded = safeToBoolean(config.includeTax);
    const surchargeRate = safeToNumber(config.surchargeRate, this.DEFAULT_SURCHARGE_RATE);

    // 3. 应用价格公式
    let rawTaxIncluded = 0;
    let rawNet = 0;

    if (isInputTaxIncluded) {
      rawTaxIncluded = (basePrice + ruleAdd + profitAdd) * surchargeRate;
      rawNet = (basePrice + ruleAdd) * (1 - taxRate) + profitNoTaxAdd;
    } else {
      rawTaxIncluded = (basePrice + ruleAdd + profitAdd) / (1 - taxRate);
      rawNet = basePrice + ruleAdd + profitNoTaxAdd;
    }

    // 4. 钢铁行业取整
    const finalTaxIncluded = this.steelRound(rawTaxIncluded);
    const finalNet = this.steelRound(rawNet);

    return {
      costTaxIncluded: finalTaxIncluded,
      costNet: finalNet,
      basePrice,
      ruleAdd,
      profitAdd,
      taxRate,
      isInputTaxIncluded,
      ruleHits: hits,
      totalAdjust: ruleAdd + profitAdd,
    };
  }

  /**
   * 钢铁行业取整规则
   * 个位 < 3 舍去，个位 >= 3 进位
   */
  private steelRound(num: number): number {
    const integerPart = Math.floor(num);
    const unitDigit = integerPart % 10;
    const tenPart = Math.floor(integerPart / 10) * 10;

    if (unitDigit < 3) return tenPart;
    return tenPart + 10;
  }
}

/**
 * C/Z型钢价格计算策略（特殊处理）
 */
export class CZSteelPricingStrategy implements PricingStrategy {
  private readonly standardStrategy = new StandardPricingStrategy();

  canHandle(productType: string): boolean {
    return productType === "c_steel" || productType === "z_steel";
  }

  calculate(input: PricingInput): PriceCalculationResult {
    // C/Z型钢使用标准计算，但可能有特殊逻辑
    const result = this.standardStrategy.calculate(input);

    // 这里可以添加C/Z型钢的特殊处理逻辑
    // 例如：不同的利润率、特殊的税费计算等

    return result;
  }
}

/**
 * 带钢/卷类价格计算策略
 */
export class StripPricingStrategy implements PricingStrategy {
  private readonly standardStrategy = new StandardPricingStrategy();

  canHandle(productType: string): boolean {
    return productType.startsWith("strip_") || productType.startsWith("coil_");
  }

  calculate(input: PricingInput): PriceCalculationResult {
    // 带钢类产品的特殊处理
    const result = this.standardStrategy.calculate(input);

    // 这里可以添加带钢类的特殊处理逻辑
    // 例如：宽度相关的加价、厚度相关的调整等

    return result;
  }
}

/**
 * 价格计算引擎
 */
export class PricingEngine {
  private strategies: PricingStrategy[] = [
    new CZSteelPricingStrategy(),
    new StripPricingStrategy(),
    new StandardPricingStrategy(), // 默认策略，放在最后
  ];

  /**
   * 计算价格
   */
  calculate(input: PricingInput): PriceCalculationResult {
    const strategy = this.findStrategy(input.productType);
    return strategy.calculate(input);
  }

  /**
   * 批量计算价格
   */
  calculateBatch(inputs: PricingInput[]): PriceCalculationResult[] {
    return inputs.map((input) => this.calculate(input));
  }

  /**
   * 批量计算规格矩阵
   */
  calculateMatrix(
    config: PricingConfig,
    specs: SpecData[],
    productType: string,
    rules: PriceRuleData[]
  ): PriceCalculationResult[] {
    const inputs = specs.map((spec) => ({
      config,
      spec,
      productType,
      rules,
    }));

    return this.calculateBatch(inputs);
  }

  /**
   * 查找合适的计算策略
   */
  private findStrategy(productType: string): PricingStrategy {
    const strategy = this.strategies.find((s) => s.canHandle(productType));
    return strategy || this.strategies[this.strategies.length - 1];
  }

  /**
   * 添加新的计算策略
   */
  addStrategy(strategy: PricingStrategy): void {
    this.strategies.unshift(strategy); // 添加到前面，优先级更高
  }
}

/**
 * 创建价格配置
 */
export function createPricingConfig(basePriceData: BasePriceData): PricingConfig {
  return {
    basePrice: basePriceData.basePrice,
    profitWithTax: basePriceData.profitWithTax || 0,
    profitWithoutTax: basePriceData.profitWithoutTax || 0,
    taxRate: basePriceData.discountRate || 0.08,
    includeTax: basePriceData.includeTax,
  };
}

/**
 * 默认价格引擎实例
 */
export const defaultPricingEngine = new PricingEngine();

/**
 * 便捷的价格计算函数
 */
export function calculatePrice(
  basePriceData: BasePriceData,
  spec: SpecData,
  productType: string,
  rules: PriceRuleData[]
): PriceCalculationResult {
  const config = createPricingConfig(basePriceData);

  return defaultPricingEngine.calculate({
    config,
    spec,
    productType,
    rules,
  });
}

/**
 * 验证价格计算结果
 */
export function validatePriceResult(result: PriceCalculationResult): {
  isValid: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  if (result.costTaxIncluded < 0) {
    errors.push("含税价不能为负数");
  }

  if (result.costNet < 0) {
    errors.push("不含税价不能为负数");
  }

  if (result.basePrice < 0) {
    errors.push("基础价不能为负数");
  }

  if (result.taxRate < 0 || result.taxRate > 1) {
    errors.push("税率必须在0-1之间");
  }

  if (result.costTaxIncluded > 0 && result.costNet > 0) {
    const ratio = result.costNet / result.costTaxIncluded;
    if (result.isInputTaxIncluded && ratio > 0.95) {
      errors.push("不含税价与含税价比例异常");
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}
