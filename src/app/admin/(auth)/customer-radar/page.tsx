// src/app/admin/customer-radar/page.tsx
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Radar, Filter } from "lucide-react";
import { formatDateTimeInShanghai } from "@/lib/date";

interface CustomerSummary {
  ip: string;
  lastVisit: string | null;
  viewCount: number;
  favCount: number;
  callCount: number;
  wechatCount: number;
  totalDuration: number;
  productCount: number;
  score: number;
  level: "高" | "中" | "低";
}

interface ListResponse {
  ok: boolean;
  data?: {
    customers: CustomerSummary[];
  };
  error?: string;
}

export default function CustomerRadarPage() {
  const [daysFilter, setDaysFilter] = useState<string>("7");
  const [loading, setLoading] = useState<boolean>(true);
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [error, setError] = useState<string>("");

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        setError("");

        const params = new URLSearchParams({ days: daysFilter });
        const res = await fetch(`/api/customer-radar/list?${params.toString()}`);
        const data: ListResponse = await res.json();

        if (!data.ok || !data.data) {
          setError(data.error || "加载失败");
          setCustomers([]);
        } else {
          setCustomers(data.data.customers || []);
        }
      } catch (err) {
        console.error("❌ 加载客户雷达失败:", err);
        setError("网络或服务器错误，无法加载客户雷达。");
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [daysFilter]);

  const getLevelColor = (level: CustomerSummary["level"]) => {
    if (level === "高") return "bg-rose-100 text-rose-700 border-rose-300";
    if (level === "中") return "bg-amber-100 text-amber-700 border-amber-300";
    return "bg-emerald-100 text-emerald-700 border-emerald-300";
  };

  return (
    <div className="p-6 max-w-6xl mx-auto">
      {/* 顶部标题 */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Radar className="w-6 h-6 text-emerald-500" />
            意向客户雷达
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            按 IP 聚合客户行为，为你找出更有诚意的客户。点击客户可查看详情与 AI 建议。
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-gray-400" />
          <select
            value={daysFilter}
            onChange={(e) => setDaysFilter(e.target.value)}
            className="border rounded-md px-3 py-1 text-sm bg-white"
          >
            <option value="7">最近 7 天</option>
            <option value="30">最近 30 天</option>
            <option value="0">全部时间</option>
          </select>
        </div>
      </div>

      {/* 提示条 */}
      <div className="mb-4 text-xs text-gray-500 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
        说明：意向得分根据浏览次数、停留时长、收藏行为、电话/微信咨询、产品多样性、重复访问等综合计算。
        <br />
        得分越高、等级越接近
        <span className="font-semibold text-rose-600">「高」</span>
        ，表示越值得优先跟进。
      </div>

      {/* 表格 */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white border rounded-lg shadow-sm"
      >
        <div className="px-4 py-3 border-b flex items-center justify-between">
          <h2 className="text-sm font-semibold text-gray-800">客户列表（按意向指数排序）</h2>
          <span className="text-xs text-gray-400">共 {customers.length} 个客户 IP</span>
        </div>

        {loading ? (
          <p className="p-4 text-sm text-gray-400">正在加载客户数据...</p>
        ) : error ? (
          <p className="p-4 text-sm text-red-500">{error}</p>
        ) : customers.length === 0 ? (
          <p className="p-4 text-sm text-gray-400">暂无客户行为记录。</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-xs md:text-sm border-collapse">
              <thead>
                <tr className="bg-gray-50">
                  <th className="border px-2 py-2 text-left whitespace-nowrap">排名</th>
                  <th className="border px-2 py-2 text-left whitespace-nowrap">客户IP</th>
                  <th className="border px-2 py-2 text-left whitespace-nowrap">意向指数</th>
                  <th className="border px-2 py-2 text-left whitespace-nowrap">等级</th>
                  <th className="border px-2 py-2 text-right whitespace-nowrap">浏览</th>
                  <th className="border px-2 py-2 text-right whitespace-nowrap">收藏</th>
                  <th className="border px-2 py-2 text-right whitespace-nowrap">咨询（电+微）</th>
                  <th className="border px-2 py-2 text-right whitespace-nowrap">产品数</th>
                  <th className="border px-2 py-2 text-right whitespace-nowrap">累计停留秒数</th>
                  <th className="border px-2 py-2 text-left whitespace-nowrap">最近访问时间</th>
                  <th className="border px-2 py-2 text-left whitespace-nowrap">操作</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((c, idx) => (
                  <tr key={c.ip} className="hover:bg-gray-50">
                    <td className="border px-2 py-2 text-center whitespace-nowrap">#{idx + 1}</td>
                    <td className="border px-2 py-2 whitespace-nowrap font-mono text-xs md:text-sm">
                      {c.ip}
                    </td>
                    <td className="border px-2 py-2 text-left whitespace-nowrap">
                      <span className="font-semibold text-gray-900">{c.score}</span>
                    </td>
                    <td className="border px-2 py-2 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs border ${getLevelColor(
                          c.level
                        )}`}
                      >
                        {c.level} 意向
                      </span>
                    </td>
                    <td className="border px-2 py-2 text-right whitespace-nowrap">{c.viewCount}</td>
                    <td className="border px-2 py-2 text-right whitespace-nowrap">{c.favCount}</td>
                    <td className="border px-2 py-2 text-right whitespace-nowrap">
                      {c.callCount + c.wechatCount}
                    </td>
                    <td className="border px-2 py-2 text-right whitespace-nowrap">
                      {c.productCount}
                    </td>
                    <td className="border px-2 py-2 text-right whitespace-nowrap">
                      {Math.round(c.totalDuration)}
                    </td>
                    <td className="border px-2 py-2 whitespace-nowrap">
                      {c.lastVisit ? formatDateTimeInShanghai(c.lastVisit) : "-"}
                    </td>
                    <td className="border px-2 py-2 whitespace-nowrap">
                      <Link
                        href={`/admin/customer-radar/${encodeURIComponent(c.ip)}`}
                        className="text-xs text-blue-600 hover:underline"
                      >
                        查看详情 →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </motion.div>
    </div>
  );
}
