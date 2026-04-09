// src/app/admin/customer-radar/[ip]/page.tsx
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowLeft, Radar, Clock, Sparkles } from "lucide-react";
import { formatDateTimeInShanghai } from "@/lib/date";

/* ---------- 类型定义，与后端 /api/customer-radar/detail 对齐 ---------- */

interface Summary {
  totalEvents: number;
  viewCount: number;
  favCount: number;
  callCount: number;
  wechatCount: number;
  totalDuration: number;
  avgDuration: number;
  productCount: number;
  visitDays: number;
  firstVisit: string | null;
  lastVisit: string | null;
}

interface ProductStat {
  productId: number | null;
  productName: string | null;
  specification: string | null;
  views: number;
  favorites: number;
  calls: number;
  wechats: number;
  totalDuration: number;
  firstVisit: string | null;
  lastVisit: string | null;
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
  device: string | null;
  browser: string | null;
}

interface DetailData {
  ip: string;
  days: number;
  summary: Summary;
  productStats: ProductStat[];
  logs: BehaviorLog[];
}

interface DetailResponse {
  ok: boolean;
  data?: DetailData;
  error?: string;
}

interface AiSummaryResponse {
  ok: boolean;
  text?: string;
  error?: string;
}

/* =======================================================================
   组件主体
   ======================================================================= */

