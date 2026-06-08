// src/lib/pricing/priceEngine.ts
import { applyPriceRules } from "@/lib/pricing/priceRules";
import { PriceRuleRow } from "@/lib/pricing/priceRuleTypes";

/**
 * 钢铁行业取整规则：个位 <3 舍去，>=3 进到下一个 10
 */
export function steelRound(num: number): number {
  const integerPart = Math.floor(num);
  const unitDigit = integerPart % 10;
  const tenPart = Math.floor(integerPart / 10) * 10;
  return unitDigit < 3 ? tenPart : tenPart + 10;
}

export const SURCHARGE_RATE = 1.0033;

export function toNumberOrNull(v: unknown) {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function cleanStrOrNull(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  if (!s) return null;
  const lower = s.toLowerCase();
  if (lower === "undefined" || lower === "null") return null;
  return s;
}

export type BasePriceRowLike = {
  basePrice: number | null;
  profitWithTax: number | null;
  profitWithoutTax: number | null;
  discountRate: number | null; // 这里你实际当“税点”用
  includeTax: boolean | null; // 进价是否含税
};

export type PriceEngineInputSpec = {
  thickness?: unknown;
  width?: unknown;
  material?: unknown;
  usage?: unknown;
};

export function computePriceByEngine(params: {
  productType: string;
  spec: PriceEngineInputSpec;
  base: BasePriceRowLike;
  rules: PriceRuleRow[];
}) {
  const { productType, spec, base, rules } = params;

  // ① 规则加价
  const { total: ruleAdd, hits } = applyPriceRules(productType, spec, rules);

  // ② 基础参数
  const basePrice = Number(base.basePrice ?? 0);
  const profitAdd = Number(base.profitWithTax ?? 0);
  const profitNoTaxAdd = Number(base.profitWithoutTax ?? 0);
  const taxRate = Number(base.discountRate ?? 0.08); // 你这里叫 discountRate，但逻辑当“税点”
  const isInputTaxIncluded = base.includeTax ?? true;

  // ③ 核心公式（与 generate-matrix 完全一致）
  let rawTaxIncluded = 0;
  let rawNet = 0;

  if (isInputTaxIncluded) {
    rawTaxIncluded = (basePrice + ruleAdd + profitAdd) * SURCHARGE_RATE;
    rawNet = (basePrice + ruleAdd) * (1 - taxRate) + profitNoTaxAdd;
  } else {
    rawTaxIncluded = (basePrice + ruleAdd + profitAdd) / (1 - taxRate);
    rawNet = basePrice + ruleAdd + profitNoTaxAdd;
  }

  // ④ 钢铁取整
  const finalTaxIncluded = steelRound(rawTaxIncluded);
  const finalNet = steelRound(rawNet);

  return {
    basePrice,
    profitAdd,
    profitNoTaxAdd,
    taxRate,
    isInputTaxIncluded,
    ruleAdd,
    hits,
    rawTaxIncluded: Number(rawTaxIncluded.toFixed(2)),
    rawNet: Number(rawNet.toFixed(2)),
    finalTaxIncluded,
    finalNet,
  };
}
