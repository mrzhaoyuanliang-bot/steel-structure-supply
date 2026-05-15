import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import {
  buildLocalSeoPageData,
  getLocalSeoProductTypes,
  getLocalSeoRouteBySlug,
  listLocalSeoRoutes,
  type LocalSeoPageData,
} from "@/lib/seo/localProductSeo";
import { resolveProductCode } from "@/lib/productCatalog";
import type { ProductSpecSeoProduct } from "@/lib/seo/productSpecSeo";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ slug: string }>;
};

function getSiteBaseUrl() {
  const raw = process.env.NEXT_PUBLIC_BASE_URL || "https://gangxintong.com";
  try {
    return new URL(raw.replace(/\/+$/, ""));
  } catch {
    return new URL("https://gangxintong.com");
  }
}

function formatPrice(price: number | null) {
  if (price == null) return "实时询价";
  return `${new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 0 }).format(price)} 元/吨`;
}

function formatDate(value: Date | null) {
  if (!value) return "";
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(value);
}

function formatPriceRange(data: Pick<LocalSeoPageData, "priceTaxMin" | "priceTaxMax">) {
  if (data.priceTaxMin == null) return "实时询价";
  if (data.priceTaxMax == null || data.priceTaxMax === data.priceTaxMin) {
    return formatPrice(data.priceTaxMin);
  }
  return `${formatPrice(data.priceTaxMin)} - ${formatPrice(data.priceTaxMax)}`;
}

function uniqueTextList(values: string[]) {
  return Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)));
}

async function getProductRepresentatives() {
  const productTypes = new Set(getLocalSeoProductTypes());
  const products = await prisma.product.findMany({
    select: {
      id: true,
      name: true,
      slug: true,
      category: true,
      productType: true,
      spec: true,
      main_image: true,
      updatedAt: true,
    },
    orderBy: { updatedAt: "desc" },
  });

  const map = new Map<string, ProductSpecSeoProduct>();
  for (const product of products) {
    const productType =
      resolveProductCode(product.productType) || String(product.productType || "");
    if (!productType || !productTypes.has(productType) || map.has(productType)) continue;
    map.set(productType, product);
  }
  return map;
}

async function getPageData(slug: string) {
  const productsByType = await getProductRepresentatives();
  const route = await getLocalSeoRouteBySlug(slug, productsByType);
  if (!route) return null;
  return buildLocalSeoPageData(route, productsByType);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const data = await getPageData(slug);
  if (!data || data.quoteCount <= 0) {
    return { title: "钢材现货报价未找到", robots: { index: false, follow: true } };
  }

  const baseUrl = getSiteBaseUrl();
  const canonicalPath = `/steel/${data.slug}`;
  const title = `${data.area.titlePrefix}${data.topic.label}今日价格_${data.area.titlePrefix}${data.topic.label}厂家现货报价 - 钢信通`;
  const description =
    `钢信通汇总${data.area.label}${data.topic.label}现货报价，` +
    `参考价格${formatPriceRange(data)}，覆盖${data.warehouseCount || data.quoteCount}个仓库/厂家来源，` +
    `提供${data.topic.keywords.join("、")}常用规格和价格表入口。`;

  const shouldIndex = data.kind !== "spec";

  return {
    metadataBase: baseUrl,
    title,
    description,
    keywords: [
      `${data.area.label}${data.topic.label}`,
      `${data.area.label}${data.topic.label}价格`,
      `${data.area.label}${data.topic.label}厂家`,
      `${data.area.label}${data.topic.label}价格表`,
      ...data.topic.keywords.map((keyword) => `${data.area.label}${keyword}`),
    ],
    alternates: { canonical: canonicalPath },
    robots: { index: shouldIndex, follow: true },
    openGraph: {
      type: "website",
      url: new URL(canonicalPath, baseUrl).toString(),
      title,
      description,
    },
  };
}

