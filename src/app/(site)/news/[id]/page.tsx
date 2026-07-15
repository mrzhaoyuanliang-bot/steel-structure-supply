// src/app/(site)/news/[id]/page.tsx
import type { Metadata } from "next";
import { formatDateInShanghai } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import Link from "next/link";
import { BASE_PRICE_PRODUCTS } from "@/lib/productCatalog";
import { getDailyPriceReportByNewsId } from "@/lib/daily-price-reports";

interface NewsDetailProps {
  params: Promise<{ id: string }>;
}

function getSiteBaseUrl() {
  const raw = process.env.NEXT_PUBLIC_BASE_URL || "https://gangxintong.com";
  try {
    return new URL(raw.replace(/\/+$/, ""));
  } catch {
    return new URL("https://gangxintong.com");
  }
}

function toPlainText(input?: string | null) {
  return String(input || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function truncateText(input: string, maxLength: number) {
  if (input.length <= maxLength) return input;
  return `${input.slice(0, maxLength - 1)}…`;
}

function detectProductTypeFromNews(input: {
  title?: string | null;
  keywords?: string | null;
  content?: string | null;
}) {
  const haystack = `${String(input.title || "")} ${String(input.keywords || "")} ${String(input.content || "")}`;
  const hit = (BASE_PRICE_PRODUCTS || []).find((p) => {
    const code = String(p.code || "").trim();
    const label = String(p.label || "").trim();
    if (code && haystack.includes(code)) return true;
    if (label && haystack.includes(label)) return true;
    return false;
  });
  return hit
    ? { code: String(hit.code || ""), label: String(hit.label || hit.code || "相关产品") }
    : null;
}

export async function generateMetadata({ params }: NewsDetailProps): Promise<Metadata> {
  const resolvedParams = await params;
  const id = parseInt(resolvedParams.id, 10);

  if (isNaN(id)) {
    return {
      title: "新闻不存在",
      robots: { index: false, follow: false },
    };
  }

  const news = await prisma.news.findUnique({
    where: { id },
    select: {
      id: true,
      title: true,
      description: true,
      keywords: true,
      content: true,
      category: true,
      updatedAt: true,
    },
  });

  if (!news) {
    return {
      title: "新闻不存在",
      robots: { index: false, follow: false },
    };
  }

  const titleText = String(news.title || "钢材行情资讯").trim();
  const description =
    toPlainText(news.description) ||
    truncateText(toPlainText(news.content), 150) ||
    "钢信通钢材行情资讯，覆盖带钢、管材、型钢、镀锌材料等价格与采购参考。";
  const keywordText =
    String(news.keywords || "").trim() ||
    [news.category, "钢材行情", "钢材价格", "钢信通"].filter(Boolean).join("，");
  const baseUrl = getSiteBaseUrl();
  const linkedReport = await getDailyPriceReportByNewsId(news.id);
  const canonicalPath = linkedReport ? `/price-reports/${linkedReport.slug}` : `/news/${news.id}`;

  return {
    metadataBase: baseUrl,
    title: `${titleText} - 钢信通行情资讯`,
    description: truncateText(description, 160),
    keywords: keywordText,
    alternates: { canonical: canonicalPath },
    robots: { index: false, follow: false },
    openGraph: {
      type: "article",
      url: new URL(canonicalPath, baseUrl).toString(),
      title: titleText,
      description: truncateText(description, 160),
      siteName: "钢信通",
    },
  };
}

export default async function NewsDetail({ params }: NewsDetailProps) {
  const resolvedParams = await params;
  const id = parseInt(resolvedParams.id, 10);

  if (isNaN(id)) {
    return notFound();
  }

  const news = await prisma.news.findUnique({ where: { id } });

  if (!news) return notFound();

  const linkedReport = await getDailyPriceReportByNewsId(news.id);

  const rawContent = String(news.content || "(暂无正文)");
  const displayContent = rawContent
    .replace(/数据来源：钢信通价格监测系统（自动生成，仅供参考）。?/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  const matchedProductType = detectProductTypeFromNews({
    title: news.title,
    keywords: news.keywords,
    content: news.content,
  });

  let relatedHref = "/products";
  let relatedLabel = "产品报价";
  if (matchedProductType?.code) {
    const product = await prisma.product.findFirst({
      where: { productType: matchedProductType.code },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      select: { id: true, slug: true },
    });
    relatedHref = product
      ? product.slug
        ? `/products/${product.slug}`
        : `/products/p-${product.id}`
      : "/products";
    relatedLabel = matchedProductType.label;
  }

  return (
    <main className="max-w-3xl mx-auto py-10 px-4 text-gray-800">
      <h1 className="text-3xl font-bold mb-4">{news.title}</h1>
      <p className="text-sm text-gray-500 mb-8">
        分类：{news.category || "未分类"}　发布日期：
        {formatDateInShanghai(news.createdAt)}
      </p>

      <article className="prose prose-gray max-w-none whitespace-pre-line">
        {displayContent}
      </article>

      {linkedReport ? (
        <div className="mt-8 rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-gray-700">
          完整价格表：
          <Link
            href={`/price-reports/${linkedReport.slug}`}
            className="ml-2 font-semibold text-blue-700 underline hover:text-blue-800"
          >
            查看{linkedReport.title}
          </Link>
        </div>
      ) : null}

      <div className="mt-8 rounded-lg border border-yellow-200 bg-yellow-50 p-4 text-sm text-gray-700">
        相关产品：
        <Link
          href={relatedHref}
          className="ml-2 font-semibold text-yellow-700 underline hover:text-yellow-800"
        >
          {relatedLabel}（查看规格与报价）
        </Link>
      </div>

      <div className="mt-10 border-t pt-4 text-gray-600 text-sm">
        <p>关键词：{news.keywords || "—"}</p>
        <p>描述：{news.description || "—"}</p>
      </div>

      <details className="mt-6 rounded-lg border border-gray-200 bg-white">
        <summary className="cursor-pointer select-none px-4 py-3 text-sm font-semibold text-gray-700">
          数据说明
        </summary>
        <div className="border-t px-4 py-3 text-sm text-gray-600">
          本条内容由钢信通价格监测系统自动生成，基于当日最新报价与前一交易日对比计算。
        </div>
      </details>
    </main>
  );
}
