import { PRODUCT_CATALOG, getCatalogItem } from "@/lib/productCatalog";
import { readUnifiedSnapshotRows } from "@/lib/pricing/snapshotReader";
import type { UnifiedQuoteRow } from "@/lib/pricing/unifiedSnapshot";
import {
  buildProductSpecSeoSlug,
  listProductSpecSeoEntries,
  type ProductSpecSeoProduct,
} from "@/lib/seo/productSpecSeo";

export type LocalSeoArea = {
  slug: string;
  label: string;
  titlePrefix: string;
  description: string;
};

export type LocalSeoTopic = {
  slug: string;
  label: string;
  categoryLabel: string;
  productTypes: string[];
  keywords: string[];
  buyerIntent: string;
};

export type LocalSeoRoute = {
  slug: string;
  area: LocalSeoArea;
  topic: LocalSeoTopic;
  kind: "category" | "product" | "spec";
  productType?: string;
  spec?: {
    slug: string;
    displaySpec: string;
    priceTaxMin: number | null;
  };
};

export type LocalSeoProductSummary = {
  productType: string;
  label: string;
  category: string;
  priceTaxMin: number | null;
  priceTaxMax: number | null;
  quoteCount: number;
  warehouseCount: number;
  warehouses: string[];
  materials: string[];
  specs: string[];
  productPath: string | null;
  specLinks: Array<{
    label: string;
    href: string;
    productHref: string;
    priceTaxMin: number | null;
  }>;
  updatedAt: Date | null;
};

export type LocalSeoPageData = LocalSeoRoute & {
  productSummaries: LocalSeoProductSummary[];
  priceTaxMin: number | null;
  priceTaxMax: number | null;
  quoteCount: number;
  warehouseCount: number;
  warehouses: string[];
  materials: string[];
  updatedAt: Date | null;
};

const PRODUCT_SEO_SLUGS: Record<string, string> = {
  strip_hot: "hot-rolled-steel-strip",
  strip_galvanized: "galvanized-steel-strip",
  coil_galvanized: "galvanized-steel-coil",
  coil_color: "color-coated-steel-coil",
  c_steel: "c-section-steel",
  z_steel: "z-section-steel",
  square_rect_pipe: "square-rectangular-pipe",
  galvanized_square_rect_pipe: "galvanized-square-rectangular-pipe",
  strip_galvanized_square_rect_pipe: "galvanized-strip-square-rectangular-pipe",
  zam_square_rect_pipe: "zam-square-rectangular-pipe",
  pipe_black: "welded-pipe",
  pipe_gi: "galvanized-pipe",
  strip_galvanized_round_pipe: "galvanized-strip-round-pipe",
  zam_round_pipe: "zam-round-pipe",
  spiral_weld_pipe: "spiral-welded-pipe",
  angle_steel: "angle-steel",
  angle_steel_gi: "galvanized-angle-steel",
  u_steel: "channel-steel",
  u_steel_gi: "galvanized-channel-steel",
  h_steel: "h-beam",
  i_beam: "i-beam",
  i_beam_gi: "galvanized-i-beam",
  flat_bar: "flat-bar",
  flat_hot_steel: "hot-rolled-flat-bar",
  flat_gi_steel: "galvanized-flat-bar",
  round_steel: "round-bar",
  round_gi_steel: "galvanized-round-bar",
};

export const LOCAL_SEO_AREAS: LocalSeoArea[] = [
  {
    slug: "tianjin",
    label: "天津",
    titlePrefix: "天津",
    description: "天津钢材现货集散和工程配货区域，适合就近询价、比价和对公采购。",
  },
  {
    slug: "daqiu-zhuang",
    label: "大邱庄",
    titlePrefix: "大邱庄",
    description: "大邱庄钢材资源集中，常见带钢、管材和型钢可按库存快速报价。",
  },
  {
    slug: "jinghai",
    label: "静海",
    titlePrefix: "静海",
    description: "静海及周边钢材仓储、加工和厂家资源较多，适合工程项目配货。",
  },
  {
    slug: "hebei",
    label: "河北",
    titlePrefix: "河北",
    description: "河北钢材产地与流通资源丰富，可结合天津仓库做跨区域比价。",
  },
  {
    slug: "bazhou",
    label: "霸州",
    titlePrefix: "霸州",
    description: "霸州周边带钢、管材和型钢采购需求集中，适合按规格批量询价。",
  },
  {
    slug: "shengfang",
    label: "胜芳",
    titlePrefix: "胜芳",
    description: "胜芳周边钢材流通和加工需求活跃，可按常用规格快速核价。",
  },
  {
    slug: "tangshan",
    label: "唐山",
    titlePrefix: "唐山",
    description: "唐山钢材产地资源丰富，适合与天津、大邱庄现货价格对照采购。",
  },
];

