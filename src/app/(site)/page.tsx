// src/app/(site)/page.tsx

import type { Metadata } from "next";
import { cache } from "react";
import HomeClient from "@/app/HomeClient";
import { getDB, isRecoverableMysqlPoolError, resetDBPool } from "@/lib/db";
import { BASE_PRICE_PRODUCTS, PRODUCT_CATALOG } from "@/lib/productCatalog";
import { loadHomeInitialData } from "@/lib/homeInitialData";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

type AnyRow = Record<string, unknown>;
type DbQueryResult = [unknown[], unknown];
type DbLike = {
  query: (sql: string, params: unknown[]) => Promise<DbQueryResult>;
};
type SiteSettingsRow = {
  company_name?: string | null;
  site_name?: string | null;
  slogan?: string | null;
  seo_title?: string | null;
  seo_desc?: string | null;
  seo_keywords?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  logo_url?: string | null;
} & Record<string, unknown>;
type BannerRow = { image_url: string; title?: string | null; link_url?: string | null };
type JsonLd = {
  "@context": string;
  "@graph": Array<Record<string, unknown>>;
};

async function safeQuery(db: DbLike, sql: string, params: unknown[] = []) {
  try {
    const [rows] = await db.query(sql, params);
    return (rows || []) as AnyRow[];
  } catch (error) {
    if (isRecoverableMysqlPoolError(error)) {
      try {
        const freshDb = (await resetDBPool()) as DbLike;
        const [rows] = await freshDb.query(sql, params);
        return (rows || []) as AnyRow[];
      } catch {}
    }
    return [] as AnyRow[];
  }
}

const getSiteSettings = cache(async (): Promise<SiteSettingsRow> => {
  const db = (await getDB()) as DbLike;
  let rows = await safeQuery(db, "SELECT * FROM SiteSettings ORDER BY id DESC LIMIT 1");
  if (rows.length === 0) {
    rows = await safeQuery(db, "SELECT * FROM sitesettings ORDER BY id DESC LIMIT 1");
  }
  if (rows.length === 0) {
    rows = await safeQuery(db, "SELECT * FROM site_settings ORDER BY id DESC LIMIT 1");
  }
  return rows?.[0] || {};
});

const getBanners = cache(async (limit = 6): Promise<BannerRow[]> => {
  const db = (await getDB()) as DbLike;
  let rows = await safeQuery(
    db,
    `SELECT image_url, title, link_url FROM Banner ORDER BY id DESC LIMIT ${limit}`
  );
  if (rows.length === 0) {
    rows = await safeQuery(
      db,
      `SELECT image_url, title, link_url FROM banners ORDER BY id DESC LIMIT ${limit}`
    );
  }
  return rows as BannerRow[];
});

function pick<T>(row: AnyRow, keys: string[], fallback: T): T {
  for (const k of keys) {
    const v = row?.[k];
    if (v !== undefined && v !== null && v !== "") return v as T;
  }
  return fallback;
}

function passthroughUrl(u: string | null | undefined) {
  // ✅ OSS 已弃用：这里不做签名、不做改写，原样透传
  return u || null;
}

function buildAutoKeywords(companyName: string) {
  const geo = ["天津", "静海", "大邱庄", "河北", "华北", "唐山", "沧州", "胜芳", "霸州"];
  const intents = ["价格", "报价", "今日价格", "今日行情", "厂家报价", "现货规格表", "含税价"];

  const baseProducts = BASE_PRICE_PRODUCTS.map((p) => p.label);
  const allCatalogLabels = PRODUCT_CATALOG.map((p) => p.label);

  const core = [
    companyName,
    `${companyName} 钢材`,
    "钢材价格查询",
    "钢材报价平台",
    "厂家直发钢材",
    "今日钢材价格表",
  ];

  const autoKeywords: string[] = [...core];

  geo.forEach((g) => {
    baseProducts.forEach((p) => {
      intents.slice(0, 3).forEach((i) => {
        autoKeywords.push(`${g}${p}${i}`);
      });
    });
  });

  const catalogTail = allCatalogLabels.slice(0, 30).map((x) => `${x}价格`);
  return Array.from(new Set([...autoKeywords, ...catalogTail])).slice(0, 120);
}

function getSiteBaseUrl() {
  const raw = process.env.NEXT_PUBLIC_BASE_URL || "https://www.gangxintong.com";
  try {
    return new URL(raw);
  } catch {
    return new URL("https://www.gangxintong.com");
  }
}

function pickPrimaryPhone(input: unknown) {
  const raw = String(input || "").trim();
  if (!raw) return undefined;
  if (!raw.startsWith("[")) return raw;
  try {
    const parsed = JSON.parse(raw) as unknown[];
    if (!Array.isArray(parsed)) return undefined;
    const first = String(parsed[0] || "").trim();
    return first || undefined;
  } catch {
    return undefined;
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const [settings, banners] = await Promise.all([getSiteSettings(), getBanners(1)]);

  const ogImage = passthroughUrl(pick<string | null>(banners?.[0] || {}, ["image_url"], null));

  const companyName =
    String(settings?.company_name || settings?.site_name || "").trim() ||
    "天津市钢信通商贸有限公司";

  const title =
    String(settings?.seo_title || "").trim() ||
    `${companyName}｜钢材价格查询·厂家直发·带钢/管材/型钢`;
  const description =
    String(settings?.seo_desc || settings?.slogan || "").trim() ||
    "钢材价格与库存中控平台：厂家直发、真实报价、支持含税/不含税，提供带钢、镀锌带钢、管材、型钢等产品的智能查价与行情快照。";

  const keywords =
    (settings?.seo_keywords && String(settings.seo_keywords).trim()) ||
    buildAutoKeywords(companyName).join("，");

  const baseUrl = getSiteBaseUrl();

  return {
    metadataBase: baseUrl,
    title,
    description,
    keywords,
    alternates: { canonical: "/" },
    robots: { index: true, follow: true },
    openGraph: {
      type: "website",
      url: baseUrl.toString(),
      title,
      description,
      images: ogImage ? [{ url: ogImage }] : undefined,
    },
  };
}

export default async function Page() {
  const [settings, banners, initialData] = await Promise.all([
    getSiteSettings(),
    getBanners(6),
    loadHomeInitialData(),
  ]);

  const companyName: string =
    String(settings?.company_name || settings?.site_name || "").trim() ||
    "天津市钢信通商贸有限公司";
  const baseUrl = getSiteBaseUrl().toString();
  const logoUrl = settings?.logo_url || `${baseUrl.replace(/\/$/, "")}/logo.png`;

  const jsonLd: JsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        name: companyName,
        url: baseUrl,
        telephone: pickPrimaryPhone(settings?.phone),
        email: settings?.email || undefined,
        address: settings?.address || undefined,
        logo: logoUrl,
      },
      {
        "@type": "WebSite",
        name: companyName,
        url: baseUrl,
        potentialAction: {
          "@type": "SearchAction",
          target: `${baseUrl.replace(/\/$/, "")}/prices?q={search_term_string}`,
          "query-input": "required name=search_term_string",
        },
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <HomeClient
        settings={settings}
        banners={banners}
        priceRows={initialData.priceRows}
        projects={initialData.projects}
        productGallery={initialData.productGallery}
      />
    </>
  );
}
