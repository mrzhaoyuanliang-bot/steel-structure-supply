// src/components/market/RightSidebarMarketPanel.tsx
"use client";

import PriceDeltaPanel, { PriceDeltaGroup } from "@/components/market/PriceDeltaPanel";

export default function RightSidebarMarketPanel({
  className = "",
  heightClassName = "",
  priceUpdatedAt,
  priceGroups,
  emptyTitle = "今天暂无新的仓库报价更新",
  emptyDescription = "当前主报价表仍可正常参考，如有仓库价格调整，这里会优先展示异动品种和仓库。",
  emptyAdvice = "建议结合下方市场看法和指数走势，判断今天是无更新，还是市场整体偏稳。",
  emptyBadge = "今日暂无异动",
}: {
  className?: string;
  heightClassName?: string;
  priceUpdatedAt?: string;
  priceGroups?: PriceDeltaGroup[];
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAdvice?: string;
  emptyBadge?: string;
}) {
  const enableDemo = false;

  const demoGroups: PriceDeltaGroup[] = [
    { productName: "热轧带钢", items: [{ warehouse: "大邱庄仓", delta: 20 }] },
    { productName: "镀锌带钢", items: [{ warehouse: "胜芳仓", delta: 0 }] },
    { productName: "镀锌卷板", items: [{ warehouse: "邯郸仓", delta: 20 }] },
    { productName: "彩涂卷", items: [{ warehouse: "天津仓", delta: -10 }] },
  ];

  const groups: PriceDeltaGroup[] = priceGroups?.length
    ? priceGroups
    : enableDemo
      ? demoGroups
      : [];
  const activeGroups = groups
    .map((group) => ({
      ...group,
      items: (group.items || []).filter((item) => Number(item.delta) !== 0),
    }))
    .filter((group) => group.items.length > 0);

  return (
    <div className={`flex flex-col h-full min-h-0 ${heightClassName} ${className}`}>
      <div className="shrink-0 min-h-0">
        <div className="flex items-center justify-between">
          <div className="text-sm font-extrabold text-gray-900">今日价格更新</div>
          <div className="text-xs text-gray-400 whitespace-nowrap">{priceUpdatedAt || "—"}</div>
        </div>

        <div className="mt-3">
          {activeGroups.length ? (
            <PriceDeltaPanel groups={activeGroups} maxPerProduct={3} />
          ) : (
            <div className="rounded-2xl border border-dashed border-gray-200 bg-gradient-to-b from-gray-50 to-white px-4 py-5">
              <div className="inline-flex items-center rounded-full bg-white px-3 py-1 text-xs font-bold text-gray-500 shadow-sm ring-1 ring-gray-100">
                {emptyBadge}
              </div>
              <div className="mt-4 text-base font-extrabold text-gray-900">{emptyTitle}</div>
              <div className="mt-2 text-sm leading-6 text-gray-500">
                {emptyDescription}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-gray-100 bg-white px-4 py-3">
                  <div className="text-[11px] font-semibold text-gray-400">监控品种</div>
                  <div className="mt-1 text-lg font-extrabold text-gray-900">{groups.length}</div>
                </div>
                <div className="rounded-2xl border border-gray-100 bg-white px-4 py-3">
                  <div className="text-[11px] font-semibold text-gray-400">最近更新时间</div>
                  <div className="mt-1 text-sm font-extrabold text-gray-900">
                    {priceUpdatedAt || "—"}
                  </div>
                </div>
              </div>

              <div className="mt-4 rounded-2xl bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-700">
                {emptyAdvice}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