const PIPE_PRODUCT_TYPES = [
  "square_rect_pipe",
  "galvanized_square_rect_pipe",
  "strip_galvanized_square_rect_pipe",
  "zam_square_rect_pipe",
  "pipe_black",
  "pipe_gi",
  "strip_galvanized_round_pipe",
  "zam_round_pipe",
  "spiral_weld_pipe",
];

const PROFILE_PRODUCT_TYPES = [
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
];

export const LOCAL_SEO_TOPICS: LocalSeoTopic[] = [
  {
    slug: "steel-strip",
    label: "带钢",
    categoryLabel: "带钢",
    productTypes: ["strip_hot", "strip_galvanized"],
    keywords: ["带钢", "钢带", "板带", "热轧带钢", "镀锌带钢"],
    buyerIntent: "可按宽度、厚度、材质和仓库查看带钢现货报价，便于工程备料和批量采购比价。",
  },
  {
    slug: "steel-pipe",
    label: "管材",
    categoryLabel: "管材",
    productTypes: PIPE_PRODUCT_TYPES,
    keywords: ["管材", "方矩管", "镀锌管", "焊管", "钢管厂家"],
    buyerIntent: "可查看方矩管、镀锌管、焊管等管类常用规格，按仓库和报价来源快速核价。",
  },
  {
    slug: "section-steel",
    label: "型钢",
    categoryLabel: "型钢",
    productTypes: PROFILE_PRODUCT_TYPES,
    keywords: ["型钢", "角钢", "槽钢", "H型钢", "工字钢", "C型钢"],
    buyerIntent: "可查看角钢、槽钢、H型钢、工字钢和 C/Z 型钢现货报价，方便项目清单配货。",
  },
];

function cleanText(value: unknown) {
  return String(value ?? "").trim();
}

function toNumber(value: unknown) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function toDate(value: unknown) {
  const date = value instanceof Date ? value : new Date(String(value || ""));
  return Number.isFinite(date.getTime()) ? date : null;
}

function uniqueStrings(values: Iterable<unknown>, limit: number) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const text = cleanText(value);
    if (!text || seen.has(text)) continue;
    seen.add(text);
    out.push(text);
    if (out.length >= limit) break;
  }
  return out;
}

function formatSpec(row: UnifiedQuoteRow) {
  const spec = cleanText(row.spec);
  const thickness = cleanText(row.thickness);
  if (!spec) return "";
  if (!thickness || spec.endsWith(`*${thickness}`)) return spec;
  return `${spec}*${thickness}`;
}

function maxDate(values: Array<Date | null>) {
  const dates = values.filter((value): value is Date => value != null);
  return dates.length ? new Date(Math.max(...dates.map((date) => date.getTime()))) : null;
}

function aggregatePrices(rows: UnifiedQuoteRow[]) {
  const prices = rows
    .map((row) => toNumber(row.priceTax))
    .filter((price): price is number => price != null && price > 0);
  return {
    min: prices.length ? Math.min(...prices) : null,
    max: prices.length ? Math.max(...prices) : null,
  };
}

function getProductPath(product: ProductSpecSeoProduct | null | undefined) {
  if (!product) return null;
  return `/products/${product.slug || `p-${product.id}`}`;
}

export function buildLocalSeoSlug(areaSlug: string, topicSlug: string) {
  return `${areaSlug}-${topicSlug}`;
}

export function getLocalProductSeoSlug(productType: string) {
  return PRODUCT_SEO_SLUGS[productType] || productType.replace(/_/g, "-");
}

export function buildLocalProductSeoPath(areaSlug: string, productType: string) {
  return `/steel/${areaSlug}-${getLocalProductSeoSlug(productType)}`;
}

export function buildLocalProductSpecSeoPath(
  areaSlug: string,
  productType: string,
  specSlug: string
) {
  return `${buildLocalProductSeoPath(areaSlug, productType)}-${specSlug}`;
}

export function getPrimaryLocalSeoAreas(limit = 4) {
  return LOCAL_SEO_AREAS.slice(0, Math.max(1, limit));
}

