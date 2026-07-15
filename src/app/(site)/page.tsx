// src/app/(site)/page.tsx

import type { Metadata } from "next";
import { cache } from "react";
import HomeClient from "@/app/HomeClient";
import { getDB, isRecoverableMysqlPoolError, resetDBPool } from "@/lib/db";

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
  const core = [
    companyName,
    `${companyName} steel`,
    "steel structure supplier",
    "steel building solutions",
    "steel construction China",
    "structural steel supplier",
    "steel fabrication China",
    "steel portal frame",
    "steel beam column supplier",
  ];

  const autoKeywords: string[] = [...core];

  const scopes = [
    "steel structure", "steel building", "steel warehouse",
    "steel workshop", "steel carport", "steel shed",
  ];
  const qualifiers = ["supplier", "fabrication", "quote", "steel products"];
  scopes.forEach((s) => {
    qualifiers.slice(0, 3).forEach((q) => {
      autoKeywords.push(`${s} ${q}`);
    });
  });

  return Array.from(new Set(autoKeywords)).slice(0, 120);
}

function getSiteBaseUrl() {
  return new URL("https://mysteelhub.com");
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
  const [, banners] = await Promise.all([getSiteSettings(), getBanners(1)]);

  const ogImage = passthroughUrl(pick<string | null>(banners?.[0] || {}, ["image_url"], null));

  const baseUrl = getSiteBaseUrl();
  const title = "GXT Steel Hub | Steel Products & Fabrication Supply";
  const description =
    "Steel structure and steel products supplier offering steel fabrication, steel building solutions, steel warehouses, workshops, carports, and a full range of steel products including steel sheets, pipes, and profile steel. Send us your specs for a tailored quote.";
  const keywords = buildAutoKeywords("GXT Steel Hub").join(", ");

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
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ogImage ? [ogImage] : undefined,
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
    String(
      settings?.company_name_en ||
        settings?.site_name_en ||
        settings?.company_name ||
        settings?.site_name ||
        ""
    ).trim() ||
    "GXT Steel Hub";
  const baseUrl = getSiteBaseUrl().toString();
  const logoUrl = `${baseUrl.replace(/\/$/, "")}/logo.png`;

  const jsonLd: JsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        name: companyName,
        url: baseUrl,
        telephone: pickPrimaryPhone(settings?.phone),
        email: "wangnazhao@gmail.com",
        address: settings?.address || undefined,
        logo: logoUrl,
      },
      {
        "@type": "WebSite",
        name: companyName,
        url: baseUrl,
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
        priceRows={[]}
        projects={initialData.projects}
        productGallery={initialData.productGallery}
      />
    </>
  );
}
