// src/components/market/AiMarketAdvice.tsx
import type { AiMarketAnalysis } from "@/lib/market/types";

export default function AiMarketAdvice({ analysis }: { analysis: AiMarketAnalysis }) {
  return (
    <section className="rounded-3xl border border-slate-900 bg-slate-900 p-5 text-white shadow-sm md:p-6">
      <div className="flex flex-col gap-3 border-b border-slate-700 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
            AI 市场分析与采购建议
          </div>
          <h2 className="mt-2 text-2xl font-bold">采购与交易决策参考</h2>
        </div>
        <div className="text-sm text-slate-300">更新于 {analysis.updatedAt}</div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[1.05fr_0.95fr]">
        <div className="rounded-3xl border border-slate-700 bg-slate-800/70 p-5">
          <div className="text-sm font-semibold text-slate-300">AI市场结论</div>
          <div className="mt-3 text-2xl font-black leading-9 text-white">{analysis.conclusion}</div>

          <div className="mt-6 text-sm font-semibold text-slate-300">分析逻辑</div>
          <div className="mt-3 space-y-3">
            {analysis.logicPoints.map((point) => (
              <div
                key={point}
                className="rounded-2xl border border-slate-700 bg-slate-900/70 px-4 py-3 text-sm leading-7 text-slate-100"
              >
                {point}
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          {analysis.roleAdvice.map((item) => (
            <div
              key={item.role}
              className="rounded-3xl border border-slate-700 bg-slate-800/60 p-5"
            >
              <div className="text-sm font-semibold text-slate-300">{item.title}</div>
              <div className="mt-3 text-base leading-7 text-white">{item.recommendation}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