export default async function LocalSteelSeoPage({ params }: Props) {
  const { slug } = await params;
  const data = await getPageData(slug);
  if (!data || data.quoteCount <= 0) notFound();

  const baseUrl = getSiteBaseUrl();
  const pagePath = `/steel/${data.slug}`;
  const relatedSearches = uniqueTextList(data.topic.keywords);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: `${data.area.label}${data.topic.label}今日价格与厂家现货报价`,
    description: `${data.area.label}${data.topic.label}现货报价、常用规格、仓库厂家来源和价格表入口。`,
    url: new URL(pagePath, baseUrl).toString(),
    mainEntity: data.productSummaries.slice(0, 8).map((product) => ({
      "@type": "Product",
      name: `${data.area.label}${product.label}`,
      category: product.category,
      offers:
        product.priceTaxMin != null
          ? {
              "@type": "AggregateOffer",
              priceCurrency: "CNY",
              lowPrice: product.priceTaxMin,
              highPrice: product.priceTaxMax || product.priceTaxMin,
              offerCount: Math.max(1, product.quoteCount),
              availability: "https://schema.org/InStock",
            }
          : undefined,
    })),
  };

  return (
    <main className="min-h-screen bg-gray-50">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <section className="border-b border-gray-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
          <nav className="mb-4 text-sm text-gray-500">
            <Link href="/" className="hover:text-green-700">
              首页
            </Link>
            <span className="mx-2">/</span>
            <Link href="/products" className="hover:text-green-700">
              产品中心
            </Link>
            <span className="mx-2">/</span>
            <span className="text-gray-700">
              {data.area.label}
              {data.topic.label}
            </span>
          </nav>

          <div className="grid gap-6 lg:grid-cols-[1fr_340px] lg:items-end">
            <div>
              <p className="mb-2 text-sm font-medium text-green-700">
                {data.area.label}钢材现货报价
              </p>
              <h1 className="text-2xl font-bold leading-tight text-gray-950 sm:text-3xl">
                {data.area.label}
                {data.topic.label}今日价格与厂家现货报价
              </h1>
              <p className="mt-3 max-w-3xl text-base leading-7 text-gray-600">
                {data.area.description}
                {data.topic.buyerIntent}
                当前汇总{data.quoteCount}条现货报价记录
                {data.warehouseCount ? `，可参考${data.warehouseCount}个仓库/货源` : ""}。
              </p>
            </div>

            <div className="rounded-lg border border-gray-200 bg-gray-50 p-5">
              <div className="text-sm text-gray-500">参考含税价区间</div>
              <div className="mt-2 text-2xl font-bold text-red-600">{formatPriceRange(data)}</div>
              {data.updatedAt ? (
                <div className="mt-2 text-xs text-gray-500">
                  更新时间：{formatDate(data.updatedAt)}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-6 px-4 py-8 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <div className="rounded-lg border border-gray-200 bg-white p-5">
            <h2 className="mb-4 text-lg font-semibold text-gray-950">
              {data.area.label}
              {data.topic.label}价格表
            </h2>
            <div className="overflow-hidden rounded-lg border border-gray-200">
              <div className="grid grid-cols-[1.2fr_1fr_1fr] bg-gray-50 px-4 py-3 text-sm font-medium text-gray-600 sm:grid-cols-[1.2fr_1fr_1fr_1fr]">
                <span>品类</span>
                <span>参考价</span>
                <span>常用规格</span>
                <span className="hidden sm:block">仓库/来源</span>
              </div>
              {data.productSummaries.slice(0, 12).map((product) => (
                <div
                  key={product.productType}
                  className="grid grid-cols-[1.2fr_1fr_1fr] border-t border-gray-100 px-4 py-3 text-sm text-gray-700 sm:grid-cols-[1.2fr_1fr_1fr_1fr]"
                >
                  <div>
                    {product.productPath ? (
                      <Link
                        href={product.productPath}
                        className="font-medium text-gray-950 hover:text-green-700"
                      >
                        {product.label}
                      </Link>
                    ) : (
                      <span className="font-medium text-gray-950">{product.label}</span>
                    )}
                    <div className="mt-1 text-xs text-gray-500">{product.quoteCount}条报价</div>
                  </div>
                  <div className="font-medium text-red-600">{formatPriceRange(product)}</div>
                  <div className="text-gray-600">
                    {product.specs.slice(0, 3).join("、") || "多规格"}
                  </div>
                  <div className="hidden text-gray-600 sm:block">
                    {product.warehouses.slice(0, 3).join("、") || "按仓库确认"}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-gray-200 bg-white p-5">
            <h2 className="mb-4 text-lg font-semibold text-gray-950">常用规格入口</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {data.productSummaries
                .flatMap((product) =>
                  product.specLinks
                    .filter((item) => item.href)
                    .slice(0, 4)
                    .map((item) => ({ ...item, productLabel: product.label }))
                )
                .slice(0, 16)
                .map((item) => (
                  <Link
                    key={`${item.href}-${item.label}`}
                    href={item.href}
                    className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm hover:border-green-200 hover:bg-green-50"
                  >
                    <span className="font-medium text-gray-950">
                      {item.productLabel}
                      {item.label}
                    </span>
                    <span className="ml-2 text-gray-500">{formatPrice(item.priceTaxMin)}</span>
                  </Link>
                ))}
            </div>
          </div>

          <div className="rounded-lg border border-gray-200 bg-white p-5">
            <h2 className="mb-3 text-lg font-semibold text-gray-950">常用查询工具</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <Link
                href="/prices"
                className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm font-medium text-gray-800 hover:border-green-200 hover:bg-green-50"
              >
                钢材价格查询
              </Link>
              <Link
                href="/weights"
                className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm font-medium text-gray-800 hover:border-green-200 hover:bg-green-50"
              >
                理论重量查询
              </Link>
              <Link
                href="/products"
                className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm font-medium text-gray-800 hover:border-green-200 hover:bg-green-50"
              >
                产品中心
              </Link>
            </div>
          </div>

          <div className="rounded-lg border border-gray-200 bg-white p-5">
            <h2 className="mb-3 text-lg font-semibold text-gray-950">采购说明</h2>
            <p className="text-sm leading-7 text-gray-600">
              页面价格来自钢信通已发布的现货报价记录，仅作询价参考。实际成交价会随材质、仓库、
              采购数量、运距和当日行情变化。下单前建议确认规格、材质、开票方式、重量方式和交货地点。
            </p>
          </div>
        </div>

        <aside className="space-y-4">
          <div className="rounded-lg border border-gray-200 bg-white p-5">
            <h2 className="mb-3 text-base font-semibold text-gray-950">相关搜索</h2>
            <div className="flex flex-wrap gap-2">
              {relatedSearches.map((keyword) => (
                <span
                  key={keyword}
                  className="rounded border border-gray-200 bg-gray-50 px-3 py-1 text-sm text-gray-700"
                >
                  {data.area.label}
                  {keyword}
                </span>
              ))}
            </div>
          </div>

          {data.warehouses.length ? (
            <div className="rounded-lg border border-gray-200 bg-white p-5">
              <h2 className="mb-3 text-base font-semibold text-gray-950">可参考仓库/货源</h2>
              <div className="flex flex-wrap gap-2">
                {data.warehouses.map((warehouse) => (
                  <span
                    key={warehouse}
                    className="rounded border border-gray-200 bg-gray-50 px-3 py-1 text-sm text-gray-700"
                  >
                    {warehouse}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {data.productSummaries.some((product) =>
            product.specLinks.some((item) => item.productHref)
          ) ? (
            <div className="rounded-lg border border-gray-200 bg-white p-5">
              <h2 className="mb-3 text-base font-semibold text-gray-950">更多规格报价</h2>
              <div className="space-y-2">
                {data.productSummaries
                  .flatMap((product) =>
                    product.specLinks
                      .filter((item) => item.productHref)
                      .slice(0, 2)
                      .map((item) => ({ ...item, productLabel: product.label }))
                  )
                  .slice(0, 8)
                  .map((item) => (
                    <Link
                      key={item.productHref}
                      href={item.productHref}
                      className="block rounded border border-gray-100 px-3 py-2 text-sm text-gray-700 hover:border-green-200 hover:bg-green-50"
                    >
                      {item.productLabel}
                      {item.label}规格报价
                    </Link>
                  ))}
              </div>
            </div>
          ) : null}

          <div className="rounded-lg border border-gray-200 bg-white p-5">
            <h2 className="mb-3 text-base font-semibold text-gray-950">相关地区品类</h2>
            <div className="space-y-2">
              {listLocalSeoRoutes()
                .filter((route) => route.slug !== data.slug)
                .filter(
                  (route) =>
                    route.area.slug === data.area.slug || route.topic.slug === data.topic.slug
                )
                .slice(0, 10)
                .map((route) => (
                  <Link
                    key={route.slug}
                    href={`/steel/${route.slug}`}
                    className="block rounded border border-gray-100 px-3 py-2 text-sm text-gray-700 hover:border-green-200 hover:bg-green-50"
                  >
                    {route.area.label}
                    {route.topic.label}报价
                  </Link>
                ))}
            </div>
          </div>
        </aside>
      </section>
    </main>
  );
}
