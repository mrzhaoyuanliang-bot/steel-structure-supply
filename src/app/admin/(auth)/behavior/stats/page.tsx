"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  LineChart,
  Line,
  CartesianGrid,
  Tooltip,
  XAxis,
  YAxis,
  Legend,
  BarChart,
  Bar,
  ResponsiveContainer,
} from "recharts";

export default function BehaviorStatsPage() {
  const [trend, setTrend] = useState<Array<{ date: string; favorites: number; quotes: number }>>(
    []
  );
  const [hot, setHot] = useState<
    Array<{
      productName: string;
      specification: string;
      views: number;
      favs: number;
      calls: number;
      wechats: number;
    }>
  >([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    try {
      const t = await fetch("/api/behavior/trends").then((r) => r.json());
      const h = await fetch("/api/behavior/hot-products").then((r) => r.json());

      if (t.ok) setTrend(t.data || []);
      if (h.ok) setHot(h.data || []);
    } catch (err) {
      console.error("❌ 行为统计页面加载失败：", err);
    } finally {
      setLoading(false);
    }
  }

  if (loading) return <div className="text-center text-gray-400 py-20">加载行为数据中...</div>;

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-10">
      <h1 className="text-2xl font-bold">📊 用户行为分析</h1>

      {/* ======================= */}
      {/*  AI 本周总结（占位） */}
      {/* ======================= */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="p-5 bg-gradient-to-r from-blue-50 to-blue-100 border rounded-xl shadow-sm"
      >
        <h2 className="font-semibold mb-2">🤖 AI 本周行为洞察（占位）</h2>
        <p className="text-gray-600 text-sm">
          未来可自动生成总结：例如本周访问量增长、最热产品、收藏转化、流量异常提醒等。
        </p>
      </motion.div>

      {/* ======================= */}
      {/* 最近 7 天折线图 */}
      {/* ======================= */}
      <ChartCard title="📈 最近 7 天行为趋势">
        <ResponsiveContainer width="100%" height={320}>
          <LineChart data={trend}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="date" />
            <YAxis />
            <Tooltip />
            <Legend />
            <Line type="monotone" dataKey="viewCount" stroke="#0ea5e9" name="浏览" />
            <Line type="monotone" dataKey="favCount" stroke="#ef4444" name="收藏" />
            <Line type="monotone" dataKey="callCount" stroke="#22c55e" name="电话" />
            <Line type="monotone" dataKey="wechatCount" stroke="#a855f7" name="微信" />
            <Line type="monotone" dataKey="avgStayTime" stroke="#f59e0b" name="停留时间" />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>

      {/* ======================= */}
      {/* 热门产品柱状图 */}
      {/* ======================= */}
      <ChartCard title="🔥 热门产品 Top 10（浏览量）">
        <ResponsiveContainer width="100%" height={350}>
          <BarChart data={hot}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="productName" />
            <YAxis />
            <Tooltip />
            <Legend />
            <Bar dataKey="views" fill="#0ea5e9" name="浏览" />
            <Bar dataKey="favs" fill="#ef4444" name="收藏" />
            <Bar dataKey="calls" fill="#22c55e" name="电话" />
            <Bar dataKey="wechats" fill="#a855f7" name="微信" />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      {/* ======================= */}
      {/* 热门产品排行榜（表格） */}
      {/* ======================= */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="bg-white border rounded-xl shadow-sm p-5"
      >
        <h2 className="text-lg font-semibold mb-4">📋 热门产品排行榜</h2>

        <table className="w-full text-sm">
          <thead>
            <tr className="border-b">
              <th className="py-2">排名</th>
              <th>产品</th>
              <th>规格</th>
              <th>浏览</th>
              <th>收藏</th>
              <th>电话</th>
              <th>微信</th>
            </tr>
          </thead>
          <tbody>
            {hot.map((p, i) => (
              <tr key={i} className="border-b hover:bg-gray-50">
                <td className="py-2">{i + 1}</td>
                <td>{p.productName}</td>
                <td>{p.specification}</td>
                <td>{p.views}</td>
                <td>{p.favs}</td>
                <td>{p.calls}</td>
                <td>{p.wechats}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </motion.div>
    </div>
  );
}

/* 小组件：白色卡片 */
function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-white border rounded-xl shadow-sm p-5"
    >
      <h2 className="text-lg font-semibold mb-4">{title}</h2>
      {children}
    </motion.div>
  );
}
