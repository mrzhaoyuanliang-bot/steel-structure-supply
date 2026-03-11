// src/app/(site)/market/page.tsx
import type { Metadata } from "next";
import MarketOverview from "@/components/market/MarketOverview";
import PolicyImpactPanel from "@/components/market/PolicyImpactPanel";
import AiMarketAdvice from "@/components/market/AiMarketAdvice";
import { getMockMarketPageData } from "@/lib/market/mock";

export const metadata: Metadata = {
  title: "市场行情决策页 | 钢信通",
  description: "查看钢信通指数、重点品种涨跌、政策扰动摘要与 AI 采购建议。",
};

export default function MarketPage() {
  const data = getMockMarketPageData();

  return (
    <main className="min-h-screen bg-gray-50">
      <section className="border-b border-gray-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-5 lg:px-6 lg:py-16">
          <div className="max-w-3xl">
            <div className="text-xs font-semibold uppercase tracking-[0.22em] text-gray-400">
              Market Decision Center
            </div>
            <h1 className="mt-3 text-3xl font-black tracking-tight text-gray-900 md:text-5xl">
              独立行情页
            </h1>
            <p className="mt-4 text-base leading-8 text-gray-600 md:text-lg">
              聚合重点品种涨跌、趋势图、政策扰动和 AI
              市场建议，帮助贸易商、加工企业与工程采购快速形成当天判断。
            </p>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-5 lg:px-6 lg:space-y-10 lg:py-10">
        <MarketOverview data={data} />
        <PolicyImpactPanel summary={data.impacts.summary} items={data.impacts.items} />
        <AiMarketAdvice analysis={data.analysis} />
      </div>
    </main>
  );
}