export function buildProductTopic(productType: string): LocalSeoTopic | null {
  const catalog = getCatalogItem(productType);
  if (!catalog) return null;
  const aliases = (catalog.alias || []).slice(0, 4);
  return {
    slug: getLocalProductSeoSlug(productType),
    label: catalog.label,
    categoryLabel: catalog.category,
    productTypes: [productType],
    keywords: [catalog.label, ...aliases, `${catalog.label}厂家`, `${catalog.label}价格表`],
    buyerIntent: `可查看${catalog.label}现货价格、常用规格、仓库来源和价格表。`,
  };
}

export function listLocalSeoRoutes(): LocalSeoRoute[] {
  const categoryRoutes = LOCAL_SEO_AREAS.flatMap((area) =>
    LOCAL_SEO_TOPICS.map((topic) => ({
      slug: buildLocalSeoSlug(area.slug, topic.slug),
      area,
      topic,
      kind: "category" as const,
    }))
  );
  const productRoutes = LOCAL_SEO_AREAS.flatMap((area) =>
    getLocalSeoProductTypes()
      .map((productType) => {
        const topic = buildProductTopic(productType);
        if (!topic) return null;
        return {
          slug: buildLocalSeoSlug(area.slug, topic.slug),
          area,
          topic,
          kind: "product" as const,
          productType,
        };
      })
      .filter((route): route is Exclude<typeof route, null> => route != null)
  );
  return [...categoryRoutes, ...productRoutes];
}

export function getLocalSeoRoute(slug: string) {
  const normalized = cleanText(slug).toLowerCase();
  return listLocalSeoRoutes().find((route) => route.slug === normalized) || null;
}

export async function getLocalSeoRouteBySlug(
  slug: string,
  productsByType: Map<string, ProductSpecSeoProduct>
) {
  const normalized = cleanText(slug).toLowerCase();
  const direct = getLocalSeoRoute(normalized);
  if (direct) return direct;

  const area = LOCAL_SEO_AREAS.find((item) => normalized.startsWith(`${item.slug}-`));
  if (!area) return null;
  const rest = normalized.slice(area.slug.length + 1);

  for (const productType of getLocalSeoProductTypes()) {
    const productSlug = getLocalProductSeoSlug(productType);
    if (!rest.startsWith(`${productSlug}-`)) continue;

    const product = productsByType.get(productType);
    if (!product) continue;
    const specSlug = rest.slice(productSlug.length + 1);
    const specs = await listProductSpecSeoEntries(product, { limit: 5000 });
    const spec = specs.find((entry) => entry.slug === specSlug);
    if (!spec) continue;

    const productTopic = buildProductTopic(productType);
    if (!productTopic) continue;

    return {
      slug: normalized,
      area,
      topic: {
        ...productTopic,
        slug: `${productSlug}-${spec.slug}`,
        label: `${spec.displaySpec}${productTopic.label}`,
        keywords: [
          `${spec.displaySpec}${productTopic.label}`,
          `${productTopic.label}${spec.displaySpec}`,
          `${productTopic.label}规格`,
          `${productTopic.label}价格表`,
        ],
        buyerIntent: `可查看${spec.displaySpec}${productTopic.label}现货报价、仓库来源和相近规格价格。`,
      },
      kind: "spec" as const,
      productType,
      spec: {
        slug: spec.slug,
        displaySpec: spec.displaySpec,
        priceTaxMin: spec.priceTaxMin,
      },
    };
  }

  return null;
}

