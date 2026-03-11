// src/components/market/PolicyImpactPanel.tsx
import type { PolicyImpactItem, PolicyImpactSummary } from "@/lib/market/types";

function levelLabel(level: PolicyImpactSummary["level"]) {
  if (level === "high") return "高";
  if (level === "medium") return "中";
  return "低";
}

function levelClass(level: PolicyImpactSummary["level"]) {
  if (level === "high") return "border-rose-200 bg-rose-50 text-rose-700";
  if (level === "medium") return "border-amber-200 bg-amber-50 text-amber-700";
  return "border-emerald-200 bg-emerald-50 text-emerald-700";
}

function biasLabel(bias: PolicyImpactSummary["bias"] | PolicyImpactItem["bias"]) {
  if (bias === "bullish") return "偏多";
  if (bias === "bearish") return "偏空";
  return "中性";
}

function biasClass(bias: PolicyImpactSummary["bias"] | PolicyImpactItem["bias"]) {
  if (bias === "bullish") return "border-rose-200 bg-rose-50 text-rose-700";
  if (bias === "bearish") return "border-emerald-200 bg-emerald-50 text-emerald-700";
  return "border-gray-200 bg-gray-50 text-gray-600";
}

export default function PolicyImpactPanel({
  summary,
  items,
}: {
  summary: PolicyImpactSummary;
  items: PolicyImpactItem[];
}) {
  return (
    <section className="rounded-3xl border border-gray-200 bg-white p-5 shadow-sm md:p-6">
      <div className="flex flex-col gap-4 border-b border-gray-100 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.18em] text-gray-400">
            政策与供应扰动
          </div>
          <h2 className="mt-2 text-2xl font-bold text-gray-900">影响行情的关键扰动</h2>
          <p className="mt-2 text-sm leading-6 text-gray-500">
            聚焦政策、环保、检修与供应端变化，方便采购与贸易角色快速判断影响方向。
          </p>
        </div>

        <div className="text-sm text-gray-500">更新于 {summary.updatedAt}</div>
      </div>

      <div className="mt-5 flex flex-wrap gap-3">
        <div
          className={`rounded-full border px-4 py-2 text-sm font-bold ${levelClass(summary.level)}`}
        >
          今日扰动等级：{levelLabel(summary.level)}
        </div>
        <div className="rounded-full border border-gray-200 bg-gray-50 px-4 py-2 text-sm font-semibold text-gray-700">
          主要影响区域：{summary.mainRegions.join("、")}
        </div>
        <div
          className={`rounded-full border px-4 py-2 text-sm font-bold ${biasClass(summary.bias)}`}
        >
          市场倾向：{biasLabel(summary.bias)}
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 xl:grid-cols-3">
        {items.map((item) => (
          <article
            key={item.id}
            className="rounded-2xl border border-gray-200 bg-gray-50 p-5 transition hover:border-gray-300"
          >
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-base font-bold leading-7 text-gray-900">{item.title}</h3>
              <span
                className={`rounded-full border px-3 py-1 text-xs font-bold ${biasClass(item.bias)}`}
              >
                {biasLabel(item.bias)}
              </span>
            </div>

            <div className="mt-3 space-y-2 text-sm text-gray-500">
              <div>来源：{item.source}</div>
              <div>发布时间：{item.publishedAt}</div>
              <div>影响区域：{item.region}</div>
              <div>影响品种：{item.products.join("、")}</div>
            </div>

            <div className="mt-4 rounded-2xl border border-white bg-white px-4 py-3 text-sm leading-6 text-gray-700">
              AI摘要：{item.summary}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
