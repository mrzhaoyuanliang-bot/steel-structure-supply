import type { MetadataRoute } from "next";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const revalidate = 3600;

const BASE_URL = "https://mysteelhub.com";

function latestDate(values: Array<Date | null | undefined>): Date {
  const timestamps = values
    .filter((value): value is Date => value instanceof Date)
    .map((value) => value.getTime());
  return timestamps.length ? new Date(Math.max(...timestamps)) : new Date();
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, projects] = await Promise.all([
    prisma.product.findMany({
      select: { id: true, slug: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.project.findMany({
      where: { isPublished: true },
      select: { code: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
    }),
  ]);

  const productUpdatedAt = latestDate(products.map((product) => product.updatedAt));
  const projectUpdatedAt = latestDate(projects.map((project) => project.updatedAt));

  const staticPages: MetadataRoute.Sitemap = [
    {
      url: `${BASE_URL}/`,
      lastModified: latestDate([productUpdatedAt, projectUpdatedAt]),
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${BASE_URL}/products`,
      lastModified: productUpdatedAt,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/projects`,
      lastModified: projectUpdatedAt,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/contact`,
      lastModified: latestDate([productUpdatedAt, projectUpdatedAt]),
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/privacy`,
      lastModified: new Date("2026-07-15T00:00:00.000Z"),
      changeFrequency: "yearly",
      priority: 0.3,
    },
  ];

  const productPages: MetadataRoute.Sitemap = products.map((product) => ({
    url: `${BASE_URL}/products/${product.slug || `p-${product.id}`}`,
    lastModified: product.updatedAt,
    changeFrequency: "monthly",
    priority: 0.75,
  }));

  const projectPages: MetadataRoute.Sitemap = projects
    .filter((project) => String(project.code || "").trim().length > 0)
    .map((project) => ({
      url: `${BASE_URL}/projects/${encodeURIComponent(project.code)}`,
      lastModified: project.updatedAt,
      changeFrequency: "monthly",
      priority: 0.7,
    }));

  return [...staticPages, ...productPages, ...projectPages];
}
