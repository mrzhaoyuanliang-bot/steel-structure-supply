// src/lib/market/mock.ts
import type {
  AiMarketAnalysis,
  MarketCommodityItem,
  MarketCommodityKey,
  MarketPageData,
  MarketTimeRange,
  PolicyImpactItem,
  PolicyImpactSummary,
} from "@/lib/market/types";

const overview: MarketCommodityItem[] = [
  {
    key: "hot-strip",
    name: "热轧带钢",
    latestValue: 3560,
    unit: "元/吨",
    delta: 20,
    updatedAt: "今天 10:30",
    direction: "up",
  },
  {
    key: "galvanized-strip",
    name: "镀锌带钢",
    latestValue: 4110,
    unit: "元/吨",
    delta: -10,
    updatedAt: "今天 10:30",
    direction: "down",
  },
  {
    key: "galvanized-coil",
    name: "镀锌卷板",
    latestValue: 4280,
    unit: "元/吨",
    delta: 20,
    updatedAt: "今天 10:30",
    direction: "up",
  },
  {
    key: "color-coil",
    name: "彩涂卷",
    latestValue: 5060,
    unit: "元/吨",
    delta: 0,
    updatedAt: "今天 10:30",
    direction: "flat",
  },
  {
    key: "c-steel",
    name: "C型钢",
    latestValue: 3890,
    unit: "元/吨",
    delta: 10,
    updatedAt: "今天 10:30",
    direction: "up",
  },
  {
    key: "z-steel",
    name: "Z型钢",
    latestValue: 3960,
    unit: "元/吨",
    delta: 0,
    updatedAt: "今天 10:30",
    direction: "flat",
  },
  {
    key: "sxt-index",
    name: "钢信通指数",
    latestValue: 1028.4,
    unit: "点",
    delta: 6.8,
    updatedAt: "今天 10:30",
    direction: "up",
  },
  {
    key: "steel-billet",
    name: "钢坯价格",
    latestValue: 3320,
    unit: "元/吨",
    delta: -20,
    updatedAt: "今天 10:30",
    direction: "down",
  },
];

function buildSeries(
  commodityKey: MarketCommodityKey,
  range: MarketTimeRange,
  values: number[],
  prefix: string
) {
  return values.map((value, index) => ({
    date: `${prefix}-${String(index + 1).padStart(2, "0")}`,
    label: range === "90d" ? `${index + 1}` : `${index + 1}日`,
    value,
  }));
}

const trends: MarketPageData["trends"] = {
  "sxt-index": {
    "7d": buildSeries("sxt-index", "7d", [1018, 1019, 1021, 1020, 1024, 1026, 1028.4], "03"),
    "30d": buildSeries(
      "sxt-index",
      "30d",
      [
        995, 997, 999, 1001, 1000, 1003, 1005, 1007, 1009, 1010, 1012, 1013, 1011, 1014, 1016, 1017,
        1018, 1019, 1020, 1021, 1020, 1022, 1023, 1022, 1024, 1025, 1026, 1027, 1028, 1028.4,
      ],
      "02"
    ),
    "90d": buildSeries(
      "sxt-index",
      "90d",
      Array.from({ length: 90 }, (_, i) => 968 + i * 0.7 + Math.sin(i / 5) * 6),
      "12"
    ),
  },
  "hot-strip": {
    "7d": buildSeries("hot-strip", "7d", [3520, 3520, 3530, 3540, 3550, 3550, 3560], "03"),
    "30d": buildSeries(
      "hot-strip",
      "30d",
      [
        3460, 3460, 3470, 3470, 3480, 3480, 3490, 3490, 3500, 3500, 3490, 3500, 3510, 3510, 3520,
        3520, 3530, 3530, 3540, 3540, 3530, 3540, 3540, 3550, 3550, 3550, 3560, 3560, 3560, 3560,
      ],
      "02"
    ),
    "90d": buildSeries(
      "hot-strip",
      "90d",
      Array.from({ length: 90 }, (_, i) => 3380 + i * 2 + Math.sin(i / 7) * 18),
      "12"
    ),
  },
  "galvanized-strip": {
    "7d": buildSeries("galvanized-strip", "7d", [4130, 4120, 4120, 4110, 4110, 4120, 4110], "03"),
    "30d": buildSeries(
      "galvanized-strip",
      "30d",
      Array.from({ length: 30 }, (_, i) => 4050 + i * 2 + Math.cos(i / 4) * 10),
      "02"
    ),
    "90d": buildSeries(
      "galvanized-strip",
      "90d",
      Array.from({ length: 90 }, (_, i) => 3920 + i * 2.1 + Math.sin(i / 6) * 20),
      "12"
    ),
  },
  "galvanized-coil": {
    "7d": buildSeries("galvanized-coil", "7d", [4230, 4230, 4240, 4250, 4250, 4260, 4280], "03"),
    "30d": buildSeries(
      "galvanized-coil",
      "30d",
      Array.from({ length: 30 }, (_, i) => 4180 + i * 2.8 + Math.sin(i / 4) * 11),
      "02"
    ),
    "90d": buildSeries(
      "galvanized-coil",
      "90d",
      Array.from({ length: 90 }, (_, i) => 4040 + i * 2.6 + Math.cos(i / 8) * 16),
      "12"
    ),
  },
  "color-coil": {
    "7d": buildSeries("color-coil", "7d", [5050, 5050, 5060, 5060, 5050, 5060, 5060], "03"),
    "30d": buildSeries(
      "color-coil",
      "30d",
      Array.from({ length: 30 }, (_, i) => 4990 + i * 2 + Math.sin(i / 5) * 8),
      "02"
    ),
    "90d": buildSeries(
      "color-coil",
      "90d",
      Array.from({ length: 90 }, (_, i) => 4860 + i * 2 + Math.cos(i / 9) * 12),
      "12"
    ),
  },
  "c-steel": {
    "7d": buildSeries("c-steel", "7d", [3850, 3850, 3860, 3870, 3880, 3880, 3890], "03"),
    "30d": buildSeries(
      "c-steel",
      "30d",
      Array.from({ length: 30 }, (_, i) => 3790 + i * 2.8 + Math.sin(i / 4) * 7),
      "02"
    ),
    "90d": buildSeries(
      "c-steel",
      "90d",
      Array.from({ length: 90 }, (_, i) => 3680 + i * 2.2 + Math.cos(i / 7) * 12),
      "12"
    ),
  },
  "z-steel": {
    "7d": buildSeries("z-steel", "7d", [3950, 3950, 3960, 3960, 3960, 3950, 3960], "03"),
    "30d": buildSeries(
      "z-steel",
      "30d",
      Array.from({ length: 30 }, (_, i) => 3880 + i * 2.5 + Math.sin(i / 5) * 6),
      "02"
    ),
    "90d": buildSeries(
      "z-steel",
      "90d",
      Array.from({ length: 90 }, (_, i) => 3760 + i * 2.3 + Math.sin(i / 8) * 10),
      "12"
    ),
  },
  "steel-billet": {
    "7d": buildSeries("steel-billet", "7d", [3360, 3360, 3350, 3340, 3340, 3330, 3320], "03"),
    "30d": buildSeries(
      "steel-billet",
      "30d",
      Array.from({ length: 30 }, (_, i) => 3410 - i * 2.6 + Math.cos(i / 6) * 9),
      "02"
    ),
    "90d": buildSeries(
      "steel-billet",
      "90d",
      Array.from({ length: 90 }, (_, i) => 3500 - i * 1.8 + Math.sin(i / 9) * 14),
      "12"
    ),
  },
};

