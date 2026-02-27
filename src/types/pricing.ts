// src/types/pricing.ts

export type ProductCategory = "flat" | "pipe" | "profile";

export interface QueryParams {
  /** 产品编码：strip_hot / pipe_square / angle_steel 等 */
  productCode: string;

  /** 通用参数 */
  thickness?: number;

  /** 板材宽度 */
  width?: number;

  /** 管材边长（方管/矩管） */
  side?: number;

  /** 型钢型号（5# / 10# 等） */
  model?: string;
}

export interface QuoteResult {
  warehouseName: string;
  priceTax: number;
  priceNet: number;
  stockStatus: string;
  updatedAt: string;
}
