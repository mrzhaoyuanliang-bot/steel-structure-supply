// src/app/(site)/market/page.tsx
import type { Metadata } from "next";
import { MousePointer2 } from "lucide-react";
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
        <div className="container mx-auto px-4 py-8 md:py-10">
          <div className="mb-2 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="text-center sm:text-left">
              <h1 className="text-2xl font-black tracking-tight text-gray-900 md:text-3xl">
                市场行情
              </h1>
              <p className="mt-1.5 flex items-center justify-center gap-1.5 text-sm text-gray-500 sm:justify-start">
                <MousePointer2 size={13} className="text-gray-400" />
                实时市场快照 · 涨跌趋势联动查看 · 首页同源数据
              </p>
            </div>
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
