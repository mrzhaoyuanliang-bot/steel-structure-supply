// src/lib/newsBasketAutoNews.ts
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getProductTypeLabel, normalizeSpecText, normalizeWarehouseName } from "@/lib/news-basket";
import { buildMarketNewsArticle } from "@/lib/news/buildMarketNewsArticle";

type BasketItem = {
  id: number;
  productType: string;
  specText: string;
  warehouseName: string;
  sourceKey: string;
  sourceName: string | null;
  note: string | null;
  sortOrder: number;
};

type FlatRow = {
  spec: string;
  thickness: string | null;
  warehouseName: string | null;
  sourceKey: string | null;
  priceTax: number;
  updatedAt: Date;
};

export type NewsPreviewItem = {
  id: number;
  productType: string;
  specText: string;
  warehouseName: string;
  sourceKey: string;
  sourceName: string | null;
  sortOrder: number;
  status: "ok" | "missing_today_price";
  price: number | null;
  delta: number;
  line: string;
  title: string;
  summary: string;
  content: string;
  keywords: string;
  description: string;
};

export type PublishedNewsItem = {
  productType: string;
  title: string;
  newsId: number;
  action: "created" | "updated";
  itemCount: number;
};

export type PublishNewsResult = {
  action: "created" | "updated" | "none";
  newsId: number | null;
  title: string;
  items: NewsPreviewItem[];
  published: PublishedNewsItem[];
};

