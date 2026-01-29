// src/components/market/RightSidebarMarketPanel.tsx
"use client";

import PriceDeltaPanel, { PriceDeltaGroup } from "@/components/market/PriceDeltaPanel";
import SxtIndexPanel, { SxtIndexData } from "@/components/market/SxtIndexPanel";

export default function RightSidebarMarketPanel({
  className = "",
  heightClassName = "",
  priceUpdatedAt,
  priceGroups,
  indexData,
}: {
  className?: string;
  heightClassName?: string;
  priceUpdatedAt?: string;
  priceGroups?: PriceDeltaGroup[];
  indexData?: SxtIndexData;
}) {
  const enableDemo = false;

  const demoGroups: PriceDeltaGroup[] = [
    { productName: "热轧带钢", items: [{ warehouse: "大邱庄仓", delta: 20 }] },
    { productName: "镀锌带钢", items: [{ warehouse: "胜芳仓", delta: 0 }] },
    { productName: "镀锌卷板", items: [{ warehouse: "邯郸仓", delta: 20 }] },
    { productName: "彩涂卷", items: [{ warehouse: "天津仓", delta: -10 }] },
  ];

  const demoIndex: SxtIndexData = {
    title: "钢信通指数（基准=1000）",
    startDate: "2025-12-24",
    value: 1000.0,
    changePct: 0.0,
    series7d: [
      { label: "12-18", value: 999.2 },
      { label: "", value: 999.6 },
      { label: "", value: 999.3 },
      { label: "", value: 1000.2 },
      { label: "", value: 1000.0 },
      { label: "", value: 1000.0 },
      { label: "12-24", value: 1000.0 },
    ],
    subIndexes: [
      { name: "热轧带钢", pct: 0.0 },
      { name: "镀锌带钢", pct: 0.0 },
      { name: "镀锌卷板", pct: 0.0 },
      { name: "彩涂卷", pct: 0.0 },
    ],
    sourceText: "数据来源：钢信通自有报价（含税） · 指数篮子等权",
  };

  const groups: PriceDeltaGroup[] = priceGroups?.length
    ? priceGroups
    : enableDemo
      ? demoGroups
      : [];
  const idx: SxtIndexData | undefined = indexData ? indexData : enableDemo ? demoIndex : undefined;

  return (
    <div className={`flex flex-col h-full min-h-0 ${heightClassName} ${className}`}>
      {/* 1) 价格涨跌（高度自适应） */}
      <div className="shrink-0 min-h-0">
        <div className="flex items-center justify-between">
          <div className="text-sm font-extrabold text-gray-900">价格更新 · 仓库涨跌</div>
          <div className="text-xs text-gray-400 whitespace-nowrap">{priceUpdatedAt || "—"}</div>
        </div>

        <div className="mt-3">
          <PriceDeltaPanel groups={groups} maxPerProduct={3} />
        </div>
      </div>

      <div className="my-4 h-px bg-gray-100 shrink-0" />

      {/* ✅ 2) 指数：允许内部滚动，避免被底部卡住 */}
      <div className="flex-1 min-h-0 overflow-y-auto pr-1">
        {idx ? (
          <SxtIndexPanel data={idx} />
        ) : (
          <div className="text-sm text-gray-400">暂无指数数据</div>
        )}
      </div>
    </div>
  );
}
