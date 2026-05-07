// src/app/sitemap.ts
import type { MetadataRoute } from "next";
import { prisma } from "@/lib/prisma";
import { listDailyPriceReports } from "@/lib/daily-price-reports";
import { listProductSpecSeoEntries, type ProductSpecSeoProduct } from "@/lib/seo/productSpecSeo";
import { listLocalSeoSitemapRoutes } from "@/lib/seo/localProductSeo";
import { resolveProductCode } from "@/lib/productCatalog";

export const runtime = "nodejs";
export const revalidate = 3600;

function getBaseUrl() {
  const raw = process.env.NEXT_PUBLIC_BASE_URL || "https://gangxintong.com";
  return raw.replace(/\/+$/, "");
}

function maxDate(input: Array<Date | null | undefined>): Date {
  const dates = input.filter((v): v is Date => v instanceof Date);
  if (dates.length === 0) return new Date();
  return new Date(Math.max(...dates.map((d) => d.getTime())));
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getBaseUrl();

  const [products, newsList, projects, dailyReports] = await Promise.all([
    prisma.product.findMany({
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
    }),
    prisma.news.findMany({
      where: {
        AND: [
          { NOT: [{ title: "" }, { title: "未命名新闻" }] },
          { OR: [{ status: "published" }, { status: null }] },
        ],
      },
      select: { id: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.project.findMany({
      where: { isPublished: true },
      select: { code: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
    }),
    listDailyPriceReports(200),
  ]);

  const latestProductUpdatedAt = maxDate(products.map((p) => p.updatedAt));
  const latestNewsUpdatedAt = maxDate(newsList.map((n) => n.updatedAt));
  const latestProjectUpdatedAt = maxDate(projects.map((p) => p.updatedAt));

  const staticPages: MetadataRoute.Sitemap = [
    {
      url: `${baseUrl}/`,
      lastModified: maxDate([latestProductUpdatedAt, latestNewsUpdatedAt, latestProjectUpdatedAt]),
      changeFrequency: "daily",
      priority: 1,
    },
    {
      url: `${baseUrl}/prices`,
      lastModified: latestProductUpdatedAt,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/products`,
      lastModified: latestProductUpdatedAt,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/products/caogang`,
      lastModified: latestProductUpdatedAt,
      changeFrequency: "weekly",
      priority: 0.75,
    },
    {
      url: `${baseUrl}/projects`,
      lastModified: latestProjectUpdatedAt,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/news`,
      lastModified: latestNewsUpdatedAt,
      changeFrequency: "daily",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/price-reports`,
      lastModified: maxDate(dailyReports.map((report) => new Date(report.updatedAt))),
      changeFrequency: "daily",
      priority: 0.85,
    },
    {
      url: `${baseUrl}/company-news`,
      lastModified: latestNewsUpdatedAt,
      changeFrequency: "weekly",
      priority: 0.65,
    },
    {
      url: `${baseUrl}/contact`,
      lastModified: latestProjectUpdatedAt,
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: `${baseUrl}/standards`,
      lastModified: maxDate([latestProductUpdatedAt, latestNewsUpdatedAt]),
      changeFrequency: "monthly",
      priority: 0.65,
    },
    {
      url: `${baseUrl}/weights`,
      lastModified: latestProductUpdatedAt,
      changeFrequency: "monthly",
      priority: 0.55,
    },
    {
      url: `${baseUrl}/weights/universal`,
      lastModified: latestProductUpdatedAt,
      changeFrequency: "monthly",
      priority: 0.5,
    },
  ];

  const productPages: MetadataRoute.Sitemap = products.map((product) => {
    const detailPath = product.slug ? `/products/${product.slug}` : `/products/p-${product.id}`;
    return {
      url: `${baseUrl}${detailPath}`,
      lastModified: product.updatedAt,
      changeFrequency: "weekly",
      priority: 0.75,
    };
  });

  const productFamilyRepresentatives = new Map<string, ProductSpecSeoProduct>();
  for (const product of products) {
    const productType =
      resolveProductCode(product.productType) || String(product.productType || "");
    if (!productType) continue;
    if (productFamilyRepresentatives.has(productType)) continue;
    productFamilyRepresentatives.set(productType, product);
  }

  const productSpecPages: MetadataRoute.Sitemap = (
    await Promise.all(
      Array.from(productFamilyRepresentatives.values()).map(async (product) => {
        const productPath = product.slug
          ? `/products/${product.slug}`
          : `/products/p-${product.id}`;
        const specs = await listProductSpecSeoEntries(product, { limit: 40 });
        return specs.map((spec) => ({
          url: `${baseUrl}${productPath}/${spec.slug}`,
          lastModified: spec.updatedAt || product.updatedAt,
          changeFrequency: "daily" as const,
          priority: 0.68,
        }));
      })
    )
  ).flat();

  const localProductPages: MetadataRoute.Sitemap = (
    await listLocalSeoSitemapRoutes(productFamilyRepresentatives, { specLimit: 40 })
  ).map((route) => ({
    url: `${baseUrl}/steel/${route.slug}`,
    lastModified: latestProductUpdatedAt,
    changeFrequency: "daily",
    priority: route.kind === "spec" ? 0.62 : route.kind === "product" ? 0.7 : 0.72,
  }));

  const newsPages: MetadataRoute.Sitemap = newsList.map((news) => ({
    url: `${baseUrl}/news/${news.id}`,
    lastModified: news.updatedAt,
    changeFrequency: "daily",
    priority: 0.7,
  }));

  const projectPages: MetadataRoute.Sitemap = projects
    .filter((project) => String(project.code || "").trim().length > 0)
    .map((project) => ({
      url: `${baseUrl}/projects/${encodeURIComponent(project.code)}`,
      lastModified: project.updatedAt,
      changeFrequency: "weekly",
      priority: 0.7,
    }));

  const dailyReportPages: MetadataRoute.Sitemap = dailyReports.map((report) => ({
    url: `${baseUrl}/price-reports/${report.slug}`,
    lastModified: new Date(report.updatedAt),
    changeFrequency: "daily",
    priority: 0.78,
  }));

  return [
    ...staticPages,
    ...productPages,
    ...productSpecPages,
    ...localProductPages,
    ...newsPages,
    ...projectPages,
    ...dailyReportPages,
  ];
}
