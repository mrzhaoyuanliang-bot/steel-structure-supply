"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronRight, Copy, Download, Heart, Lock, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useSiteSettings } from "@/hooks/useSiteSettings";
import { splitUnifiedKey } from "@/lib/pricing/unifiedSnapshot";
import { connectWebSocket } from "@/lib/socket";

interface FavoriteItem {
  id: number;
  productId: number;
  userId?: string;
  productName: string | null;
  slug?: string | null;
  productType?: string | null;
  key?: string | null;
  specification: string | null;
  thickness: string | null;
  createdAt: string | null;
  warehouseName?: string | null;
  taxPrice?: number | null;
  netPrice?: number | null;
  updateTime?: string | null;
}

type QuoteByKey = {
  key: string;
  warehouseName?: string | null;
  factory?: string | null;
  spec?: string | null;
  thickness?: number | null;
  material?: string | null;
  priceTax?: number | null;
  priceNet?: number | null;
  weightPerPiece?: number | null;
  weightPerMeter?: number | null;
  pieceLengthM?: number | null;
  updatedAt?: string | null;
};

type RowDraft = {
  pieces: string;
  tons: string;
};

type DisplayRow = {
  index: number;
  item: FavoriteItem;
  key: string;
  warehouseName: string;
  productName: string;
  spec: string;
  thickness: string;
  material: string;
  taxPrice: number | null;
  netPrice: number | null;
  pieces: string;
  tonsInput: string;
  totalWeightTons: number | null;
  totalTaxAmount: number | null;
};

const DRAFT_STORAGE_KEY = "gxt:favorites:purchase-draft:v1";

function formatMoney(v?: number | null) {
  if (v === null || v === undefined) return "—";
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  return n.toLocaleString("zh-CN", { maximumFractionDigits: 2 });
}

