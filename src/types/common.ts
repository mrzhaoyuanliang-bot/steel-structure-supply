// 通用类型定义，用于提高类型安全性

// 基础数据类型
export type StringOrNull = string | null;
export type NumberOrNull = number | null;
export type BooleanOrNull = boolean | null;

// API 响应类型
export interface ApiResponse<T = unknown> {
  ok: boolean;
  data?: T;
  msg?: string;
  error?: string;
  items?: T;
}

// 规格相关类型
export interface SpecData {
  thickness?: StringOrNull;
  width?: StringOrNull;
  material?: StringOrNull;
  model?: StringOrNull;
  specification?: StringOrNull;
  spec?: StringOrNull;
  stripWidth?: NumberOrNull;
  stripSpec?: StringOrNull;
  specFull?: StringOrNull;
  weight?: NumberOrNull;
  weightPerMeter?: NumberOrNull;
  weightPerPiece?: NumberOrNull;
  pieceLengthM?: NumberOrNull;
}

// 价格规则类型
export interface PriceRuleData {
  id: number;
  productType: string;
  ruleType: string;
  condition: string; // priceRules.ts 期望 string 类型
  adjustValue: number;
  remark: string; // priceRules.ts 期望 string 类型
  isActive: boolean;
  sourceType?: StringOrNull;
  sourceName?: StringOrNull;
  updatedAt: Date;
}

// 基础价格类型
export interface BasePriceData {
  id: number;
  productType: string;
  factory: string;
  basePrice: number;
  includeTax: boolean;
  discountRate: number;
  warehouseName?: StringOrNull;
  latitude?: NumberOrNull;
  longitude?: NumberOrNull;
  profitWithTax: number;
  profitWithoutTax: number;
  updatedAt: Date;
  specJson?: unknown;
  specGeneratedAt?: Date | null;
}

// 价格计算结果类型
export interface PriceCalculationResult {
  costTaxIncluded: number;
  costNet: number;
  basePrice: number;
  ruleAdd: number;
  profitAdd: number;
  taxRate: number;
  isInputTaxIncluded: boolean;
  ruleHits: unknown[];
  totalAdjust: number;
}

// 收藏相关类型
export interface FavoriteItem {
  id: number;
  userId?: string;
  productType: string;
  spec: string;
  thickness?: StringOrNull;
  material?: StringOrNull;
  factory?: StringOrNull;
  createdAt: Date;
}

// 供应商类型
export interface SupplierData {
  id: number;
  name: string;
  shortName?: StringOrNull;
  contactPhone?: StringOrNull;
  warehouseName?: StringOrNull;
  warehouseAddr?: StringOrNull;
  latitude?: NumberOrNull;
  longitude?: NumberOrNull;
  isActive?: boolean;
  createdAt?: Date;
}

// 工具函数类型
export type SafeInput = string | number | boolean | null | undefined;

// 类型守卫函数
export function isString(value: unknown): value is string {
  return typeof value === "string";
}

export function isNumber(value: unknown): value is number {
  return typeof value === "number" && !isNaN(value);
}

export function isBoolean(value: unknown): value is boolean {
  return typeof value === "boolean";
}

export function isStringOrNull(value: unknown): value is string | null {
  return value === null || isString(value);
}

export function isNumberOrNull(value: unknown): value is number | null {
  return value === null || isNumber(value);
}

// 安全类型转换函数
export function safeToString(value: SafeInput): string {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

export function safeToNumber(value: SafeInput, fallback: number = 0): number {
  if (value === null || value === undefined) return fallback;
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

export function safeToBoolean(value: SafeInput): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const lower = value.toLowerCase().trim();
    return lower === "true" || lower === "1" || lower === "yes";
  }
  if (typeof value === "number") return value !== 0;
  return Boolean(value);
}

// 数据库查询条件类型
export interface QueryCondition {
  where?: Record<string, unknown>;
  orderBy?: Array<Record<string, "asc" | "desc">>;
  take?: number;
  skip?: number;
  select?: Record<string, boolean>;
}

// 分页类型
export interface PaginationParams {
  page?: number;
  limit?: number;
  offset?: number;
}

export interface PaginatedResponse<T> extends ApiResponse<T[]> {
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

// 列表响应类型
export interface ListResponse<T> {
  ok: boolean;
  items?: T[];
  msg?: string;
}
