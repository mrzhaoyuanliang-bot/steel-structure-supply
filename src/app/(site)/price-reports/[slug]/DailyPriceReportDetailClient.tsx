"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { DailyPriceReport, DailyPriceReportItem } from "@/lib/daily-price-reports";

type HistoryItem = Pick<DailyPriceReport, "id" | "slug" | "title" | "reportDate" | "summary">;

type Props = {
  report: DailyPriceReport;
  initialItems: DailyPriceReportItem[];
  totalItems: number;
  initialHistory: HistoryItem[];
  relatedLinks: Array<{ label: string; href: string }>;
};

function formatDate(input: Date | string) {
  const d = new Date(input);
  if (!Number.isFinite(d.getTime())) return "";
  return d.toLocaleDateString("zh-CN", { timeZone: "Asia/Shanghai" });
}

function formatPrice(input: unknown) {
  const value = Number(input);
  if (!Number.isFinite(value) || value <= 0) return "—";
  return `${Math.round(value)} 元/吨`;
}

function formatChange(input: unknown) {
  const value = Number(input);
  if (!Number.isFinite(value) || value === 0) return "持平";
  return value > 0 ? `上涨 ${Math.abs(Math.round(value))}` : `下跌 ${Math.abs(Math.round(value))}`;
}

export default function DailyPriceReportDetailClient({
  report,
  initialItems,
  totalItems,
  initialHistory,
  relatedLinks,
}: Props) {
  const [items, setItems] = useState(initialItems);
  const [history, setHistory] = useState(initialHistory);
  const [historyDays, setHistoryDays] = useState(30);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const canLoadMore = items.length < totalItems;
  const updatedText = useMemo(() => formatDate(report.updatedAt), [report.updatedAt]);

  async function loadMore() {
    if (loadingMore || !canLoadMore) return;
    setLoadingMore(true);
    try {
      const res = await fetch(
        `/api/public/daily-price-reports/${report.id}/items?limit=30&offset=${items.length}`
      );
      const data = await res.json();
      if (data?.ok && Array.isArray(data?.data?.items)) {
        setItems((prev) => [...prev, ...data.data.items]);
      }
    } finally {
      setLoadingMore(false);
    }
  }

  async function switchHistory(days: number) {
    if (loadingHistory || days === historyDays) return;
    setLoadingHistory(true);
    setHistoryDays(days);
    try {
      const params = new URLSearchParams({
        productType: report.productType,
        area: report.area,
        days: String(days),
      });
      const res = await fetch(`/api/public/daily-price-reports/history?${params.toString()}`);
      const data = await res.json();
      if (data?.ok && Array.isArray(data?.data?.reports)) {
        setHistory(data.data.reports);
      }
    } finally {
      setLoadingHistory(false);
    }
  }

  return (
    <main className="min-h-screen bg-gray-50">
      <article className="mx-auto max-w-6xl px-4 py-10">
        <div className="mb-6 text-sm text-gray-500">
          <Link href="/" className="hover:text-blue-700">
            首页
          </Link>
          <span className="mx-2">/</span>
          <Link href="/price-reports" className="hover:text-blue-700">
            每日价格表
          </Link>
        </div>

        <header className="border-b border-gray-200 pb-8">
          <div className="text-sm font-semibold text-blue-700">每日价格表</div>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-gray-950 md:text-4xl">
            {report.title}
          </h1>
          <div className="mt-4 text-sm text-gray-500">更新时间：{updatedText || "—"}</div>
          {report.summary ? (
            <p className="mt-5 max-w-3xl text-base leading-8 text-gray-700">{report.summary}</p>
          ) : null}
        </header>

        <section className="py-8">
          <h2 className="text-2xl font-bold text-gray-950">行情摘要</h2>
          <p className="mt-4 max-w-4xl whitespace-pre-line text-base leading-8 text-gray-700">
            {report.analysis || report.summary || "暂无行情摘要。"}
          </p>
        </section>

        <section className="py-8">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-2xl font-bold text-gray-950">今日价格表</h2>
              <p className="mt-2 text-sm text-gray-500">
                默认展示前 30 条常用规格，更多规格可按需展开。
              </p>
            </div>
            <div className="text-sm text-gray-500">
              已显示 {items.length} / {totalItems} 条
            </div>
          </div>

          <div className="mt-5 overflow-hidden rounded-lg border border-gray-200 bg-white">
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-gray-100 text-gray-600">
                  <tr>
                    <th className="whitespace-nowrap px-4 py-3 font-semibold">品名</th>
                    <th className="whitespace-nowrap px-4 py-3 font-semibold">规格</th>
                    <th className="whitespace-nowrap px-4 py-3 font-semibold">材质</th>
                    <th className="whitespace-nowrap px-4 py-3 font-semibold">含税价</th>
                    <th className="whitespace-nowrap px-4 py-3 font-semibold">不含税价</th>
                    <th className="whitespace-nowrap px-4 py-3 font-semibold">厂家/仓库</th>
                    <th className="whitespace-nowrap px-4 py-3 font-semibold">涨跌</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {items.map((item) => (
                    <tr key={item.id} className="hover:bg-gray-50">
                      <td className="whitespace-nowrap px-4 py-3 font-semibold text-gray-900">
                        {item.productName}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-gray-700">{item.spec}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-gray-700">
                        {item.material || "—"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-gray-900">
                        {formatPrice(item.taxPrice)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-gray-700">
                        {formatPrice(item.netPrice)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-gray-700">
                        {item.warehouseName || "—"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-gray-700">
                        {formatChange(item.changeAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {canLoadMore ? (
            <div className="mt-5 flex justify-center">
              <button
                type="button"
                onClick={loadMore}
                disabled={loadingMore}
                className="rounded-md bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loadingMore ? "加载中..." : "展开更多"}
              </button>
            </div>
          ) : null}
        </section>

        <section className="grid gap-8 py-8 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <h2 className="text-2xl font-bold text-gray-950">采购提示</h2>
            <p className="mt-4 whitespace-pre-line text-base leading-8 text-gray-700">
              {report.purchaseAdvice || "采购前建议确认库存、交期、结算方式和装车安排。"}
            </p>
          </div>

          <div>
            <h2 className="text-2xl font-bold text-gray-950">相关价格链接</h2>
            <div className="mt-4 flex flex-wrap gap-3">
              {relatedLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="rounded-md border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 transition hover:border-blue-200 hover:text-blue-700"
                >
                  {link.label}
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section className="py-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-2xl font-bold text-gray-950">历史价格入口</h2>
              <p className="mt-2 text-sm text-gray-500">
                默认最近 30 天，可切换 90 天或 180 天，不默认加载全部历史数据。
              </p>
            </div>
            <div className="flex rounded-md border border-gray-200 bg-white p-1">
              {[30, 90, 180].map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => switchHistory(days)}
                  className={`rounded px-3 py-1.5 text-sm font-semibold ${
                    historyDays === days ? "bg-blue-600 text-white" : "text-gray-600"
                  }`}
                >
                  {days} 天
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 grid gap-3 md:grid-cols-2">
            {history.map((item) => (
              <Link
                key={item.id}
                href={`/price-reports/${item.slug}`}
                className="rounded-lg border border-gray-200 bg-white p-4 transition hover:border-blue-200 hover:shadow-sm"
              >
                <div className="text-sm text-gray-500">{formatDate(item.reportDate)}</div>
                <div className="mt-1 font-semibold text-gray-900">{item.title}</div>
                {item.summary ? (
                  <p className="mt-2 line-clamp-2 text-sm leading-6 text-gray-600">
                    {item.summary}
                  </p>
                ) : null}
              </Link>
            ))}
          </div>
          {loadingHistory ? (
            <div className="mt-3 text-sm text-gray-500">历史数据加载中...</div>
          ) : null}
        </section>

        <section className="py-8">
          <h2 className="text-2xl font-bold text-gray-950">FAQ</h2>
          <div className="mt-5 divide-y divide-gray-200 rounded-lg border border-gray-200 bg-white">
            {[
              {
                q: "每日价格表的数据从哪里来？",
                a: "每日价格表来自钢信通现有价格数据表，页面展示常用规格、含税价、不含税价、厂家/仓库和涨跌信息。",
              },
              {
                q: "为什么默认只显示 30 条规格？",
                a: "默认只展示常用规格，避免一次加载过大的价格表；需要更多规格时可以点击展开更多。",
              },
              {
                q: "历史价格默认能看多久？",
                a: "历史入口默认展示最近 30 天，并可切换最近 90 天和 180 天，不会默认加载全部历史数据。",
              },
            ].map((item) => (
              <details key={item.q} className="group p-5">
                <summary className="cursor-pointer text-base font-semibold text-gray-900">
                  {item.q}
                </summary>
                <p className="mt-3 text-sm leading-7 text-gray-600">{item.a}</p>
              </details>
            ))}
          </div>
        </section>
      </article>
    </main>
  );
}
