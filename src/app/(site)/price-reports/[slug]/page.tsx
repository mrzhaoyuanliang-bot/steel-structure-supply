import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  countDailyPriceReportItems,
  formatReportDateCN,
  getDailyPriceReportBySlug,
  getDailyPriceReportConfig,
  listDailyPriceReportHistory,
  listDailyPriceReportItems,
  type DailyPriceReport,
  type DailyPriceReportItem,
} from "@/lib/daily-price-reports";
import DailyPriceReportDetailClient from "./DailyPriceReportDetailClient";

export const runtime = "nodejs";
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

function toNum(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function serializeReport(report: DailyPriceReport): DailyPriceReport {
  return {
    ...report,
    reportDate: new Date(report.reportDate).toISOString(),
    createdAt: new Date(report.createdAt).toISOString(),
    updatedAt: new Date(report.updatedAt).toISOString(),
  };
}

function serializeItem(item: DailyPriceReportItem): DailyPriceReportItem {
  return {
    ...item,
    taxPrice: toNum(item.taxPrice),
    netPrice: toNum(item.netPrice),
    changeAmount: toNum(item.changeAmount),
    isCommon: Boolean(item.isCommon),
    updatedAt: new Date(item.updatedAt).toISOString(),
  };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const report = await getDailyPriceReportBySlug(slug);

  if (!report) {
    return {
      title: "每日价格表不存在",
      robots: { index: false, follow: false },
    };
  }

  const baseUrl = getSiteBaseUrl();
  const canonicalPath = `/price-reports/${report.slug}`;

  return {
    metadataBase: baseUrl,
    title: report.seoTitle || `${report.title}｜钢信通`,
    description:
      report.seoDescription ||
      report.summary ||
      `${formatReportDateCN(report.reportDate)}${report.area}${report.productType}价格表。`,
    keywords: report.seoKeywords || undefined,
    alternates: { canonical: canonicalPath },
    robots: { index: true, follow: true },
    openGraph: {
      type: "article",
      url: new URL(canonicalPath, baseUrl).toString(),
      title: report.seoTitle || report.title,
      description: report.seoDescription || report.summary || undefined,
      siteName: "钢信通",
    },
  };
}

export default async function DailyPriceReportPage({ params }: Props) {
  const { slug } = await params;
  const report = await getDailyPriceReportBySlug(slug);
  if (!report) return notFound();

  const [items, totalItems, history] = await Promise.all([
    listDailyPriceReportItems({ reportId: report.id, limit: 30, offset: 0 }),
    countDailyPriceReportItems(report.id),
    listDailyPriceReportHistory({
      productType: report.productType,
      area: report.area,
      days: 30,
    }),
  ]);

  const baseUrl = getSiteBaseUrl();
  const canonicalUrl = new URL(`/price-reports/${report.slug}`, baseUrl).toString();
  const config = getDailyPriceReportConfig(report.productType);
  const relatedLinks = config?.relatedLinks || [
    { label: "钢材价格查询", href: "/prices" },
    { label: "产品中心", href: "/products" },
  ];

  const faq = [
    {
      question: "每日价格表的数据从哪里来？",
      answer:
        "每日价格表来自钢信通现有价格数据表，页面展示常用规格、含税价、不含税价、厂家/仓库和涨跌信息。",
    },
    {
      question: "为什么默认只显示 30 条规格？",
      answer: "默认只展示常用规格，避免一次加载过大的价格表；需要更多规格时可以点击展开更多。",
    },
    {
      question: "历史价格默认能看多久？",
      answer: "历史入口默认展示最近 30 天，并可切换最近 90 天和 180 天。",
    },
  ];

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "首页", item: baseUrl.toString() },
          {
            "@type": "ListItem",
            position: 2,
            name: "每日价格表",
            item: new URL("/price-reports", baseUrl).toString(),
          },
          { "@type": "ListItem", position: 3, name: report.title, item: canonicalUrl },
        ],
      },
      {
        "@type": "Article",
        headline: report.seoTitle || report.title,
        description: report.seoDescription || report.summary || undefined,
        datePublished: new Date(report.createdAt).toISOString(),
        dateModified: new Date(report.updatedAt).toISOString(),
        mainEntityOfPage: canonicalUrl,
        author: { "@type": "Organization", name: "钢信通" },
        publisher: { "@type": "Organization", name: "钢信通" },
      },
      {
        "@type": "FAQPage",
        mainEntity: faq.map((item) => ({
          "@type": "Question",
          name: item.question,
          acceptedAnswer: { "@type": "Answer", text: item.answer },
        })),
      },
      ...items
        .filter((item) => toNum(item.taxPrice))
        .slice(0, 5)
        .map((item) => ({
          "@type": "Product",
          name: `${item.productName}${item.spec}`,
          category: report.title,
          offers: {
            "@type": "Offer",
            priceCurrency: "CNY",
            price: toNum(item.taxPrice),
            availability: "https://schema.org/InStock",
            url: canonicalUrl,
          },
        })),
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <DailyPriceReportDetailClient
        report={serializeReport(report)}
        initialItems={items.map(serializeItem)}
        totalItems={totalItems}
        initialHistory={history.map(serializeReport)}
        relatedLinks={relatedLinks}
      />
    </>
  );
}
