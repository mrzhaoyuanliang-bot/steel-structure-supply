import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import {
  getProductSpecSeoEntry,
  listProductSpecSeoEntries,
  type ProductSpecSeoProduct,
} from "@/lib/seo/productSpecSeo";
import { getProductLabel, resolveProductCode } from "@/lib/productCatalog";
import {
  buildLocalProductSeoPath,
  buildLocalProductSpecSeoPath,
  getPrimaryLocalSeoAreas,
} from "@/lib/seo/localProductSeo";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ slug: string; specSlug: string }>;
};

function getSiteBaseUrl() {
  const raw = process.env.NEXT_PUBLIC_BASE_URL || "https://gangxintong.com";
  try {
    return new URL(raw.replace(/\/+$/, ""));
  } catch {
    return new URL("https://gangxintong.com");
  }
}

function parseProductIdSlug(value: string) {
  const match = String(value || "").match(/^(?:p-|product-)(\d+)$/i);
  if (!match?.[1]) return null;
  const id = Number(match[1]);
  return Number.isFinite(id) ? id : null;
}

async function getProductBySlug(slug: string): Promise<ProductSpecSeoProduct | null> {
  const key = String(slug || "").trim();
  if (!key) return null;

  const id = parseProductIdSlug(key);
  return prisma.product.findFirst({
    where: id ? { id } : { slug: key },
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
  });
}

function formatPrice(price: number | null) {
  if (price == null) return "一单一议";
  return `${new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 0 }).format(price)} 元/吨起`;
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

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, specSlug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) return { title: "规格报价未找到" };

  const entry = await getProductSpecSeoEntry(product, specSlug);
  if (!entry) return { title: "规格报价未找到", robots: { index: false, follow: true } };

  const productName =
    getProductLabel(resolveProductCode(product.productType) || product.productType) || product.name;
  const canonicalPath = `/products/${product.slug || `p-${product.id}`}/${entry.slug}`;
  const baseUrl = getSiteBaseUrl();
  const title = `${entry.displaySpec}${productName}今日报价_天津大邱庄现货价格 - 钢信通`;
  const description =
    `钢信通提供${entry.displaySpec}${productName}今日现货报价，` +
    `参考价${formatPrice(entry.priceTaxMin)}，覆盖${entry.warehouseCount || entry.quoteCount}个报价来源，支持规格、材质和仓库比价。`;

  return {
    metadataBase: baseUrl,
    title,
    description,
    keywords: [
      `${entry.displaySpec}${productName}`,
      `${entry.displaySpec}${productName}价格`,
      `${entry.displaySpec}${productName}今日报价`,
      `天津${productName}现货`,
      `大邱庄${productName}价格`,
    ],
    alternates: { canonical: canonicalPath },
    robots: { index: true, follow: true },
    openGraph: {
      type: "website",
      url: new URL(canonicalPath, baseUrl).toString(),
      title,
      description,
      images: product.main_image ? [product.main_image] : undefined,
    },
  };
}