function formatPlain(v?: number | null, digits = 3) {
  if (v === null || v === undefined) return "";
  const n = Number(v);
  if (!Number.isFinite(n)) return "";
  return n.toLocaleString("zh-CN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  });
}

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

function toPositiveNumber(raw: string): number | null {
  const cleaned = String(raw || "").trim();
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function escapeHtml(raw: string) {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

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
              登录后解锁“我的收藏”
            </div>

            <h1 className="mt-4 text-3xl md:text-4xl font-extrabold text-gray-900 tracking-tight">
              收藏常用规格，下次查价更快
            </h1>

            <p className="mt-3 text-sm md:text-base text-gray-600 leading-relaxed max-w-[36rem]">
              登录后可查看不含税价、收藏常用规格，并按计划采购吨数快速计算总价。
            </p>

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
          </div>

          <div className="rounded-3xl border border-gray-200 bg-white shadow-sm p-8 flex flex-col justify-center">
            <div className="text-lg font-extrabold text-gray-900">登录后你可以直接做采购测算</div>
            <div className="mt-4 grid gap-3 text-sm text-gray-600">
              <div className="rounded-2xl border border-gray-200 px-4 py-3">查看含税价 / 不含税价</div>
              <div className="rounded-2xl border border-gray-200 px-4 py-3">填写支数或吨数，自动算总重和总价</div>
              <div className="rounded-2xl border border-gray-200 px-4 py-3">导出当前收藏报价单，方便转给客户</div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function FavoritesPage() {
  const router = useRouter();
  const { settings } = useSiteSettings();
  const companyName = settings?.site_name || "天津市钢信通商贸有限公司";
  const companyNameEn =
    settings?.site_name_en || "Tianjin Steel Xintong Trading Co., Ltd.";

  const [favorites, setFavorites] = useState<FavoriteItem[]>([]);
  const [quoteByKey, setQuoteByKey] = useState<Record<string, QuoteByKey>>({});
  const [draftByKey, setDraftByKey] = useState<Record<string, RowDraft>>({});
  const [loading, setLoading] = useState(true);
  const [needLogin, setNeedLogin] = useState(false);
  const [priceUpdated, setPriceUpdated] = useState(false);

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

      setFavorites(json?.ok && Array.isArray(arr) ? (arr as FavoriteItem[]) : []);
    } catch {
      setFavorites([]);
      setQuoteByKey({});
    } finally {
      setLoading(false);
    }
  };

  const fetchQuotesByKeys = async (keys: string[]) => {
    try {
      const list = keys.map((k) => String(k || "").trim()).filter(Boolean);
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
      const next =
        (json?.map && typeof json.map === "object" ? json.map : null) ||
        (json?.data && typeof json.data === "object" ? json.data : null) ||
        {};
      setQuoteByKey((next || {}) as Record<string, QuoteByKey>);
    } catch {
      setQuoteByKey({});
    }
  };

  const removeFavorite = async (productId: number, key?: string | null) => {
    const k = String(key || "").trim();
    if (!k) return;

    try {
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
          const next = { ...prev };
          delete next[k];
          return next;
        });
        setDraftByKey((prev) => {
          const next = { ...prev };
          delete next[k];
          return next;
        });
      }
    } catch {}
  };

  const rows = useMemo<DisplayRow[]>(() => {
    return favorites.map((item, index) => {
      const key = String(item.key || "").trim();
      const q = key ? quoteByKey[key] : null;
      const parsedKey = parseFavoriteKey(key);
      const draft = draftByKey[key] || { pieces: "", tons: "" };

      const spec =
        (q?.spec ? String(q.spec) : null) ||
        parsedKey?.spec ||
        (item.specification ? String(item.specification) : null) ||
        "";
      const thickness =
        (q?.thickness != null ? String(q.thickness) : null) ||
        parsedKey?.thickness ||
        (item.thickness ? String(item.thickness) : null) ||
        "";
      const materialRaw = q?.material || parsedKey?.material || "";
      const material = materialRaw === "UNDEFINED" ? "" : materialRaw;
      const warehouseRaw = String(q?.warehouseName ?? item.warehouseName ?? "").trim();
      const warehouseName = warehouseRaw || "";

      const taxPrice = toRoundedPrice(q?.priceTax ?? item.taxPrice ?? null);
      const netPrice = toRoundedPrice(q?.priceNet ?? item.netPrice ?? null);

      const pieces = draft.pieces || "";
      const tonsInput = draft.tons || "";
      const piecesNum = toPositiveNumber(pieces);
      const tonsNum = toPositiveNumber(tonsInput);
      const weightPerPiece = q?.weightPerPiece ?? null;

      let totalWeightTons: number | null = null;
      if (tonsNum != null) {
        totalWeightTons = tonsNum;
      } else if (piecesNum != null && weightPerPiece != null && Number(weightPerPiece) > 0) {
        totalWeightTons = (piecesNum * Number(weightPerPiece)) / 1000;
      }

      const totalTaxAmount =
        totalWeightTons != null && taxPrice != null ? totalWeightTons * taxPrice : null;

      return {
        index: index + 1,
        item,
        key,
        warehouseName,
        productName: item.productName || "未命名产品",
        spec,
        thickness,
        material,
        taxPrice,
        netPrice,
        pieces,
        tonsInput,
        totalWeightTons,
        totalTaxAmount,
      };
    });
  }, [favorites, quoteByKey, draftByKey]);

  const summary = useMemo(() => {
    let pieces = 0;
    let totalWeightTons = 0;
    let totalTaxAmount = 0;
    let weightCount = 0;
    let amountCount = 0;

    for (const row of rows) {
      const piecesNum = toPositiveNumber(row.pieces);
      if (piecesNum != null) pieces += piecesNum;
      if (row.totalWeightTons != null) {
        totalWeightTons += row.totalWeightTons;
        weightCount += 1;
      }
      if (row.totalTaxAmount != null) {
        totalTaxAmount += row.totalTaxAmount;
        amountCount += 1;
      }
    }

    return {
      pieces,
      totalWeightTons: weightCount ? totalWeightTons : null,
      totalTaxAmount: amountCount ? totalTaxAmount : null,
    };
  }, [rows]);

  const setDraftField = (key: string, field: keyof RowDraft, value: string) => {
    const safe = value.replace(/[^\d.]/g, "");
    setDraftByKey((prev) => ({
      ...prev,
      [key]: {
        pieces: prev[key]?.pieces || "",
        tons: prev[key]?.tons || "",
        [field]: safe,
      },
    }));
  };

  const generateQuoteHtml = () => {
    const date = new Date().toLocaleDateString("zh-CN");
    const time = new Date().toLocaleTimeString("zh-CN");

    const bodyRows = rows
      .map((row) => {
        return `
          <tr>
            <td>${row.index}</td>
            <td>${escapeHtml(row.warehouseName || "-")}</td>
            <td>${escapeHtml(row.productName)}</td>
            <td>${escapeHtml(row.spec || "-")}</td>
            <td>${escapeHtml(row.thickness || "-")}</td>
            <td>${escapeHtml(row.material || "-")}</td>
            <td class="price-tax">${row.taxPrice != null ? `${formatMoney(row.taxPrice)} 元/吨` : "-"}</td>
            <td>${row.netPrice != null ? `${formatMoney(row.netPrice)} 元/吨` : "-"}</td>
            <td>${escapeHtml(row.pieces || "")}</td>
            <td>${escapeHtml(row.tonsInput || "")}</td>
            <td class="price-tax">${row.totalTaxAmount != null ? `${formatMoney(row.totalTaxAmount)} 元` : "-"}</td>
            <td>${row.totalWeightTons != null ? `${formatPlain(row.totalWeightTons, 3)} 吨` : "-"}</td>
          </tr>
        `;
      })
      .join("");

    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <title>报价单</title>
  <style>
    body { font-family: "Microsoft YaHei", "PingFang SC", sans-serif; margin: 20px; color: #111827; }
    .header { margin-bottom: 20px; border-bottom: 2px solid #111827; padding-bottom: 16px; }
    .title { font-size: 24px; font-weight: 700; }
    .sub { margin-top: 6px; color: #4b5563; font-size: 13px; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 12px; }
    th, td { border: 1px solid #d1d5db; padding: 8px 6px; text-align: left; vertical-align: middle; }
    th { background: #f3f4f6; }
    .price-tax { color: #dc2626; font-weight: 700; }
    .summary { margin-top: 18px; font-size: 13px; }
  </style>
</head>
<body>
  <div class="header">
    <div class="title">${escapeHtml(companyName)} 报价单</div>
    <div class="sub">${escapeHtml(companyNameEn)}</div>
    <div class="sub">生成时间：${date} ${time}</div>
  </div>
  <table>
    <thead>
      <tr>
        <th>序号</th>
        <th>仓库</th>
        <th>产品名称</th>
        <th>规格</th>
        <th>厚度</th>
        <th>材质</th>
        <th>含税价</th>
        <th>不含税价</th>
        <th>支</th>
        <th>吨</th>
        <th>总价</th>
        <th>总重</th>
      </tr>
    </thead>
    <tbody>${bodyRows}</tbody>
  </table>
  <div class="summary">
    汇总：支数 ${summary.pieces}，总重 ${summary.totalWeightTons != null ? `${formatPlain(summary.totalWeightTons, 3)} 吨` : "-"}，总价 ${summary.totalTaxAmount != null ? `${formatMoney(summary.totalTaxAmount)} 元` : "-"}
  </div>
</body>
</html>`;
  };

  const exportToPDF = () => {
    if (!rows.length) return;

    const html = generateQuoteHtml();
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
      return;
    }

    iframeDoc.open();
    iframeDoc.write(html);
    iframeDoc.close();

    setTimeout(() => {
      iframe.contentWindow?.print();
      setTimeout(() => document.body.removeChild(iframe), 1000);
    }, 400);
  };

  const copyQuoteToClipboard = async () => {
    if (!rows.length) return;
    try {
      const html = generateQuoteHtml();
      await navigator.clipboard.writeText(html);
      window.alert("报价单 HTML 已复制到剪贴板");
    } catch {
      window.alert("复制失败，请重试");
    }
  };

  useEffect(() => {
    fetchFavorites();
  }, []);

  useEffect(() => {
    if (needLogin) return;
    const keys = favorites.map((x) => String(x.key || "").trim()).filter(Boolean);
    fetchQuotesByKeys(keys);
  }, [favorites, needLogin]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Record<string, RowDraft>;
      if (parsed && typeof parsed === "object") setDraftByKey(parsed);
    } catch {}
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draftByKey));
    } catch {}
  }, [draftByKey]);

  useEffect(() => {
    if (needLogin) return;
    const liveKeys = new Set(favorites.map((item) => String(item.key || "").trim()).filter(Boolean));
    setDraftByKey((prev) => {
      const next: Record<string, RowDraft> = {};
      let changed = false;
      for (const [key, value] of Object.entries(prev)) {
        if (liveKeys.has(key)) next[key] = value;
        else changed = true;
      }
      return changed ? next : prev;
    });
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
        <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 120 }}>
          <Heart className="w-12 h-12 mb-3 text-red-500 fill-red-500 animate-pulse" />
        </motion.div>
        <p className="text-gray-600 mt-1">还没有收藏任何产品</p>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <div className="bg-white border-b border-gray-200">
        <div className="gxt-container px-4 md:px-8 py-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <h1 className="text-3xl font-extrabold text-gray-900">我的收藏</h1>
              <p className="mt-2 text-sm text-gray-500">
                直接填写支数或吨数，自动估算当前收藏的采购总重和总价。
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="rounded-full bg-gray-100 px-4 py-2 text-sm text-gray-700">
                共 <span className="font-extrabold text-gray-900">{favorites.length}</span> 条
              </div>
              <button
                onClick={exportToPDF}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <Download size={16} />
                导出报价单
              </button>
              <button
                onClick={copyQuoteToClipboard}
                className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-gray-900 ring-1 ring-gray-200 hover:bg-gray-50"
              >
                <Copy size={16} />
                复制报价单
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="gxt-container px-4 md:px-8 py-6">
        <AnimatePresence>
          {priceUpdated && (
            <motion.div
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.35 }}
              className="fixed top-20 left-0 right-0 mx-auto max-w-lg rounded-2xl bg-green-500 px-4 py-3 text-center text-white shadow-lg z-50"
            >
              收藏产品价格已更新
            </motion.div>
          )}
        </AnimatePresence>

        <div className="rounded-3xl border border-gray-200 bg-white shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1440px] text-sm">
              <thead className="bg-gray-100 border-b border-gray-200">
                <tr>
                  <th className="px-4 py-4 text-left font-bold text-gray-900">序号</th>
                  <th className="px-4 py-4 text-left font-bold text-gray-900">仓库</th>
                  <th className="px-4 py-4 text-left font-bold text-gray-900">产品名称</th>
                  <th className="px-4 py-4 text-left font-bold text-gray-900">规格</th>
                  <th className="px-4 py-4 text-left font-bold text-gray-900">厚度</th>
                  <th className="px-4 py-4 text-left font-bold text-gray-900">材质</th>
                  <th className="px-4 py-4 text-right font-bold text-gray-900">含税价</th>
                  <th className="px-4 py-4 text-right font-bold text-gray-900">不含税价</th>
                  <th className="px-4 py-4 text-left font-bold text-gray-900">支</th>
                  <th className="px-4 py-4 text-left font-bold text-gray-900">吨</th>
                  <th className="px-4 py-4 text-right font-bold text-gray-900">总价</th>
                  <th className="px-4 py-4 text-right font-bold text-gray-900">总重</th>
                  <th className="px-4 py-4 text-center font-bold text-gray-900">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map((row) => (
                  <tr key={row.key || `${row.item.productId}-${row.index}`} className="hover:bg-gray-50">
                    <td className="px-4 py-4 text-gray-600">{row.index}</td>
                    <td className="px-4 py-4 text-gray-900 whitespace-nowrap">{row.warehouseName || ""}</td>
                    <td className="px-4 py-4 min-w-[180px]">
                      <button
                        onClick={() =>
                          router.push(row.item.slug ? `/products/${row.item.slug}` : `/products/p-${row.item.productId}`)
                        }
                        className="text-left font-semibold text-gray-900 hover:text-blue-700"
                      >
                        {row.productName}
                      </button>
                    </td>
                    <td className="px-4 py-4 text-gray-900 whitespace-nowrap">{row.spec || ""}</td>
                    <td className="px-4 py-4 text-gray-900 whitespace-nowrap">{row.thickness || ""}</td>
                    <td className="px-4 py-4 text-gray-900 whitespace-nowrap">{row.material || ""}</td>
                    <td className="px-4 py-4 text-right font-bold text-red-600 whitespace-nowrap">
                      {row.taxPrice != null ? `${formatMoney(row.taxPrice)} 元/吨` : ""}
                    </td>
                    <td className="px-4 py-4 text-right font-semibold text-gray-900 whitespace-nowrap">
                      {row.netPrice != null ? `${formatMoney(row.netPrice)} 元/吨` : ""}
                    </td>
                    <td className="px-4 py-4">
                      <input
                        value={row.pieces}
                        onChange={(e) => setDraftField(row.key, "pieces", e.target.value)}
                        className="h-10 w-24 rounded-xl border border-gray-200 px-3 text-sm text-gray-900 outline-none focus:border-gray-900"
                        placeholder="支数"
                        inputMode="decimal"
                      />
                    </td>
                    <td className="px-4 py-4">
                      <input
                        value={row.tonsInput}
                        onChange={(e) => setDraftField(row.key, "tons", e.target.value)}
                        className="h-10 w-24 rounded-xl border border-gray-200 px-3 text-sm text-gray-900 outline-none focus:border-gray-900"
                        placeholder="吨数"
                        inputMode="decimal"
                      />
                    </td>
                    <td className="px-4 py-4 text-right font-bold text-gray-900 whitespace-nowrap">
                      {row.totalTaxAmount != null ? `${formatMoney(row.totalTaxAmount)} 元` : ""}
                    </td>
                    <td className="px-4 py-4 text-right font-semibold text-gray-900 whitespace-nowrap">
                      {row.totalWeightTons != null ? `${formatPlain(row.totalWeightTons, 3)} 吨` : ""}
                    </td>
                    <td className="px-4 py-4 text-center">
                      <button
                        onClick={() => removeFavorite(row.item.productId, row.item.key)}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-full text-red-500 hover:bg-red-50 hover:text-red-600"
                        title="取消收藏"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-gray-300 bg-gray-50">
                <tr>
                  <td colSpan={8} className="px-4 py-4 text-right text-sm font-bold text-gray-900">
                    汇总
                  </td>
                  <td className="px-4 py-4 text-left font-bold text-gray-900">
                    {summary.pieces ? `${formatMoney(summary.pieces)} 支` : ""}
                  </td>
                  <td className="px-4 py-4" />
                  <td className="px-4 py-4 text-right font-bold text-gray-900 whitespace-nowrap">
                    {summary.totalTaxAmount != null ? `${formatMoney(summary.totalTaxAmount)} 元` : ""}
                  </td>
                  <td className="px-4 py-4 text-right font-bold text-gray-900 whitespace-nowrap">
                    {summary.totalWeightTons != null ? `${formatPlain(summary.totalWeightTons, 3)} 吨` : ""}
                  </td>
                  <td className="px-4 py-4" />
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="border-t border-gray-200 bg-white px-4 py-3 text-xs text-gray-500 md:px-6">
            说明：优先按你填写的“吨”计算总价；若未填写吨且该报价带有单支重量，则自动根据“支”折算总重。
          </div>
        </div>
      </div>
    </main>
  );
}
