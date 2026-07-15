// src/app/(site)/news/page.tsx
import type { Metadata } from "next";
import { formatDateInShanghai } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import Link from "next/link";

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
};

// 这是一个服务端组件（去掉了 "use client"）
export default async function NewsPage() {
  // 1. 直接在服务端调用数据库，不走网络请求 API，速度最快
  // 同时做了过滤：只显示有标题的新闻，并按创建时间倒序排列
  const news = await prisma.news.findMany({
    where: {
      NOT: [{ title: "" }, { title: "未命名新闻" }],
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  return (
    <main className="max-w-5xl mx-auto px-4 py-12">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-center text-3xl font-bold text-gray-900 sm:text-left">行业新闻</h1>
          <p className="mt-2 text-center text-sm text-gray-500 sm:text-left">
            行业动态、每日价格表与钢材市场信息。
          </p>
        </div>
        <Link
          href="/price-reports"
          className="inline-flex items-center justify-center rounded-md border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-700 transition hover:border-blue-300 hover:bg-blue-100"
        >
          每日价格表
        </Link>
      </div>

      {/* 2. 无新闻时的处理 */}
      {news.length === 0 ? (
        <div className="py-20 text-center">
          <p className="text-gray-500">暂无新闻数据，请稍后再试。</p>
        </div>
      ) : (
        /* 3. 新闻列表 - 此时数据已随 HTML 一起到达，无需等待加载状态 */
        <div className="grid gap-6 md:grid-cols-2">
          {news.map((item) => (
            <Link key={item.id} href={`/news/${item.id}`}>
              <article className="group h-full bg-white border border-gray-200 rounded-2xl shadow-sm hover:shadow-md hover:border-yellow-400 transition-all duration-300 p-6 cursor-pointer flex flex-col">
                <h2 className="text-xl font-semibold text-gray-800 group-hover:text-yellow-600 mb-2 line-clamp-2">
                  {item.title}
                </h2>

                <p className="text-sm text-gray-400 mb-3 flex items-center">
                  <span className="mr-2">📅</span>
                  {formatDateInShanghai(item.createdAt)}
                  {item.category && (
                    <span className="ml-3 px-2 py-0.5 bg-gray-100 text-gray-500 rounded text-xs">
                      {item.category}
                    </span>
                  )}
                </p>

                <p className="text-gray-600 text-sm leading-relaxed line-clamp-3 mb-4">
                  {item.description || "暂无摘要内容..."}
                </p>

                <div className="mt-auto pt-2 text-yellow-600 text-sm font-medium flex items-center opacity-0 group-hover:opacity-100 transition-opacity">
                  查看详情 <span className="ml-1">→</span>
                </div>
              </article>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