export default async function ProductSpecSeoPage({ params }: Props) {
  const { slug, specSlug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();

  const entry = await getProductSpecSeoEntry(product, specSlug);
  if (!entry) notFound();

  const relatedSpecs = (await listProductSpecSeoEntries(product, { limit: 12 })).filter(
    (item) => item.slug !== entry.slug
  );
  const productSlug = product.slug || `p-${product.id}`;
  const productName =
    getProductLabel(resolveProductCode(product.productType) || product.productType) || product.name;
  const productType = resolveProductCode(product.productType) || product.productType || "";
  const localSeoAreas = productType ? getPrimaryLocalSeoAreas(4) : [];
  const baseUrl = getSiteBaseUrl();
  const pagePath = `/products/${productSlug}/${entry.slug}`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: `${entry.displaySpec}${productName}`,
    category: product.category || undefined,
    image: product.main_image || undefined,
    url: new URL(pagePath, baseUrl).toString(),
    offers:
      entry.priceTaxMin != null
        ? {
            "@type": "AggregateOffer",
            priceCurrency: "CNY",
            lowPrice: entry.priceTaxMin,
            highPrice: entry.priceTaxMax || entry.priceTaxMin,
            offerCount: Math.max(1, entry.quoteCount),
            availability: "https://schema.org/InStock",
          }
        : undefined,
  };

  return (
    <main className="min-h-screen bg-gray-50">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <section className="bg-white border-b border-gray-200">
        <div className="max-w-6xl mx-auto px-4 py-8">
          <nav className="text-sm text-gray-500 mb-4">
            <Link href="/products" className="hover:text-green-700">
              产品中心
            </Link>
            <span className="mx-2">/</span>
            <Link href={`/products/${productSlug}`} className="hover:text-green-700">
              {productName}
            </Link>
            <span className="mx-2">/</span>
            <span className="text-gray-700">{entry.displaySpec}</span>
          </nav>

          <div className="grid gap-6 lg:grid-cols-[1fr_320px] lg:items-end">
            <div>
              <p className="text-sm font-medium text-green-700 mb-2">钢信通规格报价</p>
              <h1 className="text-2xl sm:text-3xl font-bold text-gray-950 leading-tight">
                {entry.displaySpec}
                {productName}今日现货报价
              </h1>
              <p className="mt-3 text-gray-600 leading-7">
                汇总{entry.quoteCount}条报价快照
                {entry.warehouseCount ? `，覆盖${entry.warehouseCount}个仓库/来源` : ""}
                {entry.materials.length ? `，常见材质：${entry.materials.join("、")}` : ""}。
              </p>
            </div>

            <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
              <div className="text-sm text-gray-500">参考含税价</div>
              <div className="mt-1 text-2xl font-bold text-red-600">
                {formatPrice(entry.priceTaxMin)}
              </div>
              {entry.updatedAt ? (
                <div className="mt-2 text-xs text-gray-500">
                  更新时间：{formatDate(entry.updatedAt)}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-4 py-8 grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <div className="bg-white border border-gray-200 rounded-lg p-5">
            <h2 className="text-lg font-semibold text-gray-950 mb-4">规格摘要</h2>
            <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
              <div>
                <dt className="text-gray-500">品名</dt>
                <dd className="mt-1 font-medium text-gray-900">{productName}</dd>
              </div>
              <div>
                <dt className="text-gray-500">规格</dt>
                <dd className="mt-1 font-medium text-gray-900">{entry.spec}</dd>
              </div>
              <div>
                <dt className="text-gray-500">厚度</dt>
                <dd className="mt-1 font-medium text-gray-900">{entry.thickness || "按规格"}</dd>
              </div>
              <div>
                <dt className="text-gray-500">报价来源</dt>
                <dd className="mt-1 font-medium text-gray-900">{entry.quoteCount} 条</dd>
              </div>
            </dl>
          </div>

          {entry.warehouses.length ? (
            <div className="bg-white border border-gray-200 rounded-lg p-5">
              <h2 className="text-lg font-semibold text-gray-950 mb-4">可参考仓库</h2>
              <div className="flex flex-wrap gap-2">
                {entry.warehouses.map((warehouse) => (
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

          <div className="bg-white border border-gray-200 rounded-lg p-5">
            <h2 className="text-lg font-semibold text-gray-950 mb-3">报价说明</h2>
            <p className="text-sm leading-7 text-gray-600">
              页面价格来自钢信通已发布的现货报价记录，实际成交价会受材质、仓库、采购数量、
              运距和当日行情影响。采购前可进入产品详情页使用规格查询获取更完整的仓库比价。
            </p>
            <Link
              href={`/products/${productSlug}`}
              className="mt-4 inline-flex items-center rounded bg-green-700 px-4 py-2 text-sm font-medium text-white hover:bg-green-800"
            >
              查看产品详情与规格查询
            </Link>
          </div>

          {productType && localSeoAreas.length ? (
            <div className="bg-white border border-gray-200 rounded-lg p-5">
              <h2 className="text-lg font-semibold text-gray-950 mb-4">地区现货报价</h2>
              <div className="grid gap-2 sm:grid-cols-2">
                {localSeoAreas.map((area) => (
                  <Link
                    key={area.slug}
                    href={buildLocalProductSpecSeoPath(area.slug, productType, entry.slug)}
                    className="rounded border border-gray-100 bg-gray-50 px-3 py-2 text-sm text-gray-700 hover:border-green-200 hover:bg-green-50"
                  >
                    <span className="font-medium text-gray-950">
                      {area.label}
                      {entry.displaySpec}
                      {productName}
                    </span>
                    <span className="ml-2 text-gray-500">现货报价</span>
                  </Link>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        <aside className="space-y-4">
          {productType && localSeoAreas.length ? (
            <div className="bg-white border border-gray-200 rounded-lg p-5">
              <h2 className="text-base font-semibold text-gray-950 mb-3">地区价格表</h2>
              <div className="space-y-2">
                {localSeoAreas.map((area) => (
                  <Link
                    key={area.slug}
                    href={buildLocalProductSeoPath(area.slug, productType)}
                    className="block rounded border border-gray-100 px-3 py-2 text-sm text-gray-700 hover:border-green-200 hover:bg-green-50"
                  >
                    {area.label}
                    {productName}价格表
                  </Link>
                ))}
              </div>
            </div>
          ) : null}

          <div className="bg-white border border-gray-200 rounded-lg p-5">
            <h2 className="text-base font-semibold text-gray-950 mb-3">相关规格</h2>
            <div className="space-y-2">
              {relatedSpecs.slice(0, 8).map((item) => (
                <Link
                  key={item.slug}
                  href={`/products/${productSlug}/${item.slug}`}
                  className="block rounded border border-gray-100 px-3 py-2 text-sm text-gray-700 hover:border-green-200 hover:bg-green-50"
                >
                  <span className="font-medium">{item.displaySpec}</span>
                  <span className="ml-2 text-gray-500">{formatPrice(item.priceTaxMin)}</span>
                </Link>
              ))}
            </div>
          </div>
        </aside>
      </section>
    </main>
  );
}