export async function buildLocalSeoPageData(
  route: LocalSeoRoute,
  productsByType: Map<string, ProductSpecSeoProduct>
): Promise<LocalSeoPageData> {
  const productSummaries = await Promise.all(
    route.topic.productTypes.map(async (productType) => {
      const snapshotRows = await readUnifiedSnapshotRows(productType, {
        takeRaw: 80,
        takeFinal: 1000,
        dropInvalidPrice: true,
        includeWarehouseVariants: true,
        includeSourceVariants: false,
      });
      const rows =
        route.kind === "spec" && route.spec && route.productType === productType
          ? snapshotRows.filter(
              (row) => buildProductSpecSeoSlug(formatSpec(row)) === route.spec?.slug
            )
          : snapshotRows;

      const prices = aggregatePrices(rows);
      const dates = rows
        .map((row) => toDate(row.updatedAt))
        .filter((date): date is Date => date != null);
      const catalog = getCatalogItem(productType);
      const product = productsByType.get(productType);
      const productPath = getProductPath(product);
      const specEntries = product ? await listProductSpecSeoEntries(product, { limit: 10 }) : [];

      return {
        productType,
        label: catalog?.label || product?.name || productType,
        category: catalog?.category || route.topic.categoryLabel,
        priceTaxMin: prices.min,
        priceTaxMax: prices.max,
        quoteCount: rows.length,
        warehouseCount: new Set(
          rows.map((row) => cleanText(row.warehouseName || row.factory)).filter(Boolean)
        ).size,
        warehouses: uniqueStrings(
          rows.map((row) => row.warehouseName || row.factory),
          8
        ),
        materials: uniqueStrings(
          rows.map((row) => String(row.material || "").toUpperCase()),
          6
        ),
        specs: uniqueStrings(rows.map(formatSpec), 8),
        productPath,
        specLinks: specEntries.map((entry) => ({
          label: entry.displaySpec,
          href: buildLocalProductSpecSeoPath(route.area.slug, productType, entry.slug),
          productHref: productPath ? `${productPath}/${entry.slug}` : "",
          priceTaxMin: entry.priceTaxMin,
        })),
        updatedAt: dates.length ? new Date(Math.max(...dates.map((date) => date.getTime()))) : null,
      };
    })
  );

  const visibleSummaries = productSummaries
    .filter((summary) => summary.quoteCount > 0)
    .sort((a, b) => {
      if (a.priceTaxMin != null && b.priceTaxMin == null) return -1;
      if (a.priceTaxMin == null && b.priceTaxMin != null) return 1;
      return b.quoteCount - a.quoteCount;
    });
  const allRows = visibleSummaries.flatMap((summary) =>
    summary.priceTaxMin != null
      ? [summary.priceTaxMin, summary.priceTaxMax || summary.priceTaxMin]
      : []
  );
  const updatedAt = maxDate(visibleSummaries.map((summary) => summary.updatedAt));

  return {
    ...route,
    productSummaries: visibleSummaries,
    priceTaxMin: allRows.length ? Math.min(...allRows) : null,
    priceTaxMax: allRows.length ? Math.max(...allRows) : null,
    quoteCount: visibleSummaries.reduce((sum, item) => sum + item.quoteCount, 0),
    warehouseCount: new Set(visibleSummaries.flatMap((item) => item.warehouses)).size,
    warehouses: uniqueStrings(
      visibleSummaries.flatMap((item) => item.warehouses),
      10
    ),
    materials: uniqueStrings(
      visibleSummaries.flatMap((item) => item.materials),
      8
    ),
    updatedAt,
  };
}

export function getLocalSeoProductTypes() {
  return Array.from(new Set(LOCAL_SEO_TOPICS.flatMap((topic) => topic.productTypes))).filter(
    (productType) => PRODUCT_CATALOG.some((item) => item.code === productType)
  );
}

export async function listLocalSeoSitemapRoutes(
  productsByType: Map<string, ProductSpecSeoProduct>,
  options?: { includeSpecs?: boolean; specLimit?: number }
) {
  const baseRoutes = listLocalSeoRoutes();
  if (options?.includeSpecs === false) return baseRoutes;

  const specLimit = Math.max(1, options?.specLimit ?? 40);
  const specRoutes: LocalSeoRoute[] = [];

  for (const area of LOCAL_SEO_AREAS) {
    for (const productType of getLocalSeoProductTypes()) {
      const product = productsByType.get(productType);
      const productTopic = buildProductTopic(productType);
      if (!product || !productTopic) continue;

      const specs = await listProductSpecSeoEntries(product, { limit: specLimit });
      for (const spec of specs) {
        specRoutes.push({
          slug: `${area.slug}-${getLocalProductSeoSlug(productType)}-${spec.slug}`,
          area,
          topic: {
            ...productTopic,
            slug: `${getLocalProductSeoSlug(productType)}-${spec.slug}`,
            label: `${spec.displaySpec}${productTopic.label}`,
            keywords: [
              `${spec.displaySpec}${productTopic.label}`,
              `${productTopic.label}${spec.displaySpec}`,
              `${productTopic.label}价格`,
            ],
            buyerIntent: `可查看${spec.displaySpec}${productTopic.label}现货报价和仓库来源。`,
          },
          kind: "spec",
          productType,
          spec: {
            slug: spec.slug,
            displaySpec: spec.displaySpec,
            priceTaxMin: spec.priceTaxMin,
          },
        });
      }
    }
  }

  return [...baseRoutes, ...specRoutes];
}
