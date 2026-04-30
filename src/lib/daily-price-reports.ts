import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getProductLabel } from "@/lib/productCatalog";
import { normalizeSpecText, normalizeWarehouseName } from "@/lib/news-basket";
import { readUnifiedSnapshotRows } from "@/lib/pricing/snapshotReader";

export type DailyPriceReportConfig = {
  area: string;
  productType: string;
  titleProductName: string;
  slugProductName: string;
  productTypes: string[];
  relatedLinks: Array<{ label: string; href: string }>;
};

export type DailyPriceReport = {
  id: number;
  newsId: number;
  slug: string;
  reportDate: Date | string;
  area: string;
  productType: string;
  title: string;
  summary: string | null;
  analysis: string | null;
  purchaseAdvice: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  seoKeywords: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
};

export type DailyPriceReportItem = {
  id: number;
  reportId: number;
  productName: string;
  spec: string;
  material: string | null;
  taxPrice: number | null;
  netPrice: number | null;
  warehouseName: string | null;
  changeAmount: number | null;
  sourceTable: string | null;
  sortOrder: number;
  isCommon: boolean | number;
  updatedAt: Date | string;
};

type FlatPriceRow = {
  productType: string;
  spec: string;
  thickness: string | null;
  material: string | null;
  priceTax: number | Prisma.Decimal | null;
  priceNet: number | Prisma.Decimal | null;
  warehouseName: string | null;
  sourceTable: string | null;
  updatedAt: Date;
};

type ReportDraftItem = Omit<DailyPriceReportItem, "id" | "reportId" | "updatedAt">;

let dailyPriceTablesReadyCache: boolean | null = null;

export const DAILY_PRICE_REPORT_CONFIGS: DailyPriceReportConfig[] = [
  {
    area: "天津",
    productType: "strip_steel",
    titleProductName: "带钢",
    slugProductName: "tianjin-strip-steel",
    productTypes: ["strip_hot", "strip_galvanized"],
    relatedLinks: [
      { label: "带钢产品", href: "/products?type=strip" },
      { label: "钢材价格查询", href: "/prices" },
      { label: "带钢纵剪加工", href: "/projects/project_strip_slitting_leveling" },
    ],
  },
  {
    area: "大邱庄",
    productType: "square_pipe",
    titleProductName: "方管",
    slugProductName: "daqiu-zhuang-square-pipe",
    productTypes: [
      "square_rect_pipe",
      "galvanized_square_rect_pipe",
      "strip_galvanized_square_rect_pipe",
    ],
    relatedLinks: [
      { label: "方矩管产品", href: "/products?type=pipe" },
      { label: "钢材价格查询", href: "/prices" },
      { label: "联系我们", href: "/contact" },
    ],
  },
  {
    area: "天津",
    productType: "galvanized_pipe",
    titleProductName: "镀锌管",
    slugProductName: "tianjin-galvanized-pipe",
    productTypes: ["pipe_gi", "strip_galvanized_round_pipe"],
    relatedLinks: [
      { label: "管材产品", href: "/products?type=pipe" },
      { label: "钢材价格查询", href: "/prices" },
      { label: "联系我们", href: "/contact" },
    ],
  },
  {
    area: "天津",
    productType: "profile_steel",
    titleProductName: "型钢",
    slugProductName: "tianjin-profile-steel",
    productTypes: [
      "c_steel",
      "z_steel",
      "angle_steel",
      "angle_steel_gi",
      "u_steel",
      "u_steel_gi",
      "h_steel",
      "i_beam",
      "i_beam_gi",
      "flat_bar",
      "flat_hot_steel",
      "flat_gi_steel",
      "round_steel",
      "round_gi_steel",
    ],
    relatedLinks: [
      { label: "型钢产品", href: "/products?type=profile" },
      { label: "钢材理论重量", href: "/weights" },
      { label: "钢材价格查询", href: "/prices" },
    ],
  },
];

