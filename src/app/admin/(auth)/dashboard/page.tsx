// src/app/admin/(auth)/dashboard/page.tsx
"use client";
import React, { useEffect, useState } from "react";
import KPICard from "@/components/dashboard/KPICard";
import TrendChart from "@/components/dashboard/TrendChart";
import FunnelPanel from "@/components/dashboard/FunnelPanel";

type TrendPoint = { date: string; pv?: number; favorites?: number; consults?: number };

type ConversionAnalysis = {
  total: number;
  conversionRate: number;
  trend: string;
};

type EngagementMetrics = {
  avgSessionDuration?: number;
  avgSessionTime?: number;
  bounceRate?: number;
  pageViews?: number;
  uniqueVisitors?: number;
  returningUserRate?: number;
  returninUserRate?: number;
};

type OverviewData = {
  conversionAnalysis?: ConversionAnalysis;
  engagementMetrics?: EngagementMetrics;
  devices?: Array<{ name: string; count: number }>;
  browsers?: Array<{ name: string; count: number }>;
  funnel?: {
    views: number;
    favorites: number;
    consults: number;
    favRate?: number;
    consultRate?: number;
    favToConsultRate?: number;
  };
};

export default function DashboardPage() {
  const [kpis, setKpis] = useState<{
    pvToday: number;
    uvToday: number;
    favoritesToday: number;
    inquiriesToday: number;
    conversionRate: string;
    totalProducts: number;
    totalFavorites: number;
    todayQuotes: number;
    activeSuppliers: number;
    systemStatus: string;
    lowStockProducts: number;
  } | null>(null);
  const [trend, setTrend] = useState<TrendPoint[]>([]);
  const [overview, setOverview] = useState<OverviewData>({});
  const [loading, setLoading] = useState(true);

  // KPI 数据
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/dashboard/kpis");
        const json = await res.json();
        if (json.ok) setKpis(json.data);
      } catch {
        // ignore
      }
    })();
  }, []);

  // 概览数据（7 天）
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/dashboard/overview?days=7");
        const json = await res.json();
        if (json.ok) {
          const { trend: trendData, ...overviewData } = json.data;
          if (Array.isArray(trendData)) {
            const t = trendData.map(
              (d: {
                date: string;
                views: number;
                favorites: number;
                calls: number;
                wechats: number;
              }) => ({
                date: d?.date,
                pv: d?.views,
                favorites: d?.favorites,
                consults: d?.calls + d?.wechats,
              })
            );
            setTrend(t);
          }
          setOverview(overviewData);
        }
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const pvUvValue = kpis ? `${kpis.pvToday ?? 0} / ${kpis.uvToday ?? 0}` : "0 / 0";
  const pvData = trend.map((d) => ({ date: d.date, pv: d.pv }));

  return (
    <div className="p-6 space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">数据仪表盘</h1>

      {/* 核心KPI指标 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <KPICard title="今日访问 / UV" value={pvUvValue} />
        <KPICard title="今日新增收藏" value={kpis?.favoritesToday ?? 0} />
        <KPICard title="今日新增线索" value={kpis?.inquiriesToday ?? 0} />
        <KPICard title="线索转化率" value={`${kpis?.conversionRate ?? 0}%`} />
      </div>

      {/* 业务指标 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <KPICard title="总产品数" value={kpis?.totalProducts ?? 0} />
        <KPICard title="总收藏数" value={kpis?.totalFavorites ?? 0} />
        <KPICard title="今日报价" value={kpis?.todayQuotes ?? 0} />
        <KPICard title="活跃供应商" value={kpis?.activeSuppliers ?? 0} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 访问趋势图 */}
        <div className="bg-white rounded-lg shadow p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-lg font-semibold">页面访问趋势（最近 7 天）</span>
          </div>
          <TrendChart
            data={pvData}
            series={[{ key: "pv" as const, color: "#3b82f6", label: "PV" }]}
            height={180}
          />
        </div>

        {/* 转化漏斗 */}
        <FunnelPanel funnel={overview?.funnel} />
      </div>

      {/* 设备和浏览器统计 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-lg shadow p-4">
          <h3 className="text-lg font-semibold mb-4">访问设备分布</h3>
          <div className="space-y-2">
            {overview?.devices
              ?.slice(0, 5)
              .map((device: { name: string; count: number }, index: number) => (
                <div key={index} className="flex justify-between items-center">
                  <span className="text-gray-700">{device.name}</span>
                  <span className="bg-blue-100 text-blue-800 px-2 py-1 rounded text-sm">
                    {device.count}
                  </span>
                </div>
              ))}
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-4">
          <h3 className="text-lg font-semibold mb-4">浏览器分布</h3>
          <div className="space-y-2">
            {overview?.browsers
              ?.slice(0, 5)
              .map((browser: { name: string; count: number }, index: number) => (
                <div key={index} className="flex justify-between items-center">
                  <span className="text-gray-700">{browser.name}</span>
                  <span className="bg-green-100 text-green-800 px-2 py-1 rounded text-sm">
                    {browser.count}
                  </span>
                </div>
              ))}
          </div>
        </div>
      </div>

      {/* 用户参与度指标 */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-lg shadow p-4">
          <h3 className="text-sm font-medium text-gray-500">平均会话时长</h3>
          <p className="text-2xl font-bold text-gray-900">
            {Math.round((overview?.engagementMetrics?.avgSessionTime || 0) / 1000)}秒
          </p>
        </div>
        <div className="bg-white rounded-lg shadow p-4">
          <h3 className="text-sm font-medium text-gray-500">跳出率</h3>
          <p className="text-2xl font-bold text-red-600">
            {overview?.engagementMetrics?.bounceRate || 0}%
          </p>
        </div>
        <div className="bg-white rounded-lg shadow p-4">
          <h3 className="text-sm font-medium text-gray-500">回访率</h3>
          <p className="text-2xl font-bold text-green-600">
            {overview?.engagementMetrics?.returningUserRate || 0}%
          </p>
        </div>
      </div>

      {/* 系统状态 */}
      <div className="bg-white rounded-lg shadow p-4">
        <h3 className="text-lg font-semibold mb-4">系统状态</h3>
        <div className="flex items-center justify-between">
          <span className="text-gray-700">系统运行状态</span>
          <span
            className={`px-3 py-1 rounded text-sm ${
              kpis?.systemStatus?.includes("✅")
                ? "bg-green-100 text-green-800"
                : "bg-yellow-100 text-yellow-800"
            }`}
          >
            {kpis?.systemStatus || "未知"}
          </span>
        </div>
        {kpis?.lowStockProducts && kpis.lowStockProducts > 0 && (
          <div className="mt-2 flex items-center justify-between">
            <span className="text-gray-700">库存预警</span>
            <span className="bg-red-100 text-red-800 px-3 py-1 rounded text-sm">
              {kpis?.lowStockProducts || 0} 个产品
            </span>
          </div>
        )}
      </div>

      {loading && (
        <div className="text-center py-4">
          <div className="text-gray-500">加载中，请稍候…</div>
        </div>
      )}
    </div>
  );
}
