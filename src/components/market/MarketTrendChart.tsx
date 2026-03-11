// src/components/market/MarketTrendChart.tsx
"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { MarketCommodityItem, MarketTrendPoint } from "@/lib/market/types";

function formatDelta(delta: number) {
  if (delta > 0) return `+${delta}`;
  return `${delta}`;
}

export default function MarketTrendChart({
  item,
  points,
}: {
  item: MarketCommodityItem;
  points: MarketTrendPoint[];
}) {
  const latest = points[points.length - 1];
  const lineColor =
    item.direction === "up" ? "#dc2626" : item.direction === "down" ? "#15803d" : "#475569";

  return (
    <div className="rounded-3xl border border-gray-200 bg-white p-5 shadow-sm md:p-6">
      <div className="flex flex-col gap-4 border-b border-gray-100 pb-4 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.18em] text-gray-400">
            趋势图
          </div>
          <h3 className="mt-2 text-xl font-bold text-gray-900">{item.name}</h3>
          <p className="mt-1 text-sm text-gray-500">用于观察近阶段价格与指数变动方向。</p>
        </div>

        <div className="flex flex-wrap items-end gap-4">
          <div>
            <div className="text-xs text-gray-500">最新值</div>
            <div className="mt-1 text-3xl font-black leading-none text-gray-900">
              {item.latestValue.toFixed(item.unit === "点" ? 1 : 0)}
            </div>
            <div className="mt-1 text-xs text-gray-500">{item.unit}</div>
          </div>
          <div
            className={`rounded-full border px-3 py-1 text-sm font-bold ${
              item.direction === "up"
                ? "border-rose-200 bg-rose-50 text-rose-700"
                : item.direction === "down"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-gray-200 bg-gray-50 text-gray-600"
            }`}
          >
            较昨日 {formatDelta(item.delta)}
          </div>
        </div>
      </div>

      <div className="mt-5 h-[280px] w-full md:h-[340px]">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={points} margin={{ top: 12, right: 8, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="marketTrendFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={lineColor} stopOpacity={0.18} />
                <stop offset="95%" stopColor={lineColor} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#e5e7eb" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              tick={{ fill: "#6b7280", fontSize: 12 }}
              minTickGap={20}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              tick={{ fill: "#6b7280", fontSize: 12 }}
              width={54}
              domain={["dataMin - 20", "dataMax + 20"]}
            />
            <Tooltip
              cursor={{ stroke: "#d1d5db", strokeDasharray: "4 4" }}
              contentStyle={{
                borderRadius: "16px",
                border: "1px solid #e5e7eb",
                boxShadow: "0 12px 32px rgba(15, 23, 42, 0.08)",
              }}
              formatter={(value: number) => [`${Number(value).toFixed(1)} ${item.unit}`, item.name]}
              labelFormatter={(label) => `时间：${label}`}
            />
            <Area type="monotone" dataKey="value" stroke="none" fill="url(#marketTrendFill)" />
            <Line
              type="monotone"
              dataKey="value"
              stroke={lineColor}
              strokeWidth={3}
              dot={false}
              activeDot={{ r: 4, strokeWidth: 0 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-4 flex items-center justify-between rounded-2xl bg-gray-50 px-4 py-3 text-sm text-gray-500">
        <span>最新更新时间：{item.updatedAt}</span>
        <span>{latest ? `最新观测点：${latest.date}` : "暂无观测点"}</span>
      </div>
    </div>
  );
}
