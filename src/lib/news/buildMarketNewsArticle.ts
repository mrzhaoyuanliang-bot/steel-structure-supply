// src/lib/news/buildMarketNewsArticle.ts
export type NewsTitleMode = "seo" | "media";

export type BuildMarketNewsArticleInput = {
  date: Date | string;
  productName: string;
  spec: string;
  areaOrWarehouse: string;
  priceToday: number;
  pricePrev?: number | null;
  delta?: number | null;
  upCount: number;
  downCount: number;
  flatCount?: number;
  titleMode?: NewsTitleMode;
};

export type BuildMarketNewsArticleResult = {
  title: string;
  summary: string;
  content: string;
  keywords: string;
  description: string;
};

function toNum(v: unknown, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function toDateChina(v: Date | string) {
  const d = new Date(v);
  const ms = d.getTime();
  const base = Number.isFinite(ms) ? d : new Date();
  const china = new Date(base.getTime() + 8 * 60 * 60 * 1000);
  const y = china.getUTCFullYear();
  const m = china.getUTCMonth() + 1;
  const day = china.getUTCDate();
  return { y, m, day };
}

function cleanText(v: unknown) {
  return String(v || "")
    .replace(/\s+/g, " ")
    .trim();
}

function toRegion(areaOrWarehouse: string) {
  const s = cleanText(areaOrWarehouse).replace(/[－—–]/g, "-");
  if (!s) return "大邱庄";
  if (s.endsWith("仓")) return s.slice(0, -1);
  return s;
}

function deltaWord(delta: number) {
  if (delta > 0) return "涨";
  if (delta < 0) return "跌";
  return "持平";
}

function clipText(s: string, max: number) {
  const raw = cleanText(s);
  if (raw.length <= max) return raw;
  return `${raw.slice(0, max - 1)}…`;
}

function buildTrendSentence(upCount: number, downCount: number, flatCount: number) {
  const u = toNum(upCount, 0);
  const d = toNum(downCount, 0);
  const f = toNum(flatCount, 0);
  if (u > d) return "今日市场偏强运行，个别规格小幅上调。";
  if (d > u) return "今日市场稳中偏弱，部分规格小幅回落。";
  if (u === d && u + d > 0) return "今日市场分化运行，涨跌互现。";
  if (u === 0 && d === 0 && f >= 0) return "今日市场整体平稳，报价波动有限。";
  return "今日市场整体平稳，报价波动有限。";
}

export function buildMarketNewsArticle(
  input: BuildMarketNewsArticleInput
): BuildMarketNewsArticleResult {
  const { y, m, day } = toDateChina(input.date);
  const dateText = `${y}年${m}月${day}日`;

  const productName = cleanText(input.productName) || "钢材";
  const spec = cleanText(input.spec) || "主流规格";
  const areaOrWarehouse = cleanText(input.areaOrWarehouse) || "大邱庄";
  const region = toRegion(areaOrWarehouse);

  const priceToday = Math.round(toNum(input.priceToday, 0));
  const computedDelta =
    input.delta != null
      ? toNum(input.delta, 0)
      : toNum(input.priceToday, 0) - toNum(input.pricePrev, 0);
  const absDelta = Math.abs(Math.round(computedDelta));
  const word = deltaWord(computedDelta);

  const titleMode: NewsTitleMode = input.titleMode || "seo";
  const title =
    titleMode === "media"
      ? `${region}${productName}${spec}今日报价${priceToday}元/吨，较昨日${word}${absDelta}元`
      : `${dateText}${region}${productName}${spec}价格${priceToday}元/吨`;

  const p1 = `${dateText}，${region}市场${productName}${spec}主流报价${priceToday}元/吨，`;
  const p1b = `较昨日${word}${absDelta}元。`;
  const p2 = buildTrendSentence(
    toNum(input.upCount, 0),
    toNum(input.downCount, 0),
    toNum(input.flatCount, 0)
  );
  const p3 = `从近期走势来看，${productName}价格维持窄幅波动，`;
  const p3b = "市场成交表现一般。";
  const p4 = "数据来源：钢信通价格监测系统（自动生成，仅供参考）。";

  const summary = `${p1}${p1b} ${p2}`;
  const content = `${p1}\n${p1b}\n\n${p2}\n\n${p3}\n${p3b}\n\n${p4}`;

  const keywords = [
    `${region}${productName}价格`,
    `${productName}${spec}报价`,
    "今日钢材行情",
    "钢信通价格监测",
  ].join(", ");

  const description = clipText(
    `${region}${productName}${spec}今日${priceToday}元/吨，较昨日${word}${absDelta}元。`,
    60
  );

  return { title, summary, content, keywords, description };
}
