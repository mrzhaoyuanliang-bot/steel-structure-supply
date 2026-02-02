// src/app/(site)/favorites/page.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Heart, Trash2, Lock, Sparkles, ChevronRight, Download, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { connectWebSocket } from "@/lib/socket";
import { useRouter } from "next/navigation";
import { splitUnifiedKey } from "@/lib/pricing/unifiedSnapshot";
import { useSiteSettings } from "@/hooks/useSiteSettings";

interface FavoriteItem {
  id: number;
  productId: number;
  userId?: string;

  productName: string | null;
  slug?: string | null;
  productType?: string | null;

  // ✅ 后端 list 会返回 key（这是唯一依据）
  key?: string | null;

  // 旧字段：仅作为兜底展示，不再作为精准收藏判断依据
  specification: string | null;
  thickness: string | null;

  createdAt: string | null;

  warehouseName?: string | null;
  taxPrice?: number | null;
  netPrice?: number | null;
  updateTime?: string | null;

  isKey?: boolean; // 旧字段（可能不存在）
}

/** ✅ quotes 回查结果（/api/public/quotes POST {keys}） */
type QuoteByKey = {
  key: string;
  warehouseName?: string | null;
  factory?: string | null;

  spec?: string | null;
  thickness?: number | null;
  material?: string | null;

  priceTax?: number | null;
  priceNet?: number | null;

  updatedAt?: string | null;
};

function formatMoney(v?: number | null) {
  if (v === null || v === undefined) return "—";
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  return n.toLocaleString("zh-CN");
}

/** 钢铁行业取整规则：个位 <3 舍去；>=3 进到下一档 */
function steelRound(num: number): number {
  const integerPart = Math.floor(num);
  const unitDigit = integerPart % 10;
  const tenPart = Math.floor(integerPart / 10) * 10;
  return unitDigit < 3 ? tenPart : tenPart + 10;
}

function toRoundedPrice(v?: number | null) {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return steelRound(n);
}

/**
 * ✅ 从收藏 key 里解析 spec/thickness/material（和详情页 buildRowKeyLocal 对齐）
 * key 格式：P|{productType}|{specNorm}|T:{thickness}|M:{MATERIAL}|W:{warehouse?}
 */
function parseFavoriteKey(k?: string | null) {
  const key = String(k || "").trim();
  if (!key) return null;
  try {
    const meta = splitUnifiedKey(key);
    return {
      productType: meta.productType || null,
      spec: meta.spec || null,
      thickness: meta.thickness || null,
      material: meta.material || null,
    };
  } catch {
    return null;
  }
}

