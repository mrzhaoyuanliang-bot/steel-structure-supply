// src/app/(site)/company-news/page.tsx
import type { Metadata } from "next";
import { formatDateInShanghai } from "@/lib/date";
import Link from "next/link";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
};

export default async function CompanyNewsList() {
  const newsList = await prisma.news.findMany({
    orderBy: { createdAt: "desc" },
  });

  return (
    <main className="max-w-4xl mx-auto py-10 px-4">
      <h1 className="text-3xl font-bold mb-8 text-gray-900">公司新闻中心</h1>

      {newsList.length === 0 ? (
        <p className="text-gray-500 text-center mt-10">暂无公司新闻</p>
      ) : (
        <ul className="space-y-6">
          {newsList.map((n) => (
            <li key={n.id} className="border-b pb-4">
              <Link
                href={`/company-news/${n.id}`}
                className="text-xl font-semibold text-green-700 hover:underline"
              >
                {n.title}
              </Link>
              <p className="text-gray-500 text-sm mt-1">
                {n.category || "未分类"} · {formatDateInShanghai(n.createdAt)}
              </p>
              <p className="text-gray-700 mt-2 line-clamp-2">
                {n.description || "点击查看详情..."}
              </p>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
