// src/app/(site)/news/[id]/page.tsx
import { formatDateInShanghai } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import Link from "next/link";
import { BASE_PRICE_PRODUCTS } from "@/lib/productCatalog";

interface NewsDetailProps {
  params: Promise<{ id: string }>;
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

export default async function NewsDetail({ params }: NewsDetailProps) {
  const resolvedParams = await params;
  const id = parseInt(resolvedParams.id, 10);

  if (isNaN(id)) {
    return notFound();
  }

  const news = await prisma.news.findUnique({ where: { id } });

  if (!news) return notFound();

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