function toNum(v: unknown, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function toDateKeyChina(date = new Date()) {
  const local = new Date(date.getTime() + 8 * 60 * 60 * 1000);
  const y = local.getUTCFullYear();
  const m = String(local.getUTCMonth() + 1).padStart(2, "0");
  const d = String(local.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function dateRangeOfChinaToday() {
  const now = new Date();
  const chinaNow = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  const y = chinaNow.getUTCFullYear();
  const m = chinaNow.getUTCMonth();
  const d = chinaNow.getUTCDate();
  const startMs = Date.UTC(y, m, d) - 8 * 60 * 60 * 1000;
  const endMs = startMs + 24 * 60 * 60 * 1000;
  return {
    todayStart: new Date(startMs),
    todayEnd: new Date(endMs),
  };
}

function composeSpec(spec: string, thickness: string | null) {
  const s = normalizeSpecText(spec);
  const t = normalizeSpecText(thickness || "");
  if (!s) return "";
  if (!t) return s;
  const suffix = `×${t}`;
  if (s.endsWith(suffix)) return s;
  return `${s}×${t}`;
}

async function getDelta(productType: string, warehouseName: string) {
  const { todayStart, todayEnd } = dateRangeOfChinaToday();

  const todayRows = await prisma.$queryRaw<Array<{ basePrice: number }>>(Prisma.sql`
    SELECT basePrice
    FROM market_base_price_snapshot
    WHERE productType = ${productType}
      AND TRIM(warehouseName) = TRIM(${warehouseName})
      AND snapshotAt >= ${todayStart}
      AND snapshotAt < ${todayEnd}
    ORDER BY snapshotAt DESC
    LIMIT 1
  `);

  if (!todayRows.length) return 0;

  const prevRows = await prisma.$queryRaw<Array<{ basePrice: number }>>(Prisma.sql`
    SELECT basePrice
    FROM market_base_price_snapshot
    WHERE productType = ${productType}
      AND TRIM(warehouseName) = TRIM(${warehouseName})
      AND snapshotAt < ${todayStart}
    ORDER BY snapshotAt DESC
    LIMIT 1
  `);

  if (!prevRows.length) return 0;
  return toNum(todayRows[0].basePrice, 0) - toNum(prevRows[0].basePrice, 0);
}

async function getTodayPrice(
  productType: string,
  specText: string,
  warehouseName: string,
  sourceKey?: string
) {
  const candidates = await prisma.$queryRaw<FlatRow[]>(Prisma.sql`
    SELECT spec, thickness, warehouseName, sourceKey, priceTax, updatedAt
    FROM product_price_flat
    WHERE productType = ${productType}
      AND TRIM(warehouseName) = TRIM(${warehouseName})
    ORDER BY updatedAt DESC
    LIMIT 800
  `);

  const targetSpec = normalizeSpecText(specText);
  const targetSourceKey = String(sourceKey || "").trim();

  const sourceMatched = (candidates || []).find((row) => {
    if (!targetSourceKey) return false;
    const rowSpec = composeSpec(row.spec, row.thickness);
    return rowSpec === targetSpec && String(row.sourceKey || "").trim() === targetSourceKey;
  });
  if (sourceMatched) return toNum(sourceMatched.priceTax, 0);

  const specMatched = (candidates || []).find(
    (row) => composeSpec(row.spec, row.thickness) === targetSpec
  );
  return specMatched ? toNum(specMatched.priceTax, 0) : null;
}

type PreviewDraft = Omit<
  NewsPreviewItem,
  "line" | "title" | "summary" | "content" | "keywords" | "description"
>;

function withArticle(
  row: PreviewDraft,
  trend: { upCount: number; downCount: number; flatCount: number }
): NewsPreviewItem {
  const productName = getProductTypeLabel(row.productType);
  const article = buildMarketNewsArticle({
    date: new Date(),
    productName,
    spec: row.specText,
    areaOrWarehouse: row.warehouseName,
    priceToday: toNum(row.price, 0),
    pricePrev: toNum(row.price, 0) - toNum(row.delta, 0),
    delta: row.delta,
    upCount: trend.upCount,
    downCount: trend.downCount,
    flatCount: trend.flatCount,
    titleMode: "seo",
  });
  return {
    ...row,
    line: article.summary,
    title: article.title,
    summary: article.summary,
    content: article.content,
    keywords: article.keywords,
    description: article.description,
  };
}

export async function buildNewsBasketPreview(): Promise<NewsPreviewItem[]> {
  const basket = await prisma.$queryRaw<BasketItem[]>(Prisma.sql`
    SELECT
      id,
      productType,
      specText,
      warehouseName,
      sourceKey,
      sourceName,
      note,
      sortOrder
    FROM news_price_basket
    WHERE enabled = 1
      AND use_for_news = 1
    ORDER BY sortOrder ASC, id ASC
    LIMIT 500
  `);

  const draft: PreviewDraft[] = [];
  for (const item of basket || []) {
    const productType = String(item.productType || "").trim();
    const specText = normalizeSpecText(item.specText);
    const warehouseName = normalizeWarehouseName(item.warehouseName);
    const sourceKey = String(item.sourceKey || "").trim();
    const sourceName = item.sourceName ? String(item.sourceName).trim() : null;
    const price = await getTodayPrice(productType, specText, warehouseName, sourceKey);
    const delta = await getDelta(productType, warehouseName);

    draft.push({
      id: item.id,
      productType,
      specText,
      warehouseName,
      sourceKey,
      sourceName,
      sortOrder: toNum(item.sortOrder, 0),
      status: price == null || price <= 0 ? "missing_today_price" : "ok",
      price: price == null || price <= 0 ? null : price,
      delta: price == null || price <= 0 ? 0 : delta,
    });
  }

  const trendMap = new Map<string, { upCount: number; downCount: number; flatCount: number }>();
  for (const row of draft) {
    const key = row.productType;
    if (!trendMap.has(key)) trendMap.set(key, { upCount: 0, downCount: 0, flatCount: 0 });
    if (row.status !== "ok") continue;
    if (row.delta > 0) trendMap.get(key)!.upCount += 1;
    else if (row.delta < 0) trendMap.get(key)!.downCount += 1;
    else trendMap.get(key)!.flatCount += 1;
  }

  return draft.map((row) =>
    withArticle(row, trendMap.get(row.productType) || { upCount: 0, downCount: 0, flatCount: 0 })
  );
}

export async function publishNewsFromBasket(input?: {
  trigger?: string;
  targetProductType?: string;
}): Promise<PublishNewsResult> {
  const targetProductType = String(input?.targetProductType || "").trim();
  const dateKey = toDateKeyChina();
  const preview = await buildNewsBasketPreview();

  const byType = new Map<string, NewsPreviewItem[]>();
  for (const row of preview) {
    const key = String(row.productType || "").trim();
    if (!key) continue;
    if (!byType.has(key)) byType.set(key, []);
    byType.get(key)!.push(row);
  }

  const { todayStart, todayEnd } = dateRangeOfChinaToday();
  const published: PublishedNewsItem[] = [];

  for (const [productType, rows] of byType.entries()) {
    if (targetProductType && productType !== targetProductType) continue;
    const okRows = rows.filter((x) => x.status === "ok");
    if (!okRows.length) continue;
    const changedRows = okRows.filter((x) => Math.abs(toNum(x.delta, 0)) > 0);
    if (!changedRows.length) continue;

    const anchor = changedRows[0];
    const existing = await prisma.news.findFirst({
      where: {
        createdAt: { gte: todayStart, lt: todayEnd },
        title: { contains: getProductTypeLabel(productType) },
      },
      orderBy: { id: "desc" },
      select: { id: true },
    });

    const content = anchor.content;
    if (existing?.id) {
      const updated = await prisma.news.update({
        where: { id: existing.id },
        data: {
          title: anchor.title,
          category: "行业新闻",
          content,
          keywords: anchor.keywords,
          description: anchor.description,
          author: "钢信通AI",
          status: "published",
          date: new Date(),
        },
      });
      published.push({
        productType,
        title: anchor.title,
        newsId: updated.id,
        action: "updated",
        itemCount: changedRows.length,
      });
      continue;
    }

    const created = await prisma.news.create({
      data: {
        title: anchor.title,
        category: "行业新闻",
        content,
        keywords: anchor.keywords,
        description: anchor.description,
        author: "钢信通AI",
        status: "published",
        date: new Date(),
      },
    });
    published.push({
      productType,
      title: anchor.title,
      newsId: created.id,
      action: "created",
      itemCount: changedRows.length,
    });
  }

  if (!published.length) {
    return {
      action: "none",
      newsId: null,
      title: `钢材价格快报 ${dateKey}`,
      items: preview,
      published,
    };
  }

  return {
    action: published[0].action,
    newsId: published[0].newsId,
    title: published[0].title,
    items: preview,
    published,
  };
}
