// src/app/admin/ai-dashboard/page.tsx
"use client";

import SalesActionCard from "@/components/ai/SalesActionCard";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
} from "recharts";

interface TrendPoint {
  date: string;
  views: number;
  favorites: number;
  calls: number;
  wechats: number;
}

interface StatBlock {
  viewCount: number;
  favCount: number;
  callCount: number;
  wechatCount: number;
  avgViewTime: number;
  newUsers?: number;
  repeatUsers?: number;
}

interface Funnel {
  views: number;
  favorites: number;
  consults: number;
  favRate: number;
  consultRate: number;
  favToConsultRate: number;
}

interface TopProduct {
  productId: number;
  productName: string;
  views: number;
  favorites: number;
  calls: number;
  wechats: number;
  score: number;
}

interface DashboardData {
  periodDays: number;
  today: StatBlock;
  yesterday: StatBlock;
  total: StatBlock;
  trend: TrendPoint[];
  funnel: Funnel;
  topProducts: TopProduct[];
}

export default function AIDashboardPage() {
  const [period, setPeriod] = useState<string>("7"); // 7 / 30 / 0
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  const [aiLoading, setAiLoading] = useState(false);
  const [aiText, setAiText] = useState("");
  const [aiError, setAiError] = useState("");

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        const res = await fetch(`/api/admin/metrics/summary?days=${period}`);
        const json = await res.json();
        if (json.ok) {
          setData(json.data);
        }
      } catch (err) {
        console.error("加载 Dashboard 失败：", err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [period]);

  const handleAskAI = async () => {
    if (!data) return;
    try {
      setAiLoading(true);
      setAiError("");
      setAiText("");

      const res = await fetch("/api/dashboard/insight", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          periodDays: data.periodDays,
          total: data.total,
          trend: data.trend,
          funnel: data.funnel,
          topProducts: data.topProducts,
        }),
      });

      const json = await res.json();
      if (json.ok) {
        setAiText(json.insight || "");
      } else {
        setAiError(json.error || "AI 解读失败，请稍后再试。");
      }
    } catch (err) {
      console.error("AI 解读失败：", err);
      setAiError("网络或服务器错误，暂时无法获取 AI 解读。");
    } finally {
      setAiLoading(false);
    }
  };

  if (loading || !data) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-700 flex items-center justify-center">
        <span className="text-slate-400 text-sm">正在加载 AI 数据大屏...</span>
      </div>
    );
  }

  const { today, yesterday, total, trend, funnel, topProducts } = data;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-slate-50 to-emerald-50/40 text-slate-800 px-4 py-6 md:px-8 md:py-8">
      {/* 顶部标题 */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight flex items-center gap-2">
            <span className="inline-block h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.35)]" />
            AI 销售中枢 · 全站数据大屏
          </h1>
          <p className="text-xs md:text-sm text-slate-500 mt-1">
            实时监控全站浏览 / 收藏 / 咨询动态，AI 帮你判断爆款、风险和下一步动作。
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="bg-white border border-slate-200 text-xs md:text-sm rounded-md px-2 py-1.5 outline-none focus:ring-1 focus:ring-emerald-400"
          >
            <option value="7">最近 7 天</option>
            <option value="30">最近 30 天</option>
            <option value="0">全部时间（趋势按最近 30 天）</option>
          </select>

          <button
            onClick={handleAskAI}
            disabled={aiLoading}
            className="inline-flex items-center gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-white text-xs md:text-sm font-medium px-3 py-1.5 rounded-full shadow-lg shadow-emerald-500/20 disabled:opacity-60"
          >
            {aiLoading ? "🤖 正在生成趋势解读..." : "🤖 AI 生成全站解读"}
          </button>
        </div>
      </div>

      {/* 顶部核心指标 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard
          label="今日浏览 / 昨日"
          value={`${today.viewCount} / ${yesterday.viewCount}`}
          sub={`总计：${total.viewCount}`}
          icon="👀"
        />
        <StatCard
          label="今日收藏 / 昨日"
          value={`${today.favCount} / ${yesterday.favCount}`}
          sub={`总计：${total.favCount}`}
          icon="❤️"
        />
        <StatCard
          label="今日咨询（电+微）"
          value={`${today.callCount + today.wechatCount}`}
          sub={`总计：${total.callCount + total.wechatCount}`}
          icon="📞"
        />
        <StatCard
          label="平均停留时间（秒）"
          value={total.avgViewTime.toFixed(1)}
          sub={`今日：${today.avgViewTime.toFixed(1)}`}
          icon="⏱"
        />
      </div>

      {/* 中间：趋势 + AI 解读 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        {/* 趋势图 */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-4 shadow-sm"
        >
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-sm md:text-base font-semibold text-slate-800 flex items-center gap-2">
              <span className="text-pink-500">▌</span> 全站趋势（浏览 / 收藏 / 微信 / 电话）
            </h2>
            <span className="text-[11px] text-slate-400">单位：次数 · 维度：按天聚合</span>
          </div>

          {trend && trend.length > 0 ? (
            <div className="w-full h-64 md:h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: "#9aa7b8" }} />
                  <YAxis tick={{ fontSize: 10, fill: "#9aa7b8" }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#ffffff",
                      borderColor: "#e2e8f0",
                      borderRadius: 12,
                      fontSize: 12,
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="views"
                    name="浏览"
                    stroke="#f1a07a"
                    strokeWidth={2}
                    dot={{ r: 2 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="favorites"
                    name="收藏"
                    stroke="#c8a2f4"
                    strokeWidth={2}
                    dot={{ r: 2 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="wechats"
                    name="微信"
                    stroke="#7ad8a6"
                    strokeWidth={2}
                    dot={{ r: 2 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="calls"
                    name="电话"
                    stroke="#8dcaf6"
                    strokeWidth={2}
                    dot={{ r: 2 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-xs text-slate-400 mt-4">暂无趋势数据。</p>
          )}
        </motion.div>

        {/* 漏斗 + AI 文本 */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="
    bg-white
    border border-slate-200 rounded-2xl p-4 shadow-sm
    flex flex-col gap-3
    h-[400px] overflow-y-auto
    scrollbar-thin scrollbar-thumb-slate-300/60 scrollbar-track-transparent
  "
        >
          <h2 className="text-sm md:text-base font-semibold text-slate-800 flex items-center gap-2">
            <span className="text-emerald-500">▌</span> AI 趋势解读
          </h2>

          {/* 漏斗小卡片 */}
          <div className="text-[11px] md:text-xs text-slate-600 space-y-1 border border-slate-200 rounded-xl p-2.5 bg-slate-50">
            <p>
              漏斗：浏览 <span className="text-emerald-600">{funnel.views}</span> → 收藏{" "}
              <span className="text-emerald-600">{funnel.favorites}</span> → 咨询{" "}
              <span className="text-emerald-600">{funnel.consults}</span>
            </p>
            <p>
              收藏率 {(funnel.favRate * 100).toFixed(1)}%，咨询率{" "}
              {(funnel.consultRate * 100).toFixed(1)}%，收藏→咨询转化{" "}
              {(funnel.favToConsultRate * 100).toFixed(1)}%
            </p>
          </div>

          {aiError && (
            <p className="text-[11px] text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-2 py-1">
              {aiError}
            </p>
          )}

          <div className="flex-1 overflow-auto text-[11px] md:text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl p-3 leading-relaxed whitespace-pre-wrap">
            {aiText
              ? aiText
              : "点击上方「AI 生成全站解读」，让 AI 帮你总结：当前哪些产品最有潜力、是否需要补库存、下一步该做什么营销动作。"}
          </div>
        </motion.div>
      </div>

      {/* 底部：热门产品 + 说明 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 热门产品 TOP */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-4 shadow-sm"
        >
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm md:text-base font-semibold text-slate-800 flex items-center gap-2">
              <span className="text-sky-500">▌</span> 热门产品排行榜（综合浏览+收藏+咨询）
            </h2>
            <span className="text-[11px] text-slate-400">分数 = 浏览 + 收藏×3 + 咨询×5</span>
          </div>

          {topProducts.length === 0 ? (
            <p className="text-xs text-slate-400">暂无数据。</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-[11px] md:text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50">
                    <th className="border border-slate-200 px-2 py-1 text-left">排名</th>
                    <th className="border border-slate-200 px-2 py-1 text-left">产品</th>
                    <th className="border border-slate-200 px-2 py-1 text-right">浏览</th>
                    <th className="border border-slate-200 px-2 py-1 text-right">收藏</th>
                    <th className="border border-slate-200 px-2 py-1 text-right">微信</th>
                    <th className="border border-slate-200 px-2 py-1 text-right">电话</th>
                    <th className="border border-slate-200 px-2 py-1 text-right">综合得分</th>
                  </tr>
                </thead>
                <tbody>
                  {topProducts.map((p, idx) => (
                    <tr key={p.productId} className="hover:bg-slate-50 transition-colors">
                      <td className="border border-slate-200 px-2 py-1 text-left">#{idx + 1}</td>
                      <td className="border border-slate-200 px-2 py-1 text-left">
                        {p.productName}（ID: {p.productId}）
                      </td>
                      <td className="border border-slate-200 px-2 py-1 text-right">{p.views}</td>
                      <td className="border border-slate-200 px-2 py-1 text-right">
                        {p.favorites}
                      </td>
                      <td className="border border-slate-200 px-2 py-1 text-right">{p.wechats}</td>
                      <td className="border border-slate-200 px-2 py-1 text-right">{p.calls}</td>
                      <td className="border border-slate-200 px-2 py-1 text-right text-emerald-600">
                        {p.score}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </motion.div>

        {/* 使用提示 */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm text-[11px] md:text-xs text-slate-600 space-y-2"
        >
          <h2 className="text-sm md:text-base font-semibold text-slate-800 flex items-center gap-2">
            <span className="text-amber-500">▌</span> 使用建议（老板操作手册）
          </h2>
          <ol className="list-decimal list-inside space-y-1">
            <li>每天打开后台第一屏，看「趋势」是不是在升温；如果整体下滑，优先排查价格 / 曝光。</li>
            <li>重点盯排行榜 TOP3 产品，结合库存决定：要不要多进货、拍视频、做专题页面。</li>
            <li>
              看「漏斗」：收藏多但咨询少，多半是价格有问题；咨询多但成交少，可能是服务或付款方式问题。
            </li>
            <li>遇到异常变化（突然归零、暴涨），可以让 AI 再生成一次解读，当成你的数据顾问。</li>
          </ol>
        </motion.div>
      </div>
      {/* AI 销售动作卡片（自动销售动作建议） */}
      {aiText && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm mt-6"
        >
          <h2 className="text-sm md:text-base font-semibold text-slate-800 flex items-center gap-2 mb-3">
            <span className="text-emerald-500">▌</span> AI 销售动作建议（自动生成）
          </h2>

          <div className="max-h-[380px] overflow-y-auto pr-2 custom-scrollbar">
            <SalesActionCard insight={aiText} />
          </div>
        </motion.div>
      )}
    </div>
  );
}

/* 小卡片组件 */
function StatCard({
  label,
  value,
  sub,
  icon,
}: {
  label: string;
  value: string | number;
  sub?: string;
  icon: string;
}) {
  return (
    <motion.div
      whileHover={{ scale: 1.02 }}
      className="relative overflow-hidden rounded-2xl bg-white border border-slate-200 shadow-sm px-4 py-3 flex flex-col gap-1"
    >
      <div className="flex items-center justify-between">
        <span className="text-xs text-slate-500">{label}</span>
        <span className="text-lg">{icon}</span>
      </div>
      <div className="text-xl md:text-2xl font-semibold text-emerald-600">{value}</div>
      {sub && <div className="text-[11px] text-slate-400">{sub}</div>}

      <div className="pointer-events-none absolute -right-6 -bottom-6 h-20 w-20 rounded-full bg-emerald-200/50 blur-xl" />
    </motion.div>
  );
}
