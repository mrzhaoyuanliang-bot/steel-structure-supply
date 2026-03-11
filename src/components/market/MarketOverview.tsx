// src/components/market/MarketOverview.tsx
"use client";

import { useMemo, useState } from "react";
import MarketTrendChart from "@/components/market/MarketTrendChart";
import type {
  MarketCommodityItem,
  MarketCommodityKey,
  MarketPageData,
  MarketTimeRange,
} from "@/lib/market/types";

const RANGE_OPTIONS: { key: MarketTimeRange; label: string }[] = [
  { key: "7d", label: "7天" },
  { key: "30d", label: "30天" },
  { key: "90d", label: "90天" },
];

const CHART_OPTIONS: MarketCommodityKey[] = [
  "sxt-index",
  "hot-strip",
  "galvanized-strip",
  "galvanized-coil",
  "steel-billet",
];

function getDeltaClass(direction: MarketCommodityItem["direction"]) {
  if (direction === "up") return "text-rose-600";
  if (direction === "down") return "text-emerald-600";
  return "text-gray-500";
}

function formatValue(item: MarketCommodityItem) {
  const digits = item.unit === "点" ? 1 : 0;
  return `${item.latestValue.toFixed(digits)} ${item.unit}`;
}

function formatDelta(item: MarketCommodityItem) {
  const digits = item.unit === "点" ? 1 : 0;
  if (item.delta > 0) return `+${item.delta.toFixed(digits)}`;
  if (item.delta < 0) return item.delta.toFixed(digits);
  return digits > 0 ? item.delta.toFixed(digits) : "0";
}

export default function MarketOverview({ data }: { data: MarketPageData }) {
  const [selectedKey, setSelectedKey] = useState<MarketCommodityKey>("sxt-index");
  const [range, setRange] = useState<MarketTimeRange>("30d");

  const selectedItem = useMemo(
    () => data.overview.find((item) => item.key === selectedKey) || data.overview[0],
    [data.overview, selectedKey]
  );

  const chartPoints = selectedItem ? data.trends[selectedItem.key]?.[range] || [] : [];

  return (
    <section className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
      <div className="rounded-3xl border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-100 px-5 py-5">
          <div className="text-xs font-semibold uppercase tracking-[0.18em] text-gray-400">
            市场数据总览
          </div>
          <h2 className="mt-2 text-2xl font-bold text-gray-900">价格与指数快照</h2>
          <p className="mt-2 text-sm leading-6 text-gray-500">
            适合快速判断今日主流品种涨跌方向，并切换右侧趋势图观察区间变化。
          </p>
        </div>

        <div className="divide-y divide-gray-100">
          {data.overview.map((item) => {
            const isActive = item.key === selectedItem?.key;
            const isChartSupported = CHART_OPTIONS.includes(item.key);

            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  if (isChartSupported) setSelectedKey(item.key);
                }}
                className={`flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition ${
                  isActive
                    ? "bg-slate-900 text-white"
                    : isChartSupported
                      ? "bg-white hover:bg-gray-50"
                      : "bg-white"
                }`}
              >
                <div className="min-w-0">
                  <div className={`text-sm font-bold ${isActive ? "text-white" : "text-gray-900"}`}>
                    {item.name}
                  </div>
                  <div className={`mt-1 text-xs ${isActive ? "text-slate-300" : "text-gray-500"}`}>
                    更新时间：{item.updatedAt}
                  </div>
                </div>

                <div className="text-right">
                  <div className={`text-sm font-bold ${isActive ? "text-white" : "text-gray-900"}`}>
                    {formatValue(item)}
                  </div>
                  <div
                    className={`mt-1 text-xs font-semibold ${
                      isActive ? "text-white" : getDeltaClass(item.direction)
                    }`}
                  >
                    较昨日 {formatDelta(item)}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {CHART_OPTIONS.map((key) => {
              const item = data.overview.find((entry) => entry.key === key);
              if (!item) return null;

              const isActive = key === selectedItem?.key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedKey(key)}
                  className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${
                    isActive
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-gray-200 bg-white text-gray-700 hover:border-gray-300"
                  }`}
                >
                  {item.name}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            {RANGE_OPTIONS.map((option) => {
              const isActive = option.key === range;
              return (
                <button
                  key={option.key}
                  type="button"
                  onClick={() => setRange(option.key)}
                  className={`rounded-full px-3 py-1.5 text-sm font-semibold transition ${
                    isActive
                      ? "bg-amber-400 text-slate-900"
                      : "bg-white text-gray-500 ring-1 ring-inset ring-gray-200 hover:text-gray-900"
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        {selectedItem ? <MarketTrendChart item={selectedItem} points={chartPoints} /> : null}
      </div>
    </section>
  );
}
