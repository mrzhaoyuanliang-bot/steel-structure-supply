// src/components/market/MarketOverview.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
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
];

const MOCK_ONLY_KEYS = new Set<MarketCommodityKey>(["steel-billet"]);

const PRODUCT_KEY_MAP: Record<string, MarketCommodityKey> = {
  热轧带钢: "hot-strip",
  镀锌带钢: "galvanized-strip",
  镀锌卷板: "galvanized-coil",
  彩涂卷: "color-coil",
  C型钢: "c-steel",
  Z型钢: "z-steel",
  钢坯价格: "steel-billet",
};

type RightSidebarWarehouse = {
  marketPrice?: number;
  basePrice?: number;
  priceChange?: number;
  trend?: MarketCommodityItem["direction"];
};

type RightSidebarMoveGroup = {
  productName?: string;
  warehouses?: RightSidebarWarehouse[];
};

type RightSidebarIndex = {
  point?: number;
  today?: number;
};

type RightSidebarResponse = {
  ok?: boolean;
  asOf?: string | null;
  moves?: RightSidebarMoveGroup[];
  index?: RightSidebarIndex | null;
};

type MarketSeriesResponse = {
  ok?: boolean;
  points?: Array<{ date?: string; label?: string; value?: number }>;
};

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

function formatTimeCN(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `今天 ${hh}:${mm}`;
}

function safeNum(v: unknown, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function mapRightSidebarOverview(
  fallbackOverview: MarketCommodityItem[],
  data: RightSidebarResponse
): MarketCommodityItem[] {
  const nextByKey = new Map(fallbackOverview.map((item) => [item.key, item]));
  const liveKeys = new Set<MarketCommodityKey>(["sxt-index"]);
  const updatedAt = formatTimeCN(data.asOf);

  for (const group of Array.isArray(data.moves) ? data.moves : []) {
    const name = String(group?.productName || "").trim();
    const key = PRODUCT_KEY_MAP[name];
    const firstWarehouse = Array.isArray(group?.warehouses) ? group.warehouses[0] : null;
    if (!key || !firstWarehouse) continue;

    const latestValue = safeNum(firstWarehouse.marketPrice, 0);
    const delta = safeNum(firstWarehouse.priceChange, 0);
    const fallbackItem = nextByKey.get(key);
    liveKeys.add(key);

    nextByKey.set(key, {
      key,
      name: fallbackItem?.name || name,
      latestValue,
      unit: fallbackItem?.unit || "元/吨",
      delta,
      updatedAt,
      direction:
        firstWarehouse.trend === "up" ||
        firstWarehouse.trend === "down" ||
        firstWarehouse.trend === "flat"
          ? firstWarehouse.trend
          : delta > 0
            ? "up"
            : delta < 0
              ? "down"
              : "flat",
    });
  }

  if (data.index) {
    const fallbackItem = nextByKey.get("sxt-index");
    const delta = safeNum(data.index.today, 0);
    nextByKey.set("sxt-index", {
      key: "sxt-index",
      name: fallbackItem?.name || "钢信通指数",
      latestValue: safeNum(data.index.point, fallbackItem?.latestValue || 0),
      unit: fallbackItem?.unit || "点",
      delta,
      updatedAt,
      direction: delta > 0 ? "up" : delta < 0 ? "down" : "flat",
    });
  }

  return fallbackOverview
    .filter((item) => !MOCK_ONLY_KEYS.has(item.key) || liveKeys.has(item.key))
    .map((item) => nextByKey.get(item.key) || item);
}

export default function MarketOverview({ data }: { data: MarketPageData }) {
  const [overviewItems, setOverviewItems] = useState<MarketCommodityItem[]>(data.overview);
  const [selectedKey, setSelectedKey] = useState<MarketCommodityKey>("sxt-index");
  const [range, setRange] = useState<MarketTimeRange>("30d");
  const [liveChartPoints, setLiveChartPoints] = useState<
    Array<{ date: string; label: string; value: number }> | null
  >(null);

  useEffect(() => {
    setOverviewItems(data.overview);
  }, [data.overview]);

  useEffect(() => {
    let alive = true;

    fetch("/api/market/right-sidebar", { cache: "no-store" })
      .then((res) => res.json())
      .then((resData: RightSidebarResponse) => {
        if (!alive || !resData?.ok) return;
        setOverviewItems(mapRightSidebarOverview(data.overview, resData));
      })
      .catch(() => {
        // 接口异常时保留 mock 数据，避免行情页左侧空白。
      });

    return () => {
      alive = false;
    };
  }, [data.overview]);

  useEffect(() => {
    let alive = true;

    fetch(`/api/market/series?commodityKey=${encodeURIComponent(selectedKey)}&range=${range}`, {
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((resData: MarketSeriesResponse | null) => {
        if (!alive) return;
        const points = Array.isArray(resData?.points) ? resData.points : [];
        if (!resData?.ok || !points.length) {
          setLiveChartPoints(null);
          return;
        }
        setLiveChartPoints(
          points
            .map((point) => ({
              date: String(point.date || ""),
              label: String(point.label || ""),
              value: safeNum(point.value, 0),
            }))
            .filter((point) => point.date && point.label)
        );
      })
      .catch(() => {
        if (!alive) return;
        setLiveChartPoints(null);
      });

    return () => {
      alive = false;
    };
  }, [selectedKey, range]);

  const selectedItem = useMemo(
    () => overviewItems.find((item) => item.key === selectedKey) || overviewItems[0],
    [overviewItems, selectedKey]
  );

  const chartPoints = selectedItem
    ? liveChartPoints && liveChartPoints.length
      ? liveChartPoints
      : data.trends[selectedItem.key]?.[range] || []
    : [];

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
          {overviewItems.map((item) => {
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
              const item = overviewItems.find((entry) => entry.key === key);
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
