// src/lib/market/types.ts
export type MarketDirection = "up" | "down" | "flat";
export type MarketBias = "bullish" | "bearish" | "neutral";
export type DisturbanceLevel = "low" | "medium" | "high";
export type MarketRole = "trader" | "processor" | "project";
export type MarketTimeRange = "7d" | "30d" | "90d";

export type MarketCommodityKey =
  | "sxt-index"
  | "hot-strip"
  | "galvanized-strip"
  | "galvanized-coil"
  | "color-coil"
  | "c-steel"
  | "z-steel"
  | "steel-billet";

export type MarketCommodityItem = {
  key: MarketCommodityKey;
  name: string;
  latestValue: number;
  unit: string;
  delta: number;
  updatedAt: string;
  direction: MarketDirection;
};

export type MarketTrendPoint = {
  date: string;
  label: string;
  value: number;
};

export type MarketTrendSeries = {
  commodityKey: MarketCommodityKey;
  range: MarketTimeRange;
  points: MarketTrendPoint[];
};

export type PolicyImpactItem = {
  id: string;
  title: string;
  source: string;
  publishedAt: string;
  region: string;
  products: string[];
  bias: MarketBias;
  summary: string;
};

export type PolicyImpactSummary = {
  level: DisturbanceLevel;
  mainRegions: string[];
  bias: MarketBias;
  updatedAt: string;
};

export type RoleAdvice = {
  role: MarketRole;
  title: string;
  recommendation: string;
};

export type AiMarketAnalysis = {
  updatedAt: string;
  conclusion: string;
  logicPoints: string[];
  roleAdvice: RoleAdvice[];
};

export type MarketPageData = {
  overview: MarketCommodityItem[];
  trends: Record<MarketCommodityKey, Record<MarketTimeRange, MarketTrendPoint[]>>;
  impacts: {
    summary: PolicyImpactSummary;
    items: PolicyImpactItem[];
  };
  analysis: AiMarketAnalysis;
};
