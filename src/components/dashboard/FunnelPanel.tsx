// src/components/dashboard/FunnelPanel.tsx
"use client";
import React from "react";

type FunnelPanelProps = {
  funnel?: {
    views: number;
    favorites: number;
    consults: number;
    favRate?: number;
    consultRate?: number;
    favToConsultRate?: number;
  };
};

const format = (n?: number) => (n == null ? 0 : Number(n));

const FunnelPanel: React.FC<FunnelPanelProps> = ({ funnel }) => {
  const views = format(funnel?.views);
  const fav = format(funnel?.favorites);
  const cons = format(funnel?.consults);
  const maxVal = Math.max(views, fav, cons, 1);
  const pct = (v: number) => Math.round((v / maxVal) * 100);

  const favRate = (funnel?.favRate ?? 0) * 100;
  const consRate = (funnel?.consultRate ?? 0) * 100;
  const favToCons = (funnel?.favToConsultRate ?? 0) * 100;

  const bar = (w: number) => <div className="h-4 bg-blue-200 rounded" style={{ width: `${w}%` }} />;

  return (
    <div className="bg-white rounded-lg shadow p-4">
      <div className="flex items-center justify-between mb-2">
        <div className="text-lg font-semibold">线索漏斗</div>
        <div className="text-xs text-gray-500">访问UV → 收藏用户 → 新增线索</div>
      </div>
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <div className="w-20 text-sm">访问UV</div>
          <div className="flex-1 bg-slate-200 rounded" aria-label="views-bar">
            {bar(pct(views))}
          </div>
          <div className="w-16 text-right text-sm">{views}</div>
        </div>
        <div className="flex items-center gap-3">
          <div className="w-20 text-sm">收藏用户</div>
          <div className="flex-1 bg-slate-200 rounded" aria-label="favorites-bar">
            {bar(pct(fav))}
          </div>
          <div className="w-16 text-right text-sm">{fav}</div>
        </div>
        <div className="flex items-center gap-3">
          <div className="w-20 text-sm">新增线索</div>
          <div className="flex-1 bg-slate-200 rounded" aria-label="consults-bar">
            {bar(pct(cons))}
          </div>
          <div className="w-16 text-right text-sm">{cons}</div>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-4 mt-3 text-sm text-gray-700">
        <div>收藏率: {favRate.toFixed(2)}%</div>
        <div>线索率: {consRate.toFixed(2)}%</div>
        <div>收藏-线索比: {favToCons.toFixed(2)}%</div>
      </div>
    </div>
  );
};

export default FunnelPanel;