/** ✅ 右侧骨架：更高级的 shimmer + 真实卡片结构感 */
function PreviewSkeletonList({ rows = 2 }: { rows?: number }) {
  const items = useMemo(() => Array.from({ length: rows }), [rows]);

  return (
    <div className="flex-1 min-h-0 p-5">
      <div className="space-y-4">
        {items.map((_, i) => (
          <div
            key={i}
            className="rounded-2xl border border-gray-200 bg-white shadow-sm overflow-hidden"
          >
            <div className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="skeleton-shimmer h-4 w-44 rounded-full" />
                  <div className="mt-3 skeleton-shimmer h-3 w-28 rounded-full" />
                </div>
                <div className="skeleton-shimmer h-9 w-9 rounded-xl" />
              </div>

              <div className="mt-4 grid grid-cols-3 gap-3">
                <div className="skeleton-shimmer h-9 rounded-xl" />
                <div className="skeleton-shimmer h-9 rounded-xl" />
                <div className="skeleton-shimmer h-9 rounded-xl" />
              </div>

              <div className="mt-4 space-y-2">
                <div className="skeleton-shimmer h-3 w-[85%] rounded-full" />
                <div className="skeleton-shimmer h-3 w-[70%] rounded-full" />
              </div>
            </div>

            <div className="border-t bg-gray-50/60 px-4 py-3 flex items-center justify-between">
              <div className="skeleton-shimmer h-3 w-28 rounded-full" />
              <div className="skeleton-shimmer h-3 w-16 rounded-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** 未登录门禁页（高级版）：左右等高，不拉长左侧 */
function NeedLoginGate() {
  const router = useRouter();

  const goLogin = () => {
    const next =
      typeof window !== "undefined"
        ? `${window.location.pathname}${window.location.search || ""}`
        : "/favorites";
    router.push(`/login?next=${encodeURIComponent(next)}`);
  };

  return (
    <main className="min-h-[70vh] bg-white">
      <div className="gxt-container py-12">
        <div className="grid lg:grid-cols-2 gap-6 items-stretch">
          <div className="rounded-3xl border border-gray-200 bg-white shadow-sm p-8 flex flex-col">
            <div className="inline-flex items-center gap-2 rounded-full bg-gray-900 px-3 py-1.5 text-[12px] font-semibold text-white w-fit">
              <Lock size={14} />
              登录后解锁&ldquo;我的收藏&rdquo;
            </div>

            <h1 className="mt-4 text-3xl md:text-4xl font-extrabold text-gray-900 tracking-tight">
              收藏常用规格，下次查价更快
            </h1>

            <p className="mt-3 text-sm md:text-base text-gray-600 leading-relaxed max-w-[36rem]">
              登录后可查看不含税价、收藏常用规格，并在价格更新时第一时间看到变化。
            </p>

            <div className="mt-6 grid sm:grid-cols-3 gap-3">
              <div className="rounded-2xl border border-gray-200 bg-white p-4">
                <div className="w-10 h-10 rounded-2xl bg-yellow-50 flex items-center justify-center text-yellow-700">
                  <Lock size={18} />
                </div>
                <div className="mt-3 font-bold text-gray-900">不含税价格</div>
                <div className="mt-1 text-sm text-gray-600">含税 / 不含税一键对比</div>
              </div>

              <div className="rounded-2xl border border-gray-200 bg-white p-4">
                <div className="w-10 h-10 rounded-2xl bg-blue-50 flex items-center justify-center text-blue-700">
                  <Sparkles size={18} />
                </div>
                <div className="mt-3 font-bold text-gray-900">价格更新提醒</div>
                <div className="mt-1 text-sm text-gray-600">收藏规格有变化更好跟</div>
              </div>

              <div className="rounded-2xl border border-gray-200 bg-white p-4">
                <div className="w-10 h-10 rounded-2xl bg-emerald-50 flex items-center justify-center text-emerald-700">
                  <Heart size={18} />
                </div>
                <div className="mt-3 font-bold text-gray-900">更完整报价</div>
                <div className="mt-1 text-sm text-gray-600">便于复购/对账/对比</div>
              </div>
            </div>

            <div className="mt-8 flex flex-wrap gap-3">
              <Button
                onClick={goLogin}
                className="rounded-2xl px-6 h-11 bg-yellow-400 text-black font-extrabold hover:bg-yellow-300"
              >
                去登录 <ChevronRight className="ml-1" size={18} />
              </Button>

              <Button
                variant="outline"
                onClick={() => router.push("/products")}
                className="rounded-2xl px-6 h-11 font-bold"
              >
                先逛产品中心
              </Button>
            </div>

            <div className="mt-6 text-xs text-gray-500">
              提示：登录后可查看不含税价，并保存常用规格，方便下次快速查价。
            </div>
          </div>

          <div className="rounded-3xl border border-gray-200 bg-white shadow-sm overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b bg-gray-50/60">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-base font-extrabold text-gray-900">收藏列表预览</div>
                  <div className="mt-1 text-xs text-gray-500">登录后展示你的收藏与最新报价</div>
                </div>

                <div className="inline-flex items-center gap-2 text-xs font-semibold text-gray-700">
                  <Sparkles size={14} />
                  Preview
                </div>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto">
              <PreviewSkeletonList rows={2} />
            </div>

            <div className="px-6 py-3 border-t bg-white">
              <div className="text-[11px] text-gray-500">
                说明：此处为&quot;解锁后界面预览&quot;，实际数据以登录后为准。
              </div>
            </div>
          </div>
        </div>
      </div>

      <style jsx global>{`
        .skeleton-shimmer {
          position: relative;
          background: linear-gradient(
            90deg,
            rgba(229, 231, 235, 0.55) 0%,
            rgba(243, 244, 246, 0.9) 50%,
            rgba(229, 231, 235, 0.55) 100%
          );
          background-size: 200% 100%;
          animation: shimmer 1.35s ease-in-out infinite;
        }
        @keyframes shimmer {
          0% {
            background-position: 200% 0;
          }
          100% {
            background-position: -200% 0;
          }
        }
      `}</style>
    </main>
  );
}

export default function FavoritesPage() {
  const router = useRouter();
  const { settings } = useSiteSettings();

  const companyName =
    settings?.company_name || settings?.site_name || "天津市钢信通商贸有限公司";
  const companyNameEn =
    settings?.company_name_en ||
    settings?.site_name_en ||
    "Tianjin Steel Xintong Trading Co., Ltd.";

  const [favorites, setFavorites] = useState<FavoriteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [priceUpdated, setPriceUpdated] = useState(false);
  const [needLogin, setNeedLogin] = useState(false);
  const [activeTab, setActiveTab] = useState<"list" | "quote">("list");

  const [quoteByKey, setQuoteByKey] = useState<Record<string, QuoteByKey>>({});

  const fetchFavorites = async () => {
    try {
      setLoading(true);
      setNeedLogin(false);

      const res = await fetch("/api/favorites/list", { cache: "no-store" });

      if (res.status === 401) {
        setFavorites([]);
        setNeedLogin(true);
        setQuoteByKey({});
        return;
      }

      const json = await res.json().catch(() => ({}));

      const arr =
        (Array.isArray(json?.data) && json.data) ||
        (Array.isArray(json?.favorites) && json.favorites) ||
        (Array.isArray(json?.rows) && json.rows) ||
        [];

      if (json?.ok && Array.isArray(arr)) setFavorites(arr as FavoriteItem[]);
      else setFavorites([]);
    } catch (err) {
      console.error("❌ 获取收藏失败:", err);
      setFavorites([]);
      setQuoteByKey({});
    } finally {
      setLoading(false);
    }
  };

  // ✅ 批量回查最新报价：POST /api/public/quotes { keys }
  const fetchQuotesByKeys = async (keys: string[]) => {
    try {
      const list = (keys || []).map((k) => String(k || "").trim()).filter(Boolean);
      if (!list.length) {
        setQuoteByKey({});
        return;
      }

      const res = await fetch("/api/public/quotes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ keys: list }),
      });

      const json = await res.json().catch(() => ({}));

      const m =
        (json?.map && typeof json.map === "object" ? json.map : null) ||
        (json?.data && typeof json.data === "object" ? json.data : null) ||
        null;

      if (json?.ok && m) setQuoteByKey(m as Record<string, QuoteByKey>);
      else setQuoteByKey({});
    } catch (e) {
      console.warn("⚠️ 回查收藏报价失败（不会阻塞页面）：", e);
      setQuoteByKey({});
    }
  };

  // ✅ 删除：只用 key（和收藏逻辑一致）
  const removeFavorite = async (productId: number, key?: string | null) => {
    try {
      const k = String(key || "").trim();
      if (!k) return;

      const res = await fetch("/api/favorites/toggle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId, key: k }),
      });

      if (res.status === 401) {
        setNeedLogin(true);
        return;
      }

      const result = await res.json().catch(() => ({}));
      if (result?.ok) {
        setFavorites((prev) => prev.filter((f) => String(f.key || "") !== k));
        setQuoteByKey((prev) => {
          const n = { ...prev };
          delete n[k];
          return n;
        });
      }
    } catch (err) {
      console.error("❌ 取消收藏失败:", err);
    }
  };

  const goToDetail = (item: FavoriteItem) => {
    const href = item.slug ? `/products/${item.slug}` : `/products/p-${item.productId}`;
    router.push(href);
  };

  // ✅ 生成真正的PDF报价单 - 使用HTML转PDF避免中文乱码
  const exportToPDF = async () => {
    if (favorites.length === 0) return;

    try {
      // 创建HTML内容
      const date = new Date().toLocaleDateString("zh-CN");
      const time = new Date().toLocaleTimeString("zh-CN");

      let html = `
<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>钢信通报价单</title>
    <style>
        body {
            font-family: "Microsoft YaHei", "SimHei", Arial, sans-serif;
            margin: 20px;
            padding: 20px;
            background: white;
            color: #333;
            font-size: 12px;
        }
        .header {
            text-align: center;
            margin-bottom: 30px;
            border-bottom: 2px solid #333;
            padding-bottom: 20px;
        }
        .company-name {
            font-size: 24px;
            font-weight: bold;
            margin-bottom: 10px;
        }
        .company-name-en {
            font-size: 16px;
            margin-bottom: 10px;
            color: #666;
        }
        .quote-info {
            font-size: 14px;
            color: #666;
            margin-bottom: 5px;
        }
        table {
            width: 100%;
            border-collapse: collapse;
            margin: 20px 0;
            font-size: 10px;
        }
        th, td {
            border: 1px solid #000;
            padding: 6px 4px;
            text-align: left;
            vertical-align: middle;
        }
        th {
            background-color: #424242;
            color: white;
            font-weight: bold;
            text-align: center;
        }
        .text-center {
            text-align: center;
        }
        .text-right {
            text-align: right;
        }
        .price-tax {
            color: #e53e3e;
            font-weight: bold;
        }
        .price-net {
            color: #333;
            font-weight: bold;
        }
        .footer {
            margin-top: 30px;
            padding-top: 20px;
            border-top: 1px solid #ddd;
            font-size: 11px;
            color: #666;
            text-align: center;
        }
        @media print {
            body { margin: 10px; padding: 10px; font-size: 10px; }
            table { font-size: 8px; }
            th, td { padding: 4px 2px; }
        }
    </style>
</head>
<body>
    <div class="header">
        <div class="company-name">${companyName} 报价单</div>
        <div class="company-name-en">${companyNameEn}</div>
        <div class="quote-info">生成时间：${date} ${time}</div>
        <div class="quote-info">报价项目：${favorites.length} 项</div>
    </div>
    
    <table>
        <thead>
            <tr>
                <th>序号</th>
                <th>产品名称</th>
                <th>规格</th>
                <th>厚度</th>
                <th>材质</th>
                <th>仓库</th>
                <th>含税价</th>
                <th>不含税价</th>
            </tr>
        </thead>
        <tbody>`;

      // 添加表格数据
      favorites.forEach((item, index) => {
        const key = String(item.key || "").trim();
        const q = key ? quoteByKey[key] : null;
        const parsedKey = parseFavoriteKey(key);

        const showSpec =
          (q?.spec ? String(q.spec) : null) ||
          parsedKey?.spec ||
          (item.specification ? String(item.specification) : null);

        const showThick =
          (q?.thickness != null ? String(q.thickness) : null) ||
          parsedKey?.thickness ||
          (item.thickness ? String(item.thickness) : null);

        const showMaterial = q?.material || parsedKey?.material || null;

        const whRaw = String(q?.warehouseName ?? item.warehouseName ?? "").trim();
        const showWh = whRaw ? whRaw : "—";

        const tax = q?.priceTax ?? item.taxPrice ?? null;
        const net = q?.priceNet ?? item.netPrice ?? null;
        const taxRounded = toRoundedPrice(tax);
        const netRounded = toRoundedPrice(net);

        html += `
            <tr>
                <td class="text-center">${index + 1}</td>
                <td>${item.productName ?? "未命名产品"}</td>
                <td>${showSpec || "-"}</td>
                <td>${showThick || "-"}</td>
                <td>${showMaterial || "-"}</td>
                <td>${showWh}</td>
                <td class="text-right price-tax">${
                  taxRounded != null ? formatMoney(taxRounded) + " 元/吨" : "-"
                }</td>
                <td class="text-right price-net">${
                  netRounded != null ? formatMoney(netRounded) + " 元/吨" : "-"
                }</td>
            </tr>`;
      });

      html += `
        </tbody>
    </table>
    
    <div class="footer">
        <div><strong>注：此报价单仅供参考，实际价格以成交时为准。</strong></div>
        <div style="margin-top: 10px;"><strong>${companyName}</strong></div>
        <div>专业钢材供应商</div>
        <div style="margin-top: 10px;">生成时间：${date} ${time}</div>
    </div>
</body>
</html>`;

      // 创建隐藏的iframe来生成PDF
      const iframe = document.createElement("iframe");
      iframe.style.position = "fixed";
      iframe.style.right = "0";
      iframe.style.bottom = "0";
      iframe.style.width = "0";
      iframe.style.height = "0";
      iframe.style.border = "none";
      document.body.appendChild(iframe);

      const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!iframeDoc) {
        document.body.removeChild(iframe);
        alert("导出失败，请重试");
        return;
      }

      iframeDoc.open();
      iframeDoc.write(html);
      iframeDoc.close();

      // 等待内容加载完成后触发打印
      setTimeout(() => {
        iframe.contentWindow?.print();
        // 打印完成后移除iframe
        setTimeout(() => {
          document.body.removeChild(iframe);
        }, 1000);
      }, 500);
    } catch (error) {
      console.error("导出PDF失败:", error);
      alert("导出失败，请重试");
    }
  };

  // ✅ 生成报价单表格HTML并复制到剪贴板
  const copyQuoteToClipboard = async () => {
    if (favorites.length === 0) return;

    try {
      const html = generateQuoteHTML();

      // 创建临时元素来复制HTML
      const tempDiv = document.createElement("div");
      tempDiv.innerHTML = html;
      tempDiv.style.position = "absolute";
      tempDiv.style.left = "-9999px";
      document.body.appendChild(tempDiv);

      // 选中内容
      const range = document.createRange();
      range.selectNodeContents(tempDiv);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);

      // 复制到剪贴板
      const successful = document.execCommand("copy");

      // 清理临时元素
      document.body.removeChild(tempDiv);

      if (successful) {
        alert("报价单已复制到剪贴板，可以在其他地方粘贴");
      } else {
        alert("复制失败，请手动选择内容复制");
      }
    } catch (error) {
      console.error("复制失败:", error);
      alert("复制失败，请重试");
    }
  };

  // ✅ 生成报价单HTML
  const generateQuoteHTML = () => {
    const date = new Date().toLocaleDateString("zh-CN");
    const time = new Date().toLocaleTimeString("zh-CN");

    let html = `
<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>钢信通报价单</title>
    <style>
        body {
            font-family: "Microsoft YaHei", "PingFang SC", sans-serif;
            margin: 20px;
            padding: 20px;
            background: white;
            color: #333;
        }
        .header {
            text-align: center;
            margin-bottom: 30px;
            border-bottom: 2px solid #333;
            padding-bottom: 20px;
        }
        .company-name {
            font-size: 24px;
            font-weight: bold;
            margin-bottom: 10px;
        }
        .quote-info {
            font-size: 14px;
            color: #666;
            margin-bottom: 5px;
        }
        table {
            width: 100%;
            border-collapse: collapse;
            margin: 20px 0;
        }
        th, td {
            border: 1px solid #ddd;
            padding: 12px 8px;
            text-align: left;
        }
        th {
            background-color: #f5f5f5;
            font-weight: bold;
            text-align: center;
        }
        .text-center {
            text-align: center;
        }
        .text-right {
            text-align: right;
        }
        .price-tax {
            color: #e53e3e;
            font-weight: bold;
        }
        .price-net {
            color: #333;
            font-weight: bold;
        }
        .footer {
            margin-top: 30px;
            padding-top: 20px;
            border-top: 1px solid #ddd;
            font-size: 12px;
            color: #666;
        }
        @media print {
            body { margin: 0; padding: 10px; }
            .no-print { display: none; }
        }
    </style>
</head>
<body>
    <div class="header">
        <div class="company-name">${companyName} 报价单</div>
        <div class="quote-info">生成时间：${date} ${time}</div>
        <div class="quote-info">报价项目：${favorites.length} 项</div>
    </div>
    
    <table>
        <thead>
            <tr>
                <th>序号</th>
                <th>产品名称</th>
                <th>规格</th>
                <th>厚度</th>
                <th>材质</th>
                <th>仓库</th>
                <th>含税价</th>
                <th>不含税价</th>
            </tr>
        </thead>
        <tbody>
    `;

    favorites.forEach((item, index) => {
      const key = String(item.key || "").trim();
      const q = key ? quoteByKey[key] : null;
      const parsedKey = parseFavoriteKey(key);

      const showSpec =
        (q?.spec ? String(q.spec) : null) ||
        parsedKey?.spec ||
        (item.specification ? String(item.specification) : null);

      const showThick =
        (q?.thickness != null ? String(q.thickness) : null) ||
        parsedKey?.thickness ||
        (item.thickness ? String(item.thickness) : null);

      const showMaterial = q?.material || parsedKey?.material || null;

      const whRaw = String(q?.warehouseName ?? item.warehouseName ?? "").trim();
      const showWh = whRaw ? whRaw : "—";

      const tax = q?.priceTax ?? item.taxPrice ?? null;
      const net = q?.priceNet ?? item.netPrice ?? null;
      const taxRounded = toRoundedPrice(tax);
      const netRounded = toRoundedPrice(net);

      html += `
            <tr>
                <td class="text-center">${index + 1}</td>
                <td>${item.productName ?? "未命名产品"}</td>
                <td>${showSpec || "-"}</td>
                <td>${showThick || "-"}</td>
                <td>${showMaterial || "-"}</td>
                <td>${showWh}</td>
                <td class="text-right price-tax">${
                  taxRounded != null ? formatMoney(taxRounded) + " 元/吨" : "-"
                }</td>
                <td class="text-right price-net">${
                  netRounded != null ? formatMoney(netRounded) + " 元/吨" : "-"
                }</td>
            </tr>
      `;
    });

    html += `
        </tbody>
    </table>
    
    <div class="footer">
        <div>注：此报价单仅供参考，实际价格以成交时为准。</div>
        <div>钢信通 · 专业钢材供应商</div>
        <div style="margin-top: 10px;">生成时间：${date} ${time}</div>
    </div>
</body>
</html>
    `;

    return html;
  };

  useEffect(() => {
    fetchFavorites();
  }, []);

  // ✅ 收藏列表变化后：回查最新报价
  useEffect(() => {
    if (needLogin) return;
    const keys = favorites.map((x) => String(x?.key || "").trim()).filter(Boolean);
    fetchQuotesByKeys(keys);
  }, [favorites, needLogin]);

  useEffect(() => {
    if (needLogin) return;

    const ws = connectWebSocket((msg: unknown) => {
      const payload = msg && typeof msg === "object" ? (msg as Record<string, unknown>) : null;
      if (payload?.type === "price_update") {
        setPriceUpdated(true);
        fetchFavorites();
        setTimeout(() => setPriceUpdated(false), 3000);
      }
    });
    return () => ws && ws.close();
  }, [needLogin]);

  useEffect(() => {
    localStorage.setItem("hasNewPrice", "false");
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] text-gray-500 text-lg">
        正在加载收藏列表...
      </div>
    );
  }

  if (needLogin) return <NeedLoginGate />;

  if (!favorites.length) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-gray-500">
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 120 }}
        >
          <Heart className="w-12 h-12 mb-3 text-red-500 fill-red-500 animate-pulse" />
        </motion.div>
        <p className="text-gray-600 mt-1">还没有收藏任何产品</p>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 relative pb-24 lg:pb-10">
      <div className="bg-white py-6 px-4 md:px-10 border-b border-gray-100">
        <div className="gxt-container">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h1 className="text-2xl md:text-3xl font-extrabold text-gray-900 tracking-tight">
              我的收藏
            </h1>
            <div className="text-sm md:text-base text-gray-600 bg-gray-100 rounded-full px-4 py-1.5">
              共 <span className="font-extrabold text-gray-900">{favorites.length}</span> 条
            </div>
          </div>

          <div className="lg:hidden">
            <div className="flex bg-gray-100 rounded-2xl p-1.5 gap-2">
              <button
                onClick={() => setActiveTab("list")}
                className={`flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl font-semibold text-sm md:text-base transition-all duration-300 ${
                  activeTab === "list"
                    ? "bg-white text-gray-900 shadow"
                    : "text-gray-600 hover:bg-white/70"
                }`}
              >
                <Heart className="w-5 h-5" />
                收藏列表
              </button>
              <button
                onClick={() => setActiveTab("quote")}
                className={`flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl font-semibold text-sm md:text-base transition-all duration-300 ${
                  activeTab === "quote"
                    ? "bg-white text-gray-900 shadow"
                    : "text-gray-600 hover:bg-white/70"
                }`}
              >
                <Download className="w-5 h-5" />
                报价单
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="gxt-container py-6 px-4 md:px-10">
        <AnimatePresence>
          {priceUpdated && (
            <motion.div
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.35 }}
              className="fixed top-20 left-0 right-0 mx-auto max-w-lg bg-green-500 text-white text-center py-3 px-4 shadow-lg rounded-2xl z-50"
            >
              📈 收藏产品价格已更新！
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex flex-col lg:flex-row gap-6">
          <div
            className={`w-full lg:w-1/2 bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden flex flex-col max-h-[calc(100vh-280px)] lg:max-h-[calc(100vh-220px)] ${activeTab === "quote" ? "hidden lg:flex" : "flex"}`}
          >
            <div className="hidden lg:block px-5 py-4 border-b border-gray-200 bg-gray-50">
              <h2 className="text-lg font-semibold text-gray-900">收藏列表</h2>
              <p className="text-sm text-gray-500 mt-1">点击查看详情</p>
            </div>

            <div className="flex-1 overflow-y-auto">
              <div className="divide-y divide-gray-100">
                {favorites.map((item, index) => {
                  const key = String(item.key || "").trim();
                  const q = key ? quoteByKey[key] : null;
                  const parsedKey = parseFavoriteKey(key);

                  // 展示规格：优先 quotes，其次 key 解析，最后才用 list 字段
                  const showSpec =
                    (q?.spec ? String(q.spec) : null) ||
                    parsedKey?.spec ||
                    (item.specification ? String(item.specification) : null);

                  // 展示厚度：优先 quotes.thickness，其次 key 解析，最后 list.thickness
                  const showThick =
                    (q?.thickness != null ? String(q.thickness) : null) ||
                    parsedKey?.thickness ||
                    (item.thickness ? String(item.thickness) : null);

                  // 展示材质：优先 quotes，其次 key 解析
                  const showMaterial = q?.material || parsedKey?.material || null;

                  // ✅ 价格：优先 quotes 回查结果
                  const tax = q?.priceTax ?? item.taxPrice ?? null;
                  const net = q?.priceNet ?? item.netPrice ?? null;
                  const taxRounded = toRoundedPrice(tax);
                  const netRounded = toRoundedPrice(net);

                  // ✅ 仓库名：优先 quotes 回查结果，其次 list 返回
                  const whRaw = String(q?.warehouseName ?? item.warehouseName ?? "").trim();
                  const showWh = whRaw ? whRaw : "—";

                  return (
                    <div
                      key={key || `${item.productId}-${index}`}
                      className="px-5 py-4 hover:bg-gray-50 transition cursor-pointer"
                      onClick={() => goToDetail(item)}
                    >
                      <div className="flex items-center justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 mb-2">
                            <h3 className="font-semibold text-gray-900 truncate">
                              {item.productName ?? "未命名产品"}
                            </h3>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                removeFavorite(item.productId, item.key);
                              }}
                              className="text-red-500 hover:text-red-600 shrink-0"
                              title="取消收藏"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="flex flex-wrap gap-2 text-sm mb-2">
                            <span className="inline-flex items-center px-2 py-1 rounded bg-gray-100 text-gray-700">
                              规格: {showSpec || "-"}
                            </span>
                            {showThick && (
                              <span className="inline-flex items-center px-2 py-1 rounded bg-blue-50 text-blue-700">
                                厚度: {showThick}
                              </span>
                            )}
                            {showMaterial && (
                              <span className="inline-flex items-center px-2 py-1 rounded bg-green-50 text-green-700">
                                材质: {showMaterial}
                              </span>
                            )}
                            <span className="inline-flex items-center px-2 py-1 rounded bg-purple-50 text-purple-700">
                              仓库: {showWh}
                            </span>
                          </div>

                          <div className="flex gap-4 text-sm">
                            {taxRounded != null && (
                              <div>
                                <span className="text-gray-500">含税价: </span>
                                <span className="font-semibold text-green-600">
                                  {formatMoney(taxRounded)} 元/吨
                                </span>
                              </div>
                            )}
                            {netRounded != null && (
                              <div>
                                <span className="text-gray-500">不含税: </span>
                                <span className="font-semibold text-gray-900">
                                  {formatMoney(netRounded)} 元/吨
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 右侧：报价单 */}
          <div
            className={`w-full lg:w-1/2 bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden flex flex-col max-h-[calc(100vh-280px)] lg:max-h-[calc(100vh-220px)] ${activeTab === "list" ? "hidden lg:flex" : "flex"}`}
          >
            <div className="px-5 py-4 border-b border-gray-200 bg-gray-50">
              <h2 className="text-lg font-semibold text-gray-900">报价单</h2>
              <p className="text-sm text-gray-500 mt-1">基于收藏生成的报价单</p>
            </div>

            <div className="flex-1 overflow-y-auto">
              <div className="p-5">
                <div className="lg:hidden space-y-3">
                  {favorites.map((item, index) => {
                    const key = String(item.key || "").trim();
                    const q = key ? quoteByKey[key] : null;
                    const parsedKey = parseFavoriteKey(key);

                    const showSpec =
                      (q?.spec ? String(q.spec) : null) ||
                      parsedKey?.spec ||
                      (item.specification ? String(item.specification) : null);

                    const showThick =
                      (q?.thickness != null ? String(q.thickness) : null) ||
                      parsedKey?.thickness ||
                      (item.thickness ? String(item.thickness) : null);

                    const showMaterial = q?.material || parsedKey?.material || null;

                    const tax = q?.priceTax ?? item.taxPrice ?? null;
                    const net = q?.priceNet ?? item.netPrice ?? null;
                    const taxRounded = toRoundedPrice(tax);
                    const netRounded = toRoundedPrice(net);

                    const whRaw = String(q?.warehouseName ?? item.warehouseName ?? "").trim();
                    const showWh = whRaw ? whRaw : "—";

                    return (
                      <div
                        key={key || `${item.productId}-${index}`}
                        className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-sm font-extrabold text-gray-900 truncate">
                              {item.productName ?? "未命名产品"}
                            </div>
                            <div className="mt-2 flex flex-wrap gap-2">
                              <span className="inline-flex items-center bg-gray-100 text-gray-800 px-2.5 py-1 rounded-full text-xs font-bold">
                                规格 {showSpec || "-"}
                              </span>
                              <span className="inline-flex items-center bg-blue-50 text-blue-700 px-2.5 py-1 rounded-full text-xs font-bold">
                                厚 {showThick || "-"}
                              </span>
                              <span className="inline-flex items-center bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-full text-xs font-bold">
                                材质 {showMaterial || "-"}
                              </span>
                            </div>
                          </div>
                          <div className="shrink-0 rounded-full bg-gray-900 text-white text-[11px] font-bold px-2.5 py-1">
                            #{index + 1}
                          </div>
                        </div>

                        <div className="mt-3 flex items-center justify-between">
                          <div className="text-[11px] text-gray-500">仓库</div>
                          <div className="text-sm font-semibold text-gray-800">{showWh}</div>
                        </div>

                        <div className="mt-3 grid grid-cols-2 gap-2">
                          <div className="rounded-xl bg-red-50 px-3 py-2">
                            <div className="text-[11px] text-red-600">含税价</div>
                            <div className="text-sm font-extrabold text-red-700 tabular-nums">
                              {taxRounded != null ? `${formatMoney(taxRounded)} 元/吨` : "-"}
                            </div>
                          </div>
                          <div className="rounded-xl bg-gray-100 px-3 py-2">
                            <div className="text-[11px] text-gray-600">不含税价</div>
                            <div className="text-sm font-extrabold text-gray-900 tabular-nums">
                              {netRounded != null ? `${formatMoney(netRounded)} 元/吨` : "-"}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="hidden lg:block overflow-x-auto">
                  <table className="w-full min-w-[860px] text-sm">
                    <thead className="bg-gray-50 border-b border-gray-200">
                      <tr>
                        <th className="px-3 py-3 text-left font-semibold text-gray-900 whitespace-nowrap">
                          序号
                        </th>
                        <th className="px-3 py-3 text-left font-semibold text-gray-900 whitespace-nowrap">
                          产品名称
                        </th>
                        <th className="px-3 py-3 text-left font-semibold text-gray-900 whitespace-nowrap">
                          规格
                        </th>
                        <th className="px-3 py-3 text-left font-semibold text-gray-900 whitespace-nowrap">
                          厚度
                        </th>
                        <th className="px-3 py-3 text-left font-semibold text-gray-900 whitespace-nowrap">
                          材质
                        </th>
                        <th className="px-3 py-3 text-left font-semibold text-gray-900 whitespace-nowrap">
                          仓库
                        </th>
                        <th className="px-3 py-3 text-right font-semibold text-gray-900 whitespace-nowrap">
                          含税价
                        </th>
                        <th className="px-3 py-3 text-right font-semibold text-gray-900 whitespace-nowrap">
                          不含税价
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {favorites.map((item, index) => {
                        const key = String(item.key || "").trim();
                        const q = key ? quoteByKey[key] : null;
                        const parsedKey = parseFavoriteKey(key);

                        const showSpec =
                          (q?.spec ? String(q.spec) : null) ||
                          parsedKey?.spec ||
                          (item.specification ? String(item.specification) : null);

                        const showThick =
                          (q?.thickness != null ? String(q.thickness) : null) ||
                          parsedKey?.thickness ||
                          (item.thickness ? String(item.thickness) : null);

                        const showMaterial = q?.material || parsedKey?.material || null;

                        const tax = q?.priceTax ?? item.taxPrice ?? null;
                        const net = q?.priceNet ?? item.netPrice ?? null;
                        const taxRounded = toRoundedPrice(tax);
                        const netRounded = toRoundedPrice(net);

                        const whRaw = String(q?.warehouseName ?? item.warehouseName ?? "").trim();
                        const showWh = whRaw ? whRaw : "—";

                        return (
                          <tr key={key || `${item.productId}-${index}`} className="hover:bg-gray-50">
                            <td className="px-3 py-3 text-gray-600 whitespace-nowrap">
                              {index + 1}
                            </td>
                            <td className="px-3 py-3 text-gray-900 font-medium whitespace-nowrap">
                              {item.productName ?? "未命名产品"}
                            </td>
                            <td className="px-3 py-3 text-gray-700 whitespace-nowrap">
                              {showSpec || "-"}
                            </td>
                            <td className="px-3 py-3 text-gray-700 whitespace-nowrap">
                              {showThick || "-"}
                            </td>
                            <td className="px-3 py-3 text-gray-700 whitespace-nowrap">
                              {showMaterial || "-"}
                            </td>
                            <td className="px-3 py-3 text-gray-700 whitespace-nowrap">
                              {showWh}
                            </td>
                            <td className="px-3 py-3 text-right text-green-600 font-semibold whitespace-nowrap">
                              {taxRounded != null ? `${formatMoney(taxRounded)} 元/吨` : "-"}
                            </td>
                            <td className="px-3 py-3 text-right text-gray-900 font-semibold whitespace-nowrap">
                              {netRounded != null ? `${formatMoney(netRounded)} 元/吨` : "-"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

              </div>
            </div>
            {favorites.length > 0 && (
              <div className="border-t border-gray-200 bg-white px-5 py-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="text-sm text-gray-500">共 {favorites.length} 项产品</div>
                  <div className="flex gap-2 sm:gap-3">
                    <button
                      onClick={exportToPDF}
                      className="flex-1 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition text-sm font-medium flex items-center justify-center gap-2 sm:flex-none sm:px-4"
                    >
                      <Download size={16} />
                      导出报价单
                    </button>
                    <button
                      onClick={copyQuoteToClipboard}
                      className="flex-1 px-3 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition text-sm font-medium flex items-center justify-center gap-2 sm:flex-none sm:px-4"
                    >
                      <Copy size={16} />
                      复制报价单
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
