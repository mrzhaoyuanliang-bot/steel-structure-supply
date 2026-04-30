import type { Metadata } from "next";
import Link from "next/link";
import {
  DAILY_PRICE_REPORT_CONFIGS,
  formatReportDateCN,
  listDailyPriceReports,
} from "@/lib/daily-price-reports";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "每日钢材价格表｜天津带钢/方管/镀锌管/型钢报价｜钢信通",
  description:
    "钢信通每日钢材价格表，提供天津带钢、大邱庄方管、天津镀锌管、天津型钢等历史价格表与今日报价。",
  alternates: { canonical: "/price-reports" },
  robots: { index: true, follow: true },
};

export default async function DailyPriceReportsIndexPage() {
  const reports = await listDailyPriceReports(80);
  const latestByType = new Map<string, (typeof reports)[number]>();

  for (const report of reports) {
    if (!latestByType.has(report.productType)) {
      latestByType.set(report.productType, report);
    }
  }

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="mx-auto max-w-6xl px-4 py-10">
        <header className="border-b border-gray-200 pb-8">
          <div className="text-sm font-semibold text-blue-700">每日价格表</div>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-gray-950 md:text-4xl">
            每日钢材价格表
          </h1>
          <p className="mt-4 max-w-3xl text-base leading-8 text-gray-700">
            汇总天津带钢、大邱庄方管、天津镀锌管、天津型钢等每日价格表，支持客户查看今日报价与历史价格入口。
          </p>
        </header>

        <section className="py-8">
          <h2 className="text-2xl font-bold text-gray-950">分类入口</h2>
          <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {DAILY_PRICE_REPORT_CONFIGS.map((config) => {
              const latest = latestByType.get(config.productType);
              return (
                <Link
                  key={config.productType}
                  href={latest ? `/price-reports/${latest.slug}` : "/price-reports"}
                  className="rounded-lg border border-gray-200 bg-white p-5 transition hover:border-blue-200 hover:shadow-sm"
                >
                  <div className="text-sm text-gray-500">{config.area}</div>
                  <div className="mt-2 text-lg font-extrabold text-gray-950">
                    每日{config.titleProductName}价格表
                  </div>
                  <p className="mt-3 text-sm leading-6 text-gray-600">
                    {latest
                      ? `最新：${formatReportDateCN(latest.reportDate)}`
                      : "暂无日报数据，生成后自动展示。"}
                  </p>
                </Link>
              );
            })}
          </div>
        </section>

        <section className="py-8">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h2 className="text-2xl font-bold text-gray-950">最近价格表</h2>
              <p className="mt-2 text-sm text-gray-500">列表页只读取日报摘要，不查询价格明细。</p>
            </div>
            <Link href="/news" className="text-sm font-semibold text-blue-700 hover:text-blue-800">
              查看行业新闻
            </Link>
          </div>

          {reports.length ? (
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              {reports.map((report) => (
                <Link
                  key={report.id}
                  href={`/price-reports/${report.slug}`}
                  className="rounded-lg border border-gray-200 bg-white p-5 transition hover:border-blue-200 hover:shadow-sm"
                >
                  <div className="flex flex-wrap items-center gap-2 text-sm text-gray-500">
                    <span>{formatReportDateCN(report.reportDate)}</span>
                    <span>·</span>
                    <span>{report.area}</span>
                  </div>
                  <h3 className="mt-2 text-lg font-bold text-gray-950">{report.title}</h3>
                  {report.summary ? (
                    <p className="mt-3 line-clamp-2 text-sm leading-6 text-gray-600">
                      {report.summary}
                    </p>
                  ) : null}
                </Link>
              ))}
            </div>
          ) : (
            <div className="mt-5 rounded-lg border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-500">
              暂无每日价格表数据。执行 SQL 建表并运行生成脚本后，这里会自动展示。
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
