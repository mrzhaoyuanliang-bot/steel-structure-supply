// src/app/(site)/company-news/[id]/page.tsx
import { formatDateInShanghai } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";

interface Props {
  params: { id: string };
}

export default async function CompanyNewsDetail({ params }: Props) {
  const id = parseInt(params.id, 10);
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