export default function CustomerRadarDetailPage() {
  const params = useParams() as { ip: string };
  const searchParams = useSearchParams();
  const router = useRouter();

  // URL 里如果已经传 days，就用；否则默认 7 天
  const initialDays = searchParams?.get("days") ?? "7";
  const [daysFilter, setDaysFilter] = useState<string>(initialDays);

  const ip = decodeURIComponent(params.ip || "");

  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>("");

  const [detail, setDetail] = useState<DetailData | null>(null);

  // AI 分析
  const [aiLoading, setAiLoading] = useState(false);
  const [aiText, setAiText] = useState("");
  const [aiError, setAiError] = useState("");

  /* -------------------- 1. 拉取详情数据 -------------------- */
  useEffect(() => {
    if (!ip) return;

    async function loadDetail() {
      try {
        setLoading(true);
        setError("");

        const url = `/api/customer-radar/detail?ip=${encodeURIComponent(
          ip
        )}&days=${encodeURIComponent(daysFilter)}`;

        const res = await fetch(url);
        const data: DetailResponse = await res.json();

        if (!data.ok || !data.data) {
          setError(data.error || "加载客户详情失败");
          setDetail(null);
        } else {
          setDetail(data.data);
        }
      } catch (e) {
        console.error("❌ 加载客户雷达详情失败：", e);
        setError("网络或服务器错误，无法加载客户详情。");
        setDetail(null);
      } finally {
        setLoading(false);
      }
    }

    loadDetail();

    // 同步 URL 上的 days 参数（方便刷新后保持）
    const qs = new URLSearchParams(searchParams!.toString());
    qs.set("days", daysFilter);
    router.replace(`/admin/customer-radar/${encodeURIComponent(ip)}?${qs.toString()}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ip, daysFilter]);

  /* -------------------- 2. 触发 AI 分析 -------------------- */
  const handleAskAI = async () => {
    if (!ip) return;

    try {
      setAiLoading(true);
      setAiError("");
      setAiText("");

      const res = await fetch("/api/customer-radar/ai-summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ip,
          days: Number(daysFilter),
        }),
      });

      const data: AiSummaryResponse = await res.json();
      if (data.ok && data.text) {
        setAiText(data.text);
      } else {
        setAiError(data.error || "AI 分析失败，请稍后再试。");
      }
    } catch (e) {
      console.error("❌ AI 客户分析失败：", e);
      setAiError("网络或服务器错误，暂时无法获取 AI 分析结果。");
    } finally {
      setAiLoading(false);
    }
  };

  /* -------------------- 3. 一些格式化函数 -------------------- */

  const formatSeconds = (sec: number) => {
    if (!sec || sec <= 0) return "0 秒";
    if (sec < 90) return `${Math.round(sec)} 秒`;
    const minutes = sec / 60;
    if (minutes < 60) return `${minutes.toFixed(1)} 分钟`;
    const hours = minutes / 60;
    return `${hours.toFixed(1)} 小时`;
  };

  const calcConsult = (s: Summary | undefined) => (s?.callCount || 0) + (s?.wechatCount || 0);

  /* -------------------- 渲染逻辑 -------------------- */

  if (!ip) {
    return (
      <div className="p-6">
        <p className="text-sm text-red-500">未找到 IP 参数。</p>
      </div>
    );
  }

  if (loading && !detail) {
    return (
      <div className="p-6">
        <p className="text-sm text-gray-400">正在加载客户详情...</p>
      </div>
    );
  }

  if (error && !detail) {
    return (
      <div className="p-6">
        <p className="text-sm text-red-500">{error}</p>
        <Link
          href="/admin/customer-radar"
          className="inline-flex items-center gap-1 mt-3 text-sm text-blue-600 hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          返回意向客户雷达
        </Link>
      </div>
    );
  }

  const summary = detail?.summary;

  return (
    <div className="p-6 max-w-6xl mx-auto">
      {/* 顶部返回 + 标题 */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-6">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/customer-radar"
            className="inline-flex items-center justify-center w-8 h-8 rounded-full border bg-white hover:bg-gray-50"
          >
            <ArrowLeft className="w-4 h-4 text-gray-600" />
          </Link>
          <div>
            <h1 className="text-xl md:text-2xl font-bold text-gray-900 flex items-center gap-2">
              <Radar className="w-6 h-6 text-emerald-500" />
              客户画像：{ip}
            </h1>
            <p className="text-xs md:text-sm text-gray-500 mt-1">
              根据最近 {daysFilter === "7" ? "7 天" : daysFilter === "30" ? "30 天" : "全部时间"}{" "}
              的行为记录，综合计算该客户的意向程度。
            </p>
          </div>
        </div>

        {/* 时间筛选 + AI 按钮 */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={daysFilter}
            onChange={(e) => setDaysFilter(e.target.value)}
            className="border rounded-md px-3 py-1 text-sm bg-white"
          >
            <option value="7">最近 7 天</option>
            <option value="30">最近 30 天</option>
            <option value="0">全部时间</option>
          </select>

          <button
            onClick={handleAskAI}
            disabled={aiLoading}
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-lg text-sm bg-black text-white hover:bg-gray-800 disabled:opacity-60"
          >
            <Sparkles className="w-4 h-4" />
            {aiLoading ? "AI 正在分析..." : "AI 生成客户分析"}
          </button>
        </div>
      </div>

      {/* 顶部四个关键指标卡片 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <SummaryCard
          label="总浏览 / 事件"
          value={`${summary?.viewCount ?? 0} / ${summary?.totalEvents ?? 0}`}
          desc="越多说明关注度越高"
        />
        <SummaryCard
          label="收藏 / 咨询"
          value={`${summary?.favCount ?? 0} / ${calcConsult(summary)}`}
          desc="收藏 + 电话/微信"
        />
        <SummaryCard
          label="停留总时长"
          value={formatSeconds(summary?.totalDuration || 0)}
          desc={`平均 ${formatSeconds(summary?.avgDuration || 0)}`}
        />
        <SummaryCard
          label="访问天数 / 产品数"
          value={`${summary?.visitDays ?? 0} / ${summary?.productCount ?? 0}`}
          desc="访问越分散，说明有持续关注"
        />
      </div>

      {/* 首访 / 末访时间 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        <div className="bg-white rounded-xl border shadow-sm p-4 text-sm text-gray-700">
          <p className="text-gray-500 text-xs mb-1">首次访问时间</p>
          <p className="font-semibold">
            {summary?.firstVisit ? formatDateTimeInShanghai(summary.firstVisit) : "-"}
          </p>
        </div>
        <div className="bg-white rounded-xl border shadow-sm p-4 text-sm text-gray-700">
          <p className="text-gray-500 text-xs mb-1">最近访问时间</p>
          <p className="font-semibold">
            {summary?.lastVisit ? formatDateTimeInShanghai(summary.lastVisit) : "-"}
          </p>
        </div>
      </div>

      {/* AI 客户分析卡片 */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white rounded-2xl border shadow-sm p-5 mb-8"
      >
        <h2 className="text-sm md:text-base font-semibold text-gray-800 mb-2 flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-indigo-500" />
          AI 客户画像与跟进建议
        </h2>
        {aiError && <p className="text-xs text-red-500 mb-2">{aiError}</p>}
        <div
          className={`p-3 rounded-lg text-xs md:text-sm leading-relaxed whitespace-pre-wrap ${
            aiText ? "bg-gray-50 text-gray-800" : "bg-gray-50 text-gray-500"
          }`}
        >
          {aiText ||
            (aiLoading
              ? "AI 正在根据该客户的行为记录进行分析..."
              : "点击上方按钮，让 AI 帮你判断这个客户值不值得追、怎么追。")}
        </div>
      </motion.div>

      {/* 产品访问排行榜 */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white rounded-2xl border shadow-sm mb-8"
      >
        <div className="px-4 py-3 border-b flex items-center justify-between">
          <h2 className="text-sm md:text-base font-semibold text-gray-800">
            热门产品偏好（按综合行为排序）
          </h2>
          <span className="text-xs text-gray-400">
            共 {detail?.productStats.length ?? 0} 个产品
          </span>
        </div>

        {detail && detail.productStats.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="min-w-full text-xs md:text-sm border-collapse">
              <thead>
                <tr className="bg-gray-50">
                  <th className="border px-2 py-2 text-left whitespace-nowrap">排名</th>
                  <th className="border px-2 py-2 text-left whitespace-nowrap">产品</th>
                  <th className="border px-2 py-2 text-right whitespace-nowrap">浏览</th>
                  <th className="border px-2 py-2 text-right whitespace-nowrap">收藏</th>
                  <th className="border px-2 py-2 text-right whitespace-nowrap">咨询（电+微）</th>
                  <th className="border px-2 py-2 text-right whitespace-nowrap">停留总时长</th>
                  <th className="border px-2 py-2 text-left whitespace-nowrap">最近访问</th>
                </tr>
              </thead>
              <tbody>
                {detail.productStats.map((p, idx) => (
                  <tr key={`${p.productId}-${idx}`} className="hover:bg-gray-50">
                    <td className="border px-2 py-2 text-center whitespace-nowrap">#{idx + 1}</td>
                    <td className="border px-2 py-2 whitespace-nowrap">
                      <div className="flex flex-col">
                        <span className="font-semibold text-gray-900">
                          {p.productName || `产品ID: ${p.productId ?? "-"}`}
                        </span>
                        {p.specification && (
                          <span className="text-gray-500 text-xs">{p.specification}</span>
                        )}
                      </div>
                    </td>
                    <td className="border px-2 py-2 text-right whitespace-nowrap">{p.views}</td>
                    <td className="border px-2 py-2 text-right whitespace-nowrap">{p.favorites}</td>
                    <td className="border px-2 py-2 text-right whitespace-nowrap">
                      {p.calls + p.wechats}
                    </td>
                    <td className="border px-2 py-2 text-right whitespace-nowrap">
                      {formatSeconds(p.totalDuration)}
                    </td>
                    <td className="border px-2 py-2 whitespace-nowrap">
                      {p.lastVisit ? formatDateTimeInShanghai(p.lastVisit) : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-4 py-3 text-xs text-gray-400">暂无产品访问记录。</p>
        )}
      </motion.div>

      {/* 行为轨迹时间线（简版表格） */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white rounded-2xl border shadow-sm mb-4"
      >
        <div className="px-4 py-3 border-b flex items-center justify-between">
          <h2 className="text-sm md:text-base font-semibold text-gray-800 flex items-center gap-2">
            <Clock className="w-4 h-4 text-gray-500" />
            行为轨迹（最近 100 条）
          </h2>
          <span className="text-xs text-gray-400">共 {detail?.logs.length ?? 0} 条记录</span>
        </div>

        {detail && detail.logs.length > 0 ? (
          <div className="overflow-x-auto max-h-[420px]">
            <table className="min-w-full text-xs md:text-sm border-collapse">
              <thead>
                <tr className="bg-gray-50">
                  <th className="border px-2 py-2 text-left whitespace-nowrap">时间</th>
                  <th className="border px-2 py-2 text-left whitespace-nowrap">行为</th>
                  <th className="border px-2 py-2 text-left whitespace-nowrap">页面</th>
                  <th className="border px-2 py-2 text-left whitespace-nowrap">产品</th>
                  <th className="border px-2 py-2 text-left whitespace-nowrap">详情</th>
                  <th className="border px-2 py-2 text-right whitespace-nowrap">停留秒数</th>
                </tr>
              </thead>
              <tbody>
                {detail.logs.slice(0, 100).map((l) => (
                  <tr key={l.id} className="hover:bg-gray-50">
                    <td className="border px-2 py-2 whitespace-nowrap">
                      {formatDateTimeInShanghai(l.createdAt)}
                    </td>
                    <td className="border px-2 py-2 whitespace-nowrap">{l.behavior || "-"}</td>
                    <td className="border px-2 py-2 whitespace-nowrap">{l.page || "-"}</td>
                    <td className="border px-2 py-2 whitespace-nowrap">
                      {l.productName || ""}
                      {l.specification ? `（${l.specification}）` : ""}
                    </td>
                    <td className="border px-2 py-2 max-w-[280px] truncate">{l.detail || "-"}</td>
                    <td className="border px-2 py-2 text-right whitespace-nowrap">
                      {l.duration ?? "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-4 py-3 text-xs text-gray-400">暂无行为记录。</p>
        )}
      </motion.div>

      {/* 底部一点小提示 */}
      <p className="text-[11px] text-gray-400 mt-2">
        提示：后续可以在这里接入「一键打标」或「加入外呼任务」，让 AI
        自动根据意向等级安排外呼与微信跟进。
      </p>
    </div>
  );
}

/* =======================================================================
   复用的小卡片组件
   ======================================================================= */

function SummaryCard({ label, value, desc }: { label: string; value: string; desc?: string }) {
  return (
    <div className="bg-white rounded-xl shadow-sm border p-4 flex flex-col justify-between">
      <div>
        <p className="text-xs text-gray-500">{label}</p>
        <p className="text-xl font-semibold text-gray-900 mt-1">{value}</p>
      </div>
      {desc && <p className="mt-2 text-[11px] text-gray-400">{desc}</p>}
    </div>
  );
}