const impactSummary: PolicyImpactSummary = {
  level: "medium",
  mainRegions: ["唐山", "天津", "邯郸"],
  bias: "neutral",
  updatedAt: "今天 11:00",
};

const impactItems: PolicyImpactItem[] = [
  {
    id: "impact-1",
    title: "唐山部分轧线检修延续，热轧带钢现货资源偏紧",
    source: "产业调研",
    publishedAt: "今天 09:10",
    region: "唐山",
    products: ["热轧带钢", "钢坯"],
    bias: "bullish",
    summary: "短期供应收缩对现货形成支撑，但持续性仍取决于下游接单兑现。",
  },
  {
    id: "impact-2",
    title: "华北镀锌带钢成交转弱，终端补库节奏放缓",
    source: "市场走访",
    publishedAt: "今天 10:00",
    region: "天津、胜芳",
    products: ["镀锌带钢", "镀锌卷板"],
    bias: "bearish",
    summary: "高价资源成交承压，若终端订单未改善，镀锌系继续追涨动力有限。",
  },
  {
    id: "impact-3",
    title: "基建项目集中询价增加，型钢询单热度边际修复",
    source: "工程渠道反馈",
    publishedAt: "今天 10:40",
    region: "京津冀",
    products: ["C型钢", "Z型钢"],
    bias: "neutral",
    summary: "需求端改善更多体现在询单，实际落单仍偏谨慎，建议继续跟踪项目排产。",
  },
];

const analysis: AiMarketAnalysis = {
  updatedAt: "今天 11:00",
  conclusion: "短线偏强，镀锌系高位震荡，工程端维持按需采购。",
  logicPoints: [
    "钢信通指数连续抬升，热轧带钢与镀锌卷板仍是带动行情的核心品种。",
    "热轧与钢坯走势分化，说明原料端支撑仍在，但现货补涨节奏并不一致。",
    "华北部分检修与环保约束使供应端边际收缩，现货低价资源减少。",
    "终端拿货偏理性，成交未出现全面放量，高位继续追涨的性价比有限。",
  ],
  roleAdvice: [
    {
      role: "trader",
      title: "贸易商",
      recommendation: "保持快进快出，优先锁定有检修支撑的热轧带钢资源，镀锌系控制高位库存。",
    },
    {
      role: "processor",
      title: "加工企业",
      recommendation:
        "按订单节奏补库，核心原料建议保留 7 至 10 天安全库存，避免在盘面冲高时集中追单。",
    },
    {
      role: "project",
      title: "工程采购",
      recommendation:
        "项目排产明确的规格可以分批锁价，交期不紧的需求维持比价采购，重点关注天津与唐山到货节奏。",
    },
  ],
};

export function getMockMarketPageData(): MarketPageData {
  return {
    overview,
    trends,
    impacts: {
      summary: impactSummary,
      items: impactItems,
    },
    analysis,
  };
}
