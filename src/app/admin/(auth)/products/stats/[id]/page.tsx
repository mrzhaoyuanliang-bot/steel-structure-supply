// src/app/admin/(auth)/products/stats/[id]/page.tsx
"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { motion } from "framer-motion";
import { formatDateTimeInShanghai } from "@/lib/date";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
} from "recharts";

interface Last7DayItem {
  date: string;
  views: number;
  favorites?: number;
  calls?: number;
  wechats?: number;
}

interface ProductStats {
  viewCount: number;
  favCount: number;
  callCount: number;
  wechatCount: number;
  avgViewTime: number;
  last7Days: Last7DayItem[];
}

interface BehaviorLog {
  id: number;
  createdAt: string;
  behavior: string | null;
  page: string | null;
  productId: number | null;
  productName: string | null;
  specification: string | null;
  detail: string | null;
  duration: number | null;
  ip: string | null;
  device: string | null;
  browser: string | null;
}

type AiMetric = "views" | "favorites" | "calls" | "wechats";

const isAiMetric = (value: string): value is AiMetric =>
  value === "views" || value === "favorites" || value === "calls" || value === "wechats";

export default function ProductStatsPage() {
  const params = useParams() as { id: string };
  const id = params.id;

  const [stats, setStats] = useState<ProductStats | null>(null);
  const [loadingStats, setLoadingStats] = useState(true);

  // -------- 行为日志相关状态 --------
  const [logs, setLogs] = useState<BehaviorLog[]>([]);
  const [logsLoading, setLogsLoading] = useState(true);
  const [behaviorFilter, setBehaviorFilter] = useState<string>("all");
  const [daysFilter, setDaysFilter] = useState<string>("7"); // 7 / 30 / 0(全部)
  const [keyword, setKeyword] = useState<string>("");
  const [page, setPage] = useState<number>(1);
  const [pageSize] = useState<number>(10);
  const [total, setTotal] = useState<number>(0);

  // -------- AI 趋势解读状态 --------
  const [aiMetric, setAiMetric] = useState<AiMetric>("views");
  const [aiText, setAiText] = useState<string>("");
  const [aiLoading, setAiLoading] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string>("");

  // ================================
  // 1️⃣ 加载产品统计数据（联动 daysFilter）
  // ================================
  useEffect(() => {
    async function loadStats() {
      if (!id) return;
      try {
        setLoadingStats(true);
        const res = await fetch(`/api/behavior/product-stats?id=${id}&days=${daysFilter}`);
        const data = await res.json();
        if (data.ok) setStats(data.data);
      } catch (err) {
        console.error("❌ 获取产品统计失败:", err);
      } finally {
        setLoadingStats(false);
      }
    }

    loadStats();
  }, [id, daysFilter]);

  // ================================
  // 2️⃣ 加载行为日志（带筛选 + 分页 + daysFilter）
  // ================================
  useEffect(() => {
    async function loadLogs() {
      if (!id) return;
      try {
        setLogsLoading(true);
        const params = new URLSearchParams({
          productId: id,
          behavior: behaviorFilter,
          days: daysFilter,
          q: keyword,
          page: String(page),
          pageSize: String(pageSize),
        });

        const res = await fetch(`/api/behavior/logs?${params.toString()}`);
        const data = await res.json();
        if (data.ok) {
          setLogs(data.list || []);
          setTotal(data.total || 0);
        }
      } catch (err) {
        console.error("❌ 获取行为日志失败:", err);
      } finally {
        setLogsLoading(false);
      }
    }

    loadLogs();
  }, [id, behaviorFilter, daysFilter, keyword, page, pageSize]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  // ================================
  // 3️⃣ 导出当前筛选条件下的 Excel
  // ================================
  const handleExport = () => {
    if (!id) return;
    const params = new URLSearchParams({
      productId: id,
      behavior: behaviorFilter,
      days: daysFilter,
      q: keyword,
    });
    window.open(`/api/behavior/export?${params.toString()}`, "_blank");
  };

  // ================================
  // 4️⃣ 触发 AI 趋势解读
  // ================================
  const handleAiExplain = async () => {
    if (!id) return;
    if (!stats || !stats.last7Days || stats.last7Days.length === 0) {
      setAiError("当前没有趋势数据，无法生成解读。");
      return;
    }

    setAiLoading(true);
    setAiError("");
    setAiText("");

    try {
      const res = await fetch("/api/behavior/insights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: Number(id),
          metric: aiMetric, // views / favorites / calls / wechats
          days: Number(daysFilter),
        }),
      });
      const data = await res.json();
      if (data.ok) {
        setAiText(data.text || "AI 没有返回具体解读内容。");
      } else {
        setAiError(data.message || "AI 解读失败，请稍后再试。");
      }
    } catch (err) {
      console.error("❌ AI 趋势解读失败:", err);
      setAiError("网络或服务器错误，暂时无法获取 AI 解读。");
    } finally {
      setAiLoading(false);
    }
  };

  if (loadingStats) return <div className="text-center text-gray-400 py-20">加载统计中...</div>;
  if (!stats)
    return <div className="text-center text-gray-400 py-20">无统计数据，请确认是否有行为记录</div>;

  // ✅ 当前折线使用的字段 key（和后端 trend 一致）
  const currentMetricKey =
    aiMetric === "views"
      ? "views"
      : aiMetric === "favorites"
        ? "favorites"
        : aiMetric === "calls"
          ? "calls"
          : "wechats";

  // ✅ 顶部 period 文案
  const periodText =
    daysFilter === "7" ? "最近 7 天" : daysFilter === "30" ? "最近 30 天" : "全部时间";

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">📊 产品统计（ID：{id}）</h1>

      {/* ===== 上方统计卡片 ===== */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        <StatCard label="浏览次数" value={stats.viewCount} emoji="👀" />
        <StatCard label="收藏次数" value={stats.favCount} emoji="❤️" />
        <StatCard label="电话咨询" value={stats.callCount} emoji="📞" />
        <StatCard label="微信咨询" value={stats.wechatCount} emoji="💬" />
      </div>

      {/* ===== 平均停留时间 ===== */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
        <StatCard label="平均停留时间（秒）" value={stats.avgViewTime.toFixed(1)} emoji="⏱" />
      </div>

      {/* ===== 最近趋势图 + AI 解读 ===== */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white border rounded-lg p-5 shadow-sm mb-10"
      >
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-3">
          <div>
            <h2 className="font-semibold text-gray-800 flex items-center gap-2">
              <span>📅 最近趋势（{periodText}）</span>
            </h2>
            <p className="text-xs md:text-sm text-gray-500 mt-1">
              可切换时间区间与指标，查看浏览 / 收藏 / 微信 / 电话的变化。
            </p>
          </div>

          <div className="flex flex-wrap gap-2 items-center">
            {/* 时间维度 */}
            <select
              value={daysFilter}
              onChange={(e) => {
                setPage(1);
                setDaysFilter(e.target.value);
              }}
              className="border rounded-md px-2 py-1 text-sm"
            >
              <option value="7">最近 7 天</option>
              <option value="30">最近 30 天</option>
              <option value="0">全部时间</option>
            </select>

            {/* 指标选择（图 + AI 共用） */}
            <select
              value={aiMetric}
              onChange={(e) => {
                const next = e.target.value;
                if (isAiMetric(next)) setAiMetric(next);
              }}
              className="border rounded-md px-2 py-1 text-sm"
            >
              <option value="views">浏览趋势</option>
              <option value="favorites">收藏趋势</option>
              <option value="calls">电话咨询趋势</option>
              <option value="wechats">微信咨询趋势</option>
            </select>

            {/* AI 解读按钮 */}
            <button
              onClick={handleAiExplain}
              disabled={aiLoading}
              className="px-3 py-1 rounded-md bg-black text-white text-sm hover:bg-gray-800 disabled:opacity-60"
            >
              {aiLoading ? "🤖 正在生成解读..." : "🤖 AI 生成趋势解读"}
            </button>
          </div>
        </div>

        {/* 折线图 */}
        {stats.last7Days && stats.last7Days.length > 0 ? (
          <div className="w-full h-64 mb-4">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={stats.last7Days}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                {/* 四条线都画出来，当前指标加粗 / 高亮逻辑也可以后面加 */}
                <Line
                  type="monotone"
                  dataKey="views"
                  stroke="#f97316"
                  strokeWidth={currentMetricKey === "views" ? 3 : 1.5}
                  dot={{ r: currentMetricKey === "views" ? 4 : 2 }}
                  name="浏览"
                />
                <Line
                  type="monotone"
                  dataKey="favorites"
                  stroke="#22c55e"
                  strokeWidth={currentMetricKey === "favorites" ? 3 : 1.5}
                  dot={{ r: currentMetricKey === "favorites" ? 4 : 2 }}
                  name="收藏"
                />
                <Line
                  type="monotone"
                  dataKey="calls"
                  stroke="#3b82f6"
                  strokeWidth={currentMetricKey === "calls" ? 3 : 1.5}
                  dot={{ r: currentMetricKey === "calls" ? 4 : 2 }}
                  name="电话"
                />
                <Line
                  type="monotone"
                  dataKey="wechats"
                  stroke="#a855f7"
                  strokeWidth={currentMetricKey === "wechats" ? 3 : 1.5}
                  dot={{ r: currentMetricKey === "wechats" ? 4 : 2 }}
                  name="微信"
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="text-gray-400 text-sm mb-4">暂无趋势数据</p>
        )}

        {/* AI 解读结果区块 */}
        <div className="mt-3 border-t pt-3">
          <h3 className="text-sm font-semibold text-gray-800 mb-2">📖 AI 趋势解读</h3>
          {aiError && <p className="text-red-500 text-sm mb-2">{aiError}</p>}
          {aiText ? (
            <p className="text-sm text-gray-700 whitespace-pre-wrap leading-relaxed">{aiText}</p>
          ) : (
            !aiLoading && (
              <p className="text-gray-400 text-sm">点击上方按钮，让 AI 帮你读懂四条曲线。</p>
            )
          )}
        </div>
      </motion.div>

      {/* ===== 行为记录表格 + 筛选 + 导出 ===== */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white border rounded-lg p-5 shadow-sm"
      >
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-4">
          <h2 className="font-semibold text-gray-800 flex items-center gap-2">
            <span>📘 行为记录</span>
          </h2>

          <div className="flex flex-wrap gap-2 items-center">
            {/* 行为筛选 */}
            <select
              value={behaviorFilter}
              onChange={(e) => {
                setPage(1);
                setBehaviorFilter(e.target.value);
              }}
              className="border rounded-md px-2 py-1 text-sm"
            >
              <option value="all">行为：全部</option>
              <option value="view_time">仅：浏览停留</option>
              <option value="click_product">仅：点击产品</option>
              <option value="favorite">仅：收藏</option>
              <option value="call">仅：电话咨询</option>
              <option value="wechat">仅：微信咨询</option>
            </select>

            {/* 时间筛选（和上面的 daysFilter 共用同一个状态） */}
            <select
              value={daysFilter}
              onChange={(e) => {
                setPage(1);
                setDaysFilter(e.target.value);
              }}
              className="border rounded-md px-2 py-1 text-sm"
            >
              <option value="7">最近 7 天</option>
              <option value="30">最近 30 天</option>
              <option value="0">全部时间</option>
            </select>

            {/* 搜索框 */}
            <input
              value={keyword}
              onChange={(e) => {
                setPage(1);
                setKeyword(e.target.value);
              }}
              placeholder="搜索页面 / 行为 / 详情 / 产品名"
              className="border rounded-md px-2 py-1 text-sm w-56"
            />

            {/* 导出按钮 */}
            <button
              onClick={handleExport}
              className="bg-emerald-500 text-white text-sm px-3 py-1 rounded-md hover:bg-emerald-600 flex items-center gap-1"
            >
              📥 导出 Excel
            </button>
          </div>
        </div>

        {/* 表格 */}
        {logsLoading ? (
          <p className="text-gray-400 text-sm">行为记录加载中...</p>
        ) : logs.length === 0 ? (
          <p className="text-gray-400 text-sm">暂无行为记录。</p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-full text-xs md:text-sm border-collapse">
                <thead>
                  <tr className="bg-gray-50">
                    <th className="border px-2 py-1 text-left whitespace-nowrap">时间</th>
                    <th className="border px-2 py-1 text-left whitespace-nowrap">行为类型</th>
                    <th className="border px-2 py-1 text-left whitespace-nowrap">页面</th>
                    <th className="border px-2 py-1 text-left whitespace-nowrap">产品</th>
                    <th className="border px-2 py-1 text-left whitespace-nowrap">详情</th>
                    <th className="border px-2 py-1 text-right whitespace-nowrap">停留秒数</th>
                    <th className="border px-2 py-1 text-left whitespace-nowrap">IP</th>
                    <th className="border px-2 py-1 text-left whitespace-nowrap">设备</th>
                    <th className="border px-2 py-1 text-left whitespace-nowrap">浏览器</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((l) => (
                    <tr key={l.id} className="hover:bg-gray-50">
                      <td className="border px-2 py-1 whitespace-nowrap">
                        {formatDateTimeInShanghai(l.createdAt)}
                      </td>
                      <td className="border px-2 py-1 whitespace-nowrap">{l.behavior || "-"}</td>
                      <td className="border px-2 py-1 whitespace-nowrap">{l.page || "-"}</td>
                      <td className="border px-2 py-1 whitespace-nowrap">
                        {l.productName || "-"} {l.specification ? `（${l.specification}）` : ""}
                      </td>
                      <td className="border px-2 py-1 max-w-[220px] truncate">{l.detail || "-"}</td>
                      <td className="border px-2 py-1 text-right whitespace-nowrap">
                        {l.duration ?? "-"}
                      </td>
                      <td className="border px-2 py-1 whitespace-nowrap">{l.ip || "-"}</td>
                      <td className="border px-2 py-1 whitespace-nowrap">{l.device || "-"}</td>
                      <td className="border px-2 py-1 whitespace-nowrap">{l.browser || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* 分页 */}
            <div className="flex justify-between items-center mt-3 text-xs md:text-sm text-gray-500">
              <span>
                共 {total} 条 · 第 {page}/{totalPages} 页
              </span>
              <div className="flex gap-2">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-2 py-1 border rounded disabled:opacity-50"
                >
                  上一页
                </button>
                <button
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-2 py-1 border rounded disabled:opacity-50"
                >
                  下一页
                </button>
              </div>
            </div>
          </>
        )}
      </motion.div>
    </div>
  );
}

/* --- 复用的小卡片组件 --- */
function StatCard({
  label,
  value,
  emoji,
}: {
  label: string;
  value: number | string;
  emoji: string;
}) {
  return (
    <motion.div
      whileHover={{ scale: 1.03 }}
      className="p-4 bg-white border rounded-lg shadow-sm flex flex-col items-center text-center"
    >
      <span className="text-3xl mb-1">{emoji}</span>
      <span className="text-2xl font-bold">{value}</span>
      <span className="text-gray-500 text-sm">{label}</span>
    </motion.div>
  );
}
