// src/app/(site)/company-news/[id]/page.tsx
import type { Metadata } from "next";
import { formatDateInShanghai } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";

interface Props {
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

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id: idText } = await params;
  const id = parseInt(idText, 10);

  if (isNaN(id)) {
    return {
      title: "新闻不存在",
      robots: { index: false, follow: false },
    };
  }

  const news = await prisma.news.findUnique({
    where: { id },
    select: { id: true, title: true, description: true, content: true, keywords: true },
  });

  if (!news) {
    return {
      title: "新闻不存在",
      robots: { index: false, follow: false },
    };
  }

  const baseUrl = getSiteBaseUrl();
  const canonicalPath = `/news/${news.id}`;
  const titleText = String(news.title || "钢信通公司新闻").trim();
  const description =
    toPlainText(news.description) ||
    truncateText(toPlainText(news.content), 150) ||
    "钢信通公司新闻与钢材行情资讯。";

  return {
    metadataBase: baseUrl,
    title: `${titleText} - 钢信通公司新闻`,
    description: truncateText(description, 160),
    keywords: String(news.keywords || "钢信通，公司新闻，钢材行情").trim(),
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

export default async function CompanyNewsDetail({ params }: Props) {
  const { id: idText } = await params;
  const id = parseInt(idText, 10);
  const news = await prisma.news.findUnique({ where: { id } });

  if (!news) return notFound();

  return (
    <main className="max-w-3xl mx-auto py-10 px-4 text-gray-800">
      <h1 className="text-3xl font-bold mb-4">{news.title}</h1>
      <p className="text-sm text-gray-500 mb-8">
        分类：{news.category || "未分类"}　发布日期：
        {formatDateInShanghai(news.createdAt)}
      </p>

      <article
        className="prose prose-gray max-w-none"
        dangerouslySetInnerHTML={{ __html: news.content || "暂无正文内容。" }}
      />

      <div className="mt-10 border-t pt-4 text-gray-600 text-sm">
        <p>关键词：{news.keywords || "—"}</p>
        <p>描述：{news.description || "—"}</p>
      </div>
    </main>
  );
}
