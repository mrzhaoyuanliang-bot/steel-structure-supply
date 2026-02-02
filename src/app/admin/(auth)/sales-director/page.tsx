// src/app/admin/(auth)/sales-director/page.tsx
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type DailyStats = {
  views: number;
  favorites: number;
  calls: number;
  wechats: number;
  avgViewTime: number;
};

type SummaryData = {
  today: DailyStats;
  yesterday: DailyStats;
  trend: Array<{ date: string } & DailyStats>;
  price: {
    updatesToday: number;
    latestUpdateAt: string | null;
    stale24h: boolean;
  };
  leads: {
    todayNew: number;
    pending: number;
  };
  anomalies: {
    priceStale: boolean;
  };
  aiSuggestion?: string | null;
  aiSuggestionAt?: string | null;
};

export default function SalesDirectorPage() {
  const [data, setData] = useState<SummaryData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch("/api/admin/sales-director/summary", { cache: "no-store" });
        const json = await res.json();
        if (alive && json?.ok) setData(json.data);
      } catch {
        // ignore
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center text-gray-500">
        加载中...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center text-gray-500">
        暂无数据
      </div>
    );
  }

  const today = data.today;
  const yesterday = data.yesterday;

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">销售总监</h1>
          <p className="text-sm text-gray-500">价格更新 · 线索 · 访问 · 异常监控</p>
        </div>
        <Link
          href="/admin/sales-leads"
          className="rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-sm font-semibold text-gray-700 hover:bg-gray-50"
        >
          打开智能销售员工
        </Link>
        <div
          className={`px-3 py-1 rounded text-sm ${
            data.anomalies.priceStale
              ? "bg-yellow-100 text-yellow-800"
              : "bg-green-100 text-green-800"
          }`}
        >
          {data.anomalies.priceStale ? "价格24h未更新" : "运行正常"}
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card title="今日访问" value={today.views} sub={`昨日 ${yesterday.views}`} />
        <Card title="今日收藏" value={today.favorites} sub={`昨日 ${yesterday.favorites}`} />
        <Card
          title="今日咨询"
          value={today.calls + today.wechats}
          sub={`电话 ${today.calls} / 微信 ${today.wechats}`}
        />
        <Card title="平均停留" value={`${today.avgViewTime}s`} sub="view_time" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card
          title="今日新增线索"
          value={data.leads.todayNew}
          sub={`待处理 ${data.leads.pending}`}
        />
        <Card
          title="今日价格更新"
          value={data.price.updatesToday}
          sub={data.price.latestUpdateAt ? `最新 ${data.price.latestUpdateAt}` : "暂无更新"}
        />
        <Card
          title="异常"
          value={data.anomalies.priceStale ? "1" : "0"}
          sub={data.anomalies.priceStale ? "价格24h未更新" : "无"}
        />
      </div>

      <div className="bg-white rounded-lg shadow p-4">
        <div className="text-lg font-semibold mb-3">近 7 天趋势</div>
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-3">
          {data.trend.map((d) => (
            <div key={d.date} className="border rounded-lg p-3 text-sm">
              <div className="text-gray-500">{d.date}</div>
              <div className="mt-1">访问 {d.views}</div>
              <div>收藏 {d.favorites}</div>
              <div>咨询 {d.calls + d.wechats}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-lg shadow p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="text-lg font-semibold">AI 建议</div>
          {data.aiSuggestionAt && (
            <div className="text-xs text-gray-400">更新时间：{data.aiSuggestionAt}</div>
          )}
        </div>
        {data.aiSuggestion ? (
          <div className="text-sm text-gray-700 whitespace-pre-wrap">{data.aiSuggestion}</div>
        ) : (
          <div className="text-sm text-gray-400">
            暂无 AI 建议，请先运行日报任务生成。
          </div>
        )}
      </div>
    </div>
  );
}

function Card({ title, value, sub }: { title: string; value: string | number; sub?: string }) {
  return (
    <div className="bg-white rounded-lg shadow p-4">
      <div className="text-sm text-gray-500">{title}</div>
      <div className="text-2xl font-bold text-gray-900 mt-1">{value}</div>
      {sub && <div className="text-xs text-gray-400 mt-1 break-all">{sub}</div>}
    </div>
  );
}