function toNum(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function clipText(input: string, maxLength: number) {
  const raw = String(input || "")
    .replace(/\s+/g, " ")
    .trim();
  if (raw.length <= maxLength) return raw;
  return `${raw.slice(0, maxLength - 1)}…`;
}

function isMissingTableError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return /daily_price_reports|daily_price_report_items|doesn't exist|does not exist/i.test(message);
}

async function dailyPriceTablesReady() {
  if (dailyPriceTablesReadyCache !== null) return dailyPriceTablesReadyCache;
  try {
    const rows = await prisma.$queryRaw<Array<{ total: number }>>(Prisma.sql`
      SELECT COUNT(*) AS total
      FROM information_schema.tables
      WHERE table_schema = DATABASE()
        AND table_name IN ('daily_price_reports', 'daily_price_report_items')
    `);
    dailyPriceTablesReadyCache = Number(rows[0]?.total || 0) >= 2;
    return dailyPriceTablesReadyCache;
  } catch {
    dailyPriceTablesReadyCache = false;
    return false;
  }
}

export function getDailyPriceReportConfig(productType?: string | null) {
  const key = String(productType || "").trim();
  return DAILY_PRICE_REPORT_CONFIGS.find((item) => item.productType === key) || null;
}

export function getDateKeyChina(input = new Date()) {
  const d = new Date(input);
  const base = Number.isFinite(d.getTime()) ? d : new Date();
  const china = new Date(base.getTime() + 8 * 60 * 60 * 1000);
  const y = china.getUTCFullYear();
  const m = String(china.getUTCMonth() + 1).padStart(2, "0");
  const day = String(china.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function formatReportDateCN(input: Date | string) {
  const d = new Date(input);
  const base = Number.isFinite(d.getTime()) ? d : new Date();
  const china = new Date(base.getTime() + 8 * 60 * 60 * 1000);
  return `${china.getUTCFullYear()}年${china.getUTCMonth() + 1}月${china.getUTCDate()}日`;
}

export function buildDailyPriceReportSlug(config: DailyPriceReportConfig, dateKey: string) {
  return `${dateKey}-${config.slugProductName}-price`;
}

function composeSpec(spec: string, thickness?: string | null) {
  const s = normalizeSpecText(spec);
  const t = normalizeSpecText(thickness || "");
  if (!s) return "";
  if (!t) return s;
  const suffix = `×${t}`;
  return s.endsWith(suffix) ? s : `${s}${suffix}`;
}

function getReportItemMatchKey(input: {
  productName: string;
  spec: string;
  material?: string | null;
  warehouseName?: string | null;
}) {
  return [
    normalizeSpecText(input.productName),
    normalizeSpecText(input.spec),
    normalizeSpecText(input.material || ""),
    normalizeWarehouseName(input.warehouseName || ""),
  ].join("|");
}

function buildReportText(input: {
  config: DailyPriceReportConfig;
  dateKey: string;
  itemCount: number;
  upCount: number;
  downCount: number;
  flatCount: number;
}) {
  const { config, dateKey, itemCount, upCount, downCount } = input;
  const dateText = formatReportDateCN(`${dateKey}T00:00:00+08:00`);
  const marketWord =
    upCount > downCount ? "稳中偏强" : downCount > upCount ? "稳中偏弱" : "平稳运行";
  const title = `${dateText}${config.area}${config.titleProductName}价格表`;
  const seoTitle = `${title}｜${config.titleProductName}今日报价｜钢信通`;
  const summary = `钢信通整理${dateText}${config.area}${config.titleProductName}常用规格价格，共收录${itemCount}条报价，供采购询价和历史价格对比参考。`;
  const analysis = `${dateText}，${config.area}${config.titleProductName}市场报价${marketWord}。本页价格表覆盖常用规格、材质、含税价、不含税价、厂家/仓库及涨跌信息，适合用于快速比价、采购预算和历史价格追踪。`;
  const purchaseAdvice =
    upCount > downCount
      ? "采购建议：价格偏强时优先锁定刚需规格，批量采购前建议确认仓库库存、结算方式和实际装车时间。"
      : downCount > upCount
        ? "采购建议：价格回落时可分批询价，关注低价规格的库存质量、交期和二次调价风险。"
        : "采购建议：价格平稳时可按实际订单节奏采购，重点比较同规格不同仓库的含税价与不含税价。";
  const seoDescription = clipText(
    `钢信通提供${dateText}${config.area}${config.titleProductName}今日价格表，包含常用规格、含税价、不含税价、厂家/仓库及价格涨跌信息。`,
    160
  );
  const seoKeywords = [
    `${config.area}${config.titleProductName}价格表`,
    `${config.titleProductName}今日报价`,
    `${config.titleProductName}历史价格`,
    "钢信通",
  ].join("，");

  return { title, seoTitle, summary, analysis, purchaseAdvice, seoDescription, seoKeywords };
}

async function hasPriceSourceUpdatedOnDate(config: DailyPriceReportConfig, dateKey: string) {
  const [flatRows, pipeRows, steelRows] = await Promise.all([
    prisma.$queryRaw<Array<{ total: number }>>(Prisma.sql`
      SELECT COUNT(*) AS total
      FROM product_price_flat
      WHERE productType IN (${Prisma.join(config.productTypes)})
        AND updatedAt >= ${dateKey}
        AND updatedAt < DATE_ADD(${dateKey}, INTERVAL 1 DAY)
    `),
    prisma.$queryRaw<Array<{ total: number }>>(Prisma.sql`
      SELECT COUNT(*) AS total
      FROM pipe_snapshot
      WHERE productType IN (${Prisma.join(config.productTypes)})
        AND createdAt >= ${dateKey}
        AND createdAt < DATE_ADD(${dateKey}, INTERVAL 1 DAY)
    `),
    prisma.$queryRaw<Array<{ total: number }>>(Prisma.sql`
      SELECT COUNT(*) AS total
      FROM steel_snapshot
      WHERE profileType IN (${Prisma.join(config.productTypes)})
        AND createdAt >= ${dateKey}
        AND createdAt < DATE_ADD(${dateKey}, INTERVAL 1 DAY)
    `),
  ]);

  return (
    Number(flatRows[0]?.total || 0) > 0 ||
    Number(pipeRows[0]?.total || 0) > 0 ||
    Number(steelRows[0]?.total || 0) > 0
  );
}

async function buildPreviousPriceMap(config: DailyPriceReportConfig, dateKey: string) {
  const reportRows = await prisma.$queryRaw<Array<{ id: number }>>(Prisma.sql`
    SELECT id
    FROM daily_price_reports
    WHERE report_date < ${dateKey}
      AND area = ${config.area}
      AND product_type = ${config.productType}
    ORDER BY report_date DESC, id DESC
    LIMIT 1
  `);
  const reportId = reportRows[0]?.id;
  const map = new Map<string, number>();
  if (!reportId) return map;

  const previousItems = await prisma.$queryRaw<
    Array<{
      productName: string;
      spec: string;
      material: string | null;
      warehouseName: string | null;
      taxPrice: unknown;
    }>
  >(Prisma.sql`
    SELECT
      product_name AS productName,
      spec,
      material,
      warehouse_name AS warehouseName,
      tax_price AS taxPrice
    FROM daily_price_report_items
    WHERE report_id = ${reportId}
      AND tax_price IS NOT NULL
      AND tax_price > 0
    ORDER BY sort_order ASC, id ASC
  `);

  for (const item of previousItems) {
    const key = getReportItemMatchKey(item);
    if (!map.has(key)) {
      map.set(key, toNum(item.taxPrice) || 0);
    }
  }

  return map;
}

function applyRealChangeAmounts(items: ReportDraftItem[], previousPriceMap: Map<string, number>) {
  return items.map((item) => {
    const currentPrice = toNum(item.taxPrice);
    const previousPrice = previousPriceMap.get(getReportItemMatchKey(item));
    return {
      ...item,
      changeAmount:
        currentPrice && previousPrice && previousPrice > 0 ? currentPrice - previousPrice : 0,
    };
  });
}

async function buildReportItems(config: DailyPriceReportConfig) {
  const flatRows = await prisma.$queryRaw<FlatPriceRow[]>(Prisma.sql`
    SELECT productType, spec, thickness, material, priceTax, priceNet, warehouseName, sourceTable, updatedAt
    FROM product_price_flat
    WHERE productType IN (${Prisma.join(config.productTypes)})
      AND priceTax IS NOT NULL
      AND priceTax > 0
    ORDER BY updatedAt DESC, priceTax ASC, id ASC
    LIMIT 500
  `);

  const items: ReportDraftItem[] = [];
  const seen = new Set<string>();

  function pushItem(item: Omit<ReportDraftItem, "sortOrder" | "isCommon">) {
    const uniqueKey = [
      item.productName,
      item.spec,
      item.material || "",
      item.warehouseName || "",
      item.sourceTable || "",
    ].join("|");
    if (seen.has(uniqueKey)) return;
    seen.add(uniqueKey);

    const sortOrder = items.length + 1;
    items.push({
      ...item,
      sortOrder,
      isCommon: sortOrder <= 30,
    });
  }

  for (const row of flatRows || []) {
    const spec = composeSpec(row.spec, row.thickness);
    if (!spec) continue;

    const productName = getProductLabel(row.productType);
    const material = String(row.material || "").trim() || null;
    const warehouseName = normalizeWarehouseName(row.warehouseName || "") || null;

    pushItem({
      productName,
      spec,
      material,
      taxPrice: toNum(row.priceTax),
      netPrice: toNum(row.priceNet),
      warehouseName,
      changeAmount: 0,
      sourceTable: row.sourceTable || "product_price_flat",
    });
  }

  for (const productType of config.productTypes) {
    const unifiedRows = await readUnifiedSnapshotRows(productType, {
      takeRaw: 30,
      takeFinal: 500,
      includeWarehouseVariants: true,
      includeSourceVariants: true,
      dropInvalidPrice: true,
    });

    for (const row of unifiedRows) {
      if (!row.priceTax || row.priceTax <= 0) continue;
      const spec = composeSpec(row.spec, row.thickness);
      if (!spec) continue;

      const productName = getProductLabel(row.productType);
      const warehouseName = normalizeWarehouseName(row.warehouseName || row.factory || "") || null;

      pushItem({
        productName,
        spec,
        material: row.material || null,
        taxPrice: toNum(row.priceTax),
        netPrice: toNum(row.priceNet),
        warehouseName,
        changeAmount: 0,
        sourceTable: row.sourceTable || "unified_snapshot",
      });
    }
  }

  return items;
}

export async function generateDailyPriceReports(input?: { date?: Date | string }) {
  const dateKey = getDateKeyChina(input?.date ? new Date(input.date) : new Date());
  const published: Array<{ reportId: number; newsId: number; slug: string; title: string }> = [];

  for (const config of DAILY_PRICE_REPORT_CONFIGS) {
    const slug = buildDailyPriceReportSlug(config, dateKey);
    const sourceUpdated = await hasPriceSourceUpdatedOnDate(config, dateKey);
    if (!sourceUpdated) continue;

    const rawItems = await buildReportItems(config);
    const previousPriceMap = await buildPreviousPriceMap(config, dateKey);
    const items = applyRealChangeAmounts(rawItems, previousPriceMap);
    if (!items.length) continue;

    const upCount = items.filter((item) => (toNum(item.changeAmount) || 0) > 0).length;
    const downCount = items.filter((item) => (toNum(item.changeAmount) || 0) < 0).length;
    const flatCount = items.length - upCount - downCount;
    const text = buildReportText({
      config,
      dateKey,
      itemCount: items.length,
      upCount,
      downCount,
      flatCount,
    });

    const existing = await prisma.$queryRaw<Array<{ id: number; newsId: number }>>(Prisma.sql`
      SELECT id, news_id AS newsId
      FROM daily_price_reports
      WHERE report_date = ${dateKey}
        AND area = ${config.area}
        AND product_type = ${config.productType}
      LIMIT 1
    `);

    let newsId = existing[0]?.newsId || 0;

    if (newsId) {
      await prisma.news.update({
        where: { id: newsId },
        data: {
          title: text.title,
          category: "每日价格表",
          content: text.analysis,
          keywords: text.seoKeywords,
          description: text.seoDescription,
          author: "钢信通AI",
          status: "published",
          date: new Date(`${dateKey}T00:00:00+08:00`),
        },
      });
    } else {
      const created = await prisma.news.create({
        data: {
          title: text.title,
          category: "每日价格表",
          content: text.analysis,
          keywords: text.seoKeywords,
          description: text.seoDescription,
          author: "钢信通AI",
          status: "published",
          date: new Date(`${dateKey}T00:00:00+08:00`),
        },
      });
      newsId = created.id;
    }

    if (existing[0]?.id) {
      await prisma.$executeRaw(Prisma.sql`
        UPDATE daily_price_reports
        SET news_id = ${newsId},
            slug = ${slug},
            title = ${text.title},
            summary = ${text.summary},
            analysis = ${text.analysis},
            purchase_advice = ${text.purchaseAdvice},
            seo_title = ${text.seoTitle},
            seo_description = ${text.seoDescription},
            seo_keywords = ${text.seoKeywords}
        WHERE id = ${existing[0].id}
      `);
    } else {
      await prisma.$executeRaw(Prisma.sql`
        INSERT INTO daily_price_reports
          (news_id, slug, report_date, area, product_type, title, summary, analysis, purchase_advice, seo_title, seo_description, seo_keywords)
        VALUES
          (${newsId}, ${slug}, ${dateKey}, ${config.area}, ${config.productType}, ${text.title}, ${text.summary}, ${text.analysis}, ${text.purchaseAdvice}, ${text.seoTitle}, ${text.seoDescription}, ${text.seoKeywords})
      `);
    }

    const reportRows = await prisma.$queryRaw<Array<{ id: number }>>(Prisma.sql`
      SELECT id
      FROM daily_price_reports
      WHERE report_date = ${dateKey}
        AND area = ${config.area}
        AND product_type = ${config.productType}
      LIMIT 1
    `);
    const reportId = reportRows[0]?.id;
    if (!reportId) continue;

    await prisma.$executeRaw(Prisma.sql`
      DELETE FROM daily_price_report_items
      WHERE report_id = ${reportId}
    `);

    for (const item of items) {
      await prisma.$executeRaw(Prisma.sql`
        INSERT INTO daily_price_report_items
          (report_id, product_name, spec, material, tax_price, net_price, warehouse_name, change_amount, source_table, sort_order, is_common)
        VALUES
          (${reportId}, ${item.productName}, ${item.spec}, ${item.material}, ${item.taxPrice}, ${item.netPrice}, ${item.warehouseName}, ${item.changeAmount}, ${item.sourceTable}, ${item.sortOrder}, ${item.isCommon ? 1 : 0})
      `);
    }

    published.push({ reportId, newsId, slug, title: text.title });
  }

  return { dateKey, published };
}

export async function listDailyPriceReports(limit = 60) {
  if (!(await dailyPriceTablesReady())) return [];
  try {
    return await prisma.$queryRaw<DailyPriceReport[]>(Prisma.sql`
      SELECT
        id,
        news_id AS newsId,
        slug,
        report_date AS reportDate,
        area,
        product_type AS productType,
        title,
        summary,
        analysis,
        purchase_advice AS purchaseAdvice,
        seo_title AS seoTitle,
        seo_description AS seoDescription,
        seo_keywords AS seoKeywords,
        created_at AS createdAt,
        updated_at AS updatedAt
      FROM daily_price_reports
      ORDER BY report_date DESC, id DESC
      LIMIT ${Math.max(1, Math.min(limit, 200))}
    `);
  } catch (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }
}

export async function getDailyPriceReportBySlug(slug: string) {
  if (!(await dailyPriceTablesReady())) return null;
  try {
    const rows = await prisma.$queryRaw<DailyPriceReport[]>(Prisma.sql`
      SELECT
        id,
        news_id AS newsId,
        slug,
        report_date AS reportDate,
        area,
        product_type AS productType,
        title,
        summary,
        analysis,
        purchase_advice AS purchaseAdvice,
        seo_title AS seoTitle,
        seo_description AS seoDescription,
        seo_keywords AS seoKeywords,
        created_at AS createdAt,
        updated_at AS updatedAt
      FROM daily_price_reports
      WHERE slug = ${slug}
      LIMIT 1
    `);
    return rows[0] || null;
  } catch (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
}

export async function getDailyPriceReportByNewsId(newsId: number) {
  if (!(await dailyPriceTablesReady())) return null;
  try {
    const rows = await prisma.$queryRaw<DailyPriceReport[]>(Prisma.sql`
      SELECT
        id,
        news_id AS newsId,
        slug,
        report_date AS reportDate,
        area,
        product_type AS productType,
        title,
        summary,
        analysis,
        purchase_advice AS purchaseAdvice,
        seo_title AS seoTitle,
        seo_description AS seoDescription,
        seo_keywords AS seoKeywords,
        created_at AS createdAt,
        updated_at AS updatedAt
      FROM daily_price_reports
      WHERE news_id = ${newsId}
      LIMIT 1
    `);
    return rows[0] || null;
  } catch (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
}

export async function listDailyPriceReportItems(input: {
  reportId: number;
  limit?: number;
  offset?: number;
}) {
  if (!(await dailyPriceTablesReady())) return [];
  const limit = Math.max(1, Math.min(Number(input.limit || 30), 100));
  const offset = Math.max(0, Number(input.offset || 0));

  try {
    return await prisma.$queryRaw<DailyPriceReportItem[]>(Prisma.sql`
      SELECT
        id,
        report_id AS reportId,
        product_name AS productName,
        spec,
        material,
        tax_price AS taxPrice,
        net_price AS netPrice,
        warehouse_name AS warehouseName,
        change_amount AS changeAmount,
        source_table AS sourceTable,
        sort_order AS sortOrder,
        is_common AS isCommon,
        updated_at AS updatedAt
      FROM daily_price_report_items
      WHERE report_id = ${input.reportId}
      ORDER BY sort_order ASC, id ASC
      LIMIT ${limit}
      OFFSET ${offset}
    `);
  } catch (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }
}

export async function countDailyPriceReportItems(reportId: number) {
  if (!(await dailyPriceTablesReady())) return 0;
  try {
    const rows = await prisma.$queryRaw<Array<{ total: number }>>(Prisma.sql`
      SELECT COUNT(*) AS total
      FROM daily_price_report_items
      WHERE report_id = ${reportId}
    `);
    return Number(rows[0]?.total || 0);
  } catch (error) {
    if (isMissingTableError(error)) return 0;
    throw error;
  }
}

export async function listDailyPriceReportHistory(input: {
  productType: string;
  area: string;
  days?: number;
}) {
  if (!(await dailyPriceTablesReady())) return [];
  const days = [30, 90, 180].includes(Number(input.days)) ? Number(input.days) : 30;
  const since = new Date();
  since.setDate(since.getDate() - days);
  const sinceKey = getDateKeyChina(since);

  try {
    return await prisma.$queryRaw<DailyPriceReport[]>(Prisma.sql`
      SELECT
        id,
        news_id AS newsId,
        slug,
        report_date AS reportDate,
        area,
        product_type AS productType,
        title,
        summary,
        analysis,
        purchase_advice AS purchaseAdvice,
        seo_title AS seoTitle,
        seo_description AS seoDescription,
        seo_keywords AS seoKeywords,
        created_at AS createdAt,
        updated_at AS updatedAt
      FROM daily_price_reports
      WHERE product_type = ${input.productType}
        AND area = ${input.area}
        AND report_date >= ${sinceKey}
      ORDER BY report_date DESC
      LIMIT 200
    `);
  } catch (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }
}
