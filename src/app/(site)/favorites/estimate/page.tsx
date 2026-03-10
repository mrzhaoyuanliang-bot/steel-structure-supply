"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Copy, Download, FileSpreadsheet, Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { splitUnifiedKey } from "@/lib/pricing/unifiedSnapshot";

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
  spec?: string | null;
  thickness?: number | null;
  material?: string | null;
  priceTax?: number | null;
  priceNet?: number | null;
  updatedAt?: string | null;
};

type RowDraft = {
  tons: string;
};

type EstimateRow = {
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
  tons: string;
  totalWeightTons: number | null;
  totalTaxAmount: number | null;
  totalNetAmount: number | null;
};

const DRAFT_STORAGE_KEY = "gxt:favorites:estimate-draft:v2";

function formatMoney(v?: number | null) {
  if (v === null || v === undefined) return "";
  const n = Number(v);
  if (!Number.isFinite(n)) return "";
  return n.toLocaleString("zh-CN", { maximumFractionDigits: 2 });
}

function formatWeight(v?: number | null) {
  if (v === null || v === undefined) return "";
  const n = Number(v);
  if (!Number.isFinite(n)) return "";
  return n.toLocaleString("zh-CN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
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

function parseFavoriteKey(k?: string | null) {
  const key = String(k || "").trim();
  if (!key) return null;
  try {
    const meta = splitUnifiedKey(key);
    return {
      spec: meta.spec || null,
      thickness: meta.thickness || null,
      material: meta.material || null,
    };
  } catch {
    return null;
  }
}

function NeedLoginGate() {
  const router = useRouter();

  return (
    <main className="min-h-[70vh] bg-white">
      <div className="gxt-container py-12">
        <div className="rounded-3xl border border-gray-200 bg-white shadow-sm p-8">
          <div className="inline-flex items-center gap-2 rounded-full bg-gray-900 px-3 py-1.5 text-[12px] font-semibold text-white">
            <Lock size={14} />
            登录后解锁“收藏采购测算单”
          </div>
          <h1 className="mt-4 text-3xl font-extrabold text-gray-900">基于收藏直接做采购测算</h1>
          <p className="mt-3 text-sm text-gray-600">
            登录后可按吨数快速计算总重、含税总价和不含税总价。
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button
              onClick={() => {
                const next =
                  typeof window !== "undefined"
                    ? `${window.location.pathname}${window.location.search || ""}`
                    : "/favorites/estimate";
                router.push(`/login?next=${encodeURIComponent(next)}`);
              }}
              className="rounded-2xl px-6 h-11 bg-yellow-400 text-black font-extrabold hover:bg-yellow-300"
            >
              去登录
            </Button>
            <Button
              variant="outline"
              onClick={() => router.push("/favorites")}
              className="rounded-2xl px-6 h-11 font-bold"
            >
              返回收藏页
            </Button>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function FavoritesEstimatePage() {
  const router = useRouter();
  const [favorites, setFavorites] = useState<FavoriteItem[]>([]);
  const [quoteByKey, setQuoteByKey] = useState<Record<string, QuoteByKey>>({});
  const [draftByKey, setDraftByKey] = useState<Record<string, RowDraft>>({});
  const [loading, setLoading] = useState(true);
  const [needLogin, setNeedLogin] = useState(false);
  const [copied, setCopied] = useState(false);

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
      setQuoteByKey(next as Record<string, QuoteByKey>);
    } catch {
      setQuoteByKey({});
    }
  };

  const rows = useMemo<EstimateRow[]>(() => {
    return favorites.map((item, index) => {
      const key = String(item.key || "").trim();
      const q = key ? quoteByKey[key] : null;
      const parsedKey = parseFavoriteKey(key);
      const draft = draftByKey[key] || { tons: "" };

      const materialRaw = q?.material || parsedKey?.material || "";
      const material = materialRaw === "UNDEFINED" ? "" : materialRaw;
      const taxPrice = toRoundedPrice(q?.priceTax ?? item.taxPrice ?? null);
      const netPrice = toRoundedPrice(q?.priceNet ?? item.netPrice ?? null);
      const totalWeightTons = toPositiveNumber(draft.tons);
      const totalTaxAmount =
        totalWeightTons != null && taxPrice != null ? totalWeightTons * taxPrice : null;
      const totalNetAmount =
        totalWeightTons != null && netPrice != null ? totalWeightTons * netPrice : null;

      return {
        index: index + 1,
        item,
        key,
        warehouseName: String(q?.warehouseName ?? item.warehouseName ?? "").trim(),
        productName: item.productName || "未命名产品",
        spec:
          (q?.spec ? String(q.spec) : null) ||
          parsedKey?.spec ||
          (item.specification ? String(item.specification) : null) ||
          "",
        thickness:
          (q?.thickness != null ? String(q.thickness) : null) ||
          parsedKey?.thickness ||
          (item.thickness ? String(item.thickness) : null) ||
          "",
        material,
        taxPrice,
        netPrice,
        tons: draft.tons,
        totalWeightTons,
        totalTaxAmount,
        totalNetAmount,
      };
    });
  }, [favorites, quoteByKey, draftByKey]);

  const summary = useMemo(() => {
    let totalWeightTons = 0;
    let totalTaxAmount = 0;
    let totalNetAmount = 0;
    let hasWeight = false;
    let hasTaxAmount = false;
    let hasNetAmount = false;

    for (const row of rows) {
      if (row.totalWeightTons != null) {
        totalWeightTons += row.totalWeightTons;
        hasWeight = true;
      }
      if (row.totalTaxAmount != null) {
        totalTaxAmount += row.totalTaxAmount;
        hasTaxAmount = true;
      }
      if (row.totalNetAmount != null) {
        totalNetAmount += row.totalNetAmount;
        hasNetAmount = true;
      }
    }

    return {
      totalWeightTons: hasWeight ? totalWeightTons : null,
      totalTaxAmount: hasTaxAmount ? totalTaxAmount : null,
      totalNetAmount: hasNetAmount ? totalNetAmount : null,
    };
  }, [rows]);

  const hasAnyEnteredTons = useMemo(
    () => rows.some((row) => row.totalWeightTons != null),
    [rows]
  );

  const setDraftTons = (key: string, value: string) => {
    const safe = value.replace(/[^\d.]/g, "");
    setDraftByKey((prev) => ({
      ...prev,
      [key]: { tons: safe },
    }));
  };

  const buildExportHtml = () => {
    const date = new Date().toLocaleDateString("zh-CN");
    const time = new Date().toLocaleTimeString("zh-CN");
    const bodyRows = rows
      .map(
        (row) => `
        <tr>
          <td>${row.index}</td>
          <td>${escapeHtml(row.warehouseName || "-")}</td>
          <td>${escapeHtml(row.productName)}</td>
          <td>${escapeHtml(row.spec || "-")}</td>
          <td>${escapeHtml(row.thickness || "-")}</td>
          <td>${escapeHtml(row.material || "-")}</td>
          <td class="price-tax">${row.taxPrice != null ? `${formatMoney(row.taxPrice)} 元/吨` : "-"}</td>
          <td>${row.netPrice != null ? `${formatMoney(row.netPrice)} 元/吨` : "-"}</td>
          <td>${escapeHtml(row.tons || "")}</td>
          <td class="price-tax">${row.totalTaxAmount != null ? `${formatMoney(row.totalTaxAmount)} 元` : "-"}</td>
          <td>${row.totalNetAmount != null ? `${formatMoney(row.totalNetAmount)} 元` : "-"}</td>
          <td>${row.totalWeightTons != null ? `${formatWeight(row.totalWeightTons)} 吨` : "-"}</td>
        </tr>`
      )
      .join("");

    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <title>收藏采购测算单</title>
  <style>
    body { font-family: "Microsoft YaHei", "PingFang SC", sans-serif; margin: 20px; color: #111827; }
    .title { font-size: 24px; font-weight: 700; margin-bottom: 6px; }
    .sub { color: #4b5563; font-size: 13px; margin-bottom: 16px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border: 1px solid #d1d5db; padding: 8px 6px; text-align: left; }
    th { background: #f3f4f6; }
    .price-tax { color: #dc2626; font-weight: 700; }
    .summary { margin-top: 16px; font-size: 13px; }
  </style>
</head>
<body>
  <div class="title">收藏采购测算单</div>
  <div class="sub">生成时间：${date} ${time}</div>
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
        <th>吨</th>
        <th>含税总价</th>
        <th>不含税总价</th>
        <th>总重</th>
      </tr>
    </thead>
    <tbody>${bodyRows}</tbody>
  </table>
  <div class="summary">
    汇总：总吨数 ${summary.totalWeightTons != null ? `${formatWeight(summary.totalWeightTons)} 吨` : "-"}，含税总价 ${summary.totalTaxAmount != null ? `${formatMoney(summary.totalTaxAmount)} 元` : "-"}，不含税总价 ${summary.totalNetAmount != null ? `${formatMoney(summary.totalNetAmount)} 元` : "-"}
  </div>
</body>
</html>`;
  };

  const exportToPDF = () => {
    if (!rows.length) return;
    const html = buildExportHtml();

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
      const html = buildExportHtml();
      await navigator.clipboard.writeText(html);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  };

  useEffect(() => {
    fetchFavorites();
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Record<string, RowDraft>;
      if (parsed && typeof parsed === "object") setDraftByKey(parsed);
    } catch {}
  }, []);

  useEffect(() => {
    if (needLogin) return;
    const keys = favorites.map((x) => String(x.key || "").trim()).filter(Boolean);
    fetchQuotesByKeys(keys);
  }, [favorites, needLogin]);

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draftByKey));
    } catch {}
  }, [draftByKey]);

  useEffect(() => {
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
  }, [favorites]);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-lg text-gray-500">
        正在加载采购测算单...
      </div>
    );
  }

  if (needLogin) return <NeedLoginGate />;

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <div className="border-b border-gray-200 bg-white">
        <div className="gxt-container px-4 py-6 md:px-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                <FileSpreadsheet size={14} />
                收藏采购测算单
              </div>
              <h1 className="mt-3 text-3xl font-extrabold text-gray-900">收藏采购测算单</h1>
              <p className="mt-2 text-sm text-gray-500">
                直接按吨数填写采购量，实时计算总重、含税总价和不含税总价。
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2 md:flex md:flex-wrap md:items-center md:gap-3">
              <button
                onClick={() => router.push("/favorites")}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-3 py-2.5 text-sm font-semibold text-gray-900 ring-1 ring-gray-200 hover:bg-gray-50 md:px-4"
              >
                <ArrowLeft size={16} />
                <span className="truncate">返回收藏页</span>
              </button>
              <button
                onClick={copyQuoteToClipboard}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-3 py-2.5 text-sm font-semibold text-gray-900 ring-1 ring-gray-200 hover:bg-gray-50 md:px-4"
              >
                <Copy size={16} />
                <span className="truncate">{copied ? "已复制" : "复制测算单"}</span>
              </button>
              <button
                onClick={exportToPDF}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 md:px-4"
              >
                <Download size={16} />
                <span className="truncate">导出测算单</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="gxt-container px-4 py-6 md:px-8">
        <AnimatePresence>
          {copied && (
            <motion.div
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.25 }}
              className="fixed left-0 right-0 top-20 z-50 mx-auto max-w-sm rounded-2xl bg-gray-900 px-4 py-3 text-center text-sm font-semibold text-white shadow-lg"
            >
              测算单 HTML 已复制
            </motion.div>
          )}
        </AnimatePresence>

        <div className="overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-sm">
          <div className="space-y-3 p-3 md:hidden">
            {rows.map((row) => (
              <div
                key={row.key || `${row.item.productId}-${row.index}`}
                className="rounded-3xl border border-gray-200 bg-white p-4 shadow-sm"
              >
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-gray-100 px-2 text-xs font-bold text-gray-700">
                        {row.index}
                      </span>
                      <button
                        onClick={() =>
                          router.push(
                            row.item.slug
                              ? `/products/${row.item.slug}`
                              : `/products/p-${row.item.productId}`
                          )
                        }
                        className="truncate text-left text-base font-extrabold text-gray-900"
                      >
                        {row.productName}
                      </button>
                    </div>
                    <div className="mt-2 text-sm font-medium text-gray-500">
                      {row.warehouseName || "未标注仓库"}
                    </div>
                  </div>

                  <div className="w-[42%] shrink-0 rounded-2xl border border-gray-200 px-3 py-3">
                    <div className="text-[11px] font-semibold text-gray-500">采购吨数</div>
                    <input
                      value={row.tons}
                      onChange={(e) => setDraftTons(row.key, e.target.value)}
                      placeholder="输入吨数"
                      inputMode="decimal"
                      className="mt-2 h-10 w-full rounded-xl border border-gray-200 px-3 text-sm text-gray-900 outline-none focus:border-gray-900"
                    />
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
                  <div className="rounded-2xl border border-gray-200 px-3 py-3">
                    <div className="text-[11px] font-semibold text-gray-500">规格</div>
                    <div className="mt-1 font-semibold text-gray-900 break-all">{row.spec || "-"}</div>
                  </div>
                  <div className="rounded-2xl border border-gray-200 px-3 py-3">
                    <div className="text-[11px] font-semibold text-gray-500">厚度</div>
                    <div className="mt-1 font-semibold text-gray-900">{row.thickness || "-"}</div>
                  </div>
                  <div className="rounded-2xl border border-gray-200 px-3 py-3">
                    <div className="text-[11px] font-semibold text-gray-500">材质</div>
                    <div className="mt-1 font-semibold text-gray-900 break-all">{row.material || "-"}</div>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div className="rounded-2xl bg-red-50 px-3 py-3">
                    <div className="text-[11px] font-semibold text-red-500">含税价</div>
                    <div className="mt-1 text-sm font-extrabold text-red-600">
                      {row.taxPrice != null ? `${formatMoney(row.taxPrice)} 元/吨` : "-"}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-gray-200 px-3 py-3">
                    <div className="text-[11px] font-semibold text-gray-500">不含税价</div>
                    <div className="mt-1 text-sm font-bold text-gray-900">
                      {row.netPrice != null ? `${formatMoney(row.netPrice)} 元/吨` : "-"}
                    </div>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2">
                  <div className="rounded-2xl bg-gray-50 px-3 py-3">
                    <div className="text-[11px] font-semibold text-gray-500">总重</div>
                    <div className="mt-1 text-sm font-extrabold text-gray-900">
                      {row.totalWeightTons != null ? `${formatWeight(row.totalWeightTons)} 吨` : "-"}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-gray-50 px-3 py-3">
                    <div className="text-[11px] font-semibold text-gray-500">不含税总价</div>
                    <div className="mt-1 text-sm font-extrabold text-gray-900">
                      {row.totalNetAmount != null ? `${formatMoney(row.totalNetAmount)} 元` : "-"}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-red-50 px-3 py-3">
                    <div className="text-[11px] font-semibold text-red-500">含税总价</div>
                    <div className="mt-1 text-sm font-extrabold text-red-600">
                      {row.totalTaxAmount != null ? `${formatMoney(row.totalTaxAmount)} 元` : "-"}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden md:block">
            <table className="w-full table-fixed text-sm">
              <thead className="border-b border-gray-200 bg-gray-100">
                <tr>
                  <th className="w-[5%] px-3 py-4 text-left font-bold text-gray-900">序号</th>
                  <th
                    className={`px-3 py-4 text-left font-bold text-gray-900 ${
                      hasAnyEnteredTons ? "w-[15%]" : "w-[18%]"
                    }`}
                  >
                    仓库
                  </th>
                  <th
                    className={`px-3 py-4 text-left font-bold text-gray-900 ${
                      hasAnyEnteredTons ? "w-[12%]" : "w-[14%]"
                    }`}
                  >
                    产品名称
                  </th>
                  <th
                    className={`px-3 py-4 text-left font-bold text-gray-900 ${
                      hasAnyEnteredTons ? "w-[13%]" : "w-[16%]"
                    }`}
                  >
                    规格
                  </th>
                  <th className="w-[8%] px-3 py-4 text-left font-bold text-gray-900">厚度</th>
                  <th
                    className={`px-3 py-4 text-left font-bold text-gray-900 ${
                      hasAnyEnteredTons ? "w-[8%]" : "w-[10%]"
                    }`}
                  >
                    材质
                  </th>
                  <th
                    className={`px-3 py-4 text-right font-bold text-gray-900 ${
                      hasAnyEnteredTons ? "w-[11%]" : "w-[12%]"
                    }`}
                  >
                    含税价
                  </th>
                  <th
                    className={`px-3 py-4 text-right font-bold text-gray-900 ${
                      hasAnyEnteredTons ? "w-[11%]" : "w-[12%]"
                    }`}
                  >
                    不含税价
                  </th>
                  <th
                    className={`px-3 py-4 text-left font-bold text-gray-900 ${
                      hasAnyEnteredTons ? "w-[8%]" : "w-[11%]"
                    }`}
                  >
                    吨
                  </th>
                  {hasAnyEnteredTons ? (
                    <>
                      <th className="w-[12%] px-3 py-4 text-right font-bold text-gray-900">
                        含税总价
                      </th>
                      <th className="w-[12%] px-3 py-4 text-right font-bold text-gray-900">
                        不含税总价
                      </th>
                      <th className="w-[8%] px-3 py-4 text-right font-bold text-gray-900">总重</th>
                    </>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map((row) => (
                  <tr key={row.key || `${row.item.productId}-${row.index}`} className="hover:bg-gray-50">
                    <td className="px-3 py-4 text-gray-600">{row.index}</td>
                    <td className="px-3 py-4 text-gray-900 break-all">{row.warehouseName}</td>
                    <td className="px-3 py-4">
                      <button
                        onClick={() =>
                          router.push(
                            row.item.slug
                              ? `/products/${row.item.slug}`
                              : `/products/p-${row.item.productId}`
                          )
                        }
                        className="text-left font-semibold text-gray-900 hover:text-blue-700"
                      >
                        {row.productName}
                      </button>
                    </td>
                    <td className="px-3 py-4 text-gray-900 break-all">{row.spec}</td>
                    <td className="px-3 py-4 text-gray-900">{row.thickness}</td>
                    <td className="px-3 py-4 text-gray-900 break-all">{row.material}</td>
                    <td className="px-3 py-4 whitespace-nowrap text-right font-bold text-red-600">
                      {row.taxPrice != null ? `${formatMoney(row.taxPrice)} 元/吨` : ""}
                    </td>
                    <td className="px-3 py-4 whitespace-nowrap text-right font-semibold text-gray-900">
                      {row.netPrice != null ? `${formatMoney(row.netPrice)} 元/吨` : ""}
                    </td>
                    <td className="px-3 py-4">
                      <input
                        value={row.tons}
                        onChange={(e) => setDraftTons(row.key, e.target.value)}
                        placeholder="吨数"
                        inputMode="decimal"
                        className="h-10 w-full rounded-xl border border-gray-200 px-3 text-sm text-gray-900 outline-none focus:border-gray-900"
                      />
                    </td>
                    {hasAnyEnteredTons ? (
                      <>
                        <td className="px-3 py-4 whitespace-nowrap text-right font-bold text-red-600">
                          {row.totalTaxAmount != null ? `${formatMoney(row.totalTaxAmount)} 元` : ""}
                        </td>
                        <td className="px-3 py-4 whitespace-nowrap text-right font-semibold text-gray-900">
                          {row.totalNetAmount != null ? `${formatMoney(row.totalNetAmount)} 元` : ""}
                        </td>
                        <td className="px-3 py-4 whitespace-nowrap text-right font-semibold text-gray-900">
                          {row.totalWeightTons != null ? `${formatWeight(row.totalWeightTons)} 吨` : ""}
                        </td>
                      </>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {hasAnyEnteredTons ? (
            <div className="grid grid-cols-1 gap-3 border-t-2 border-gray-300 bg-gray-50 px-4 py-4 md:grid-cols-3 md:px-6">
              <div className="rounded-2xl bg-white px-4 py-3 shadow-sm">
                <div className="text-xs font-semibold text-gray-500">总吨数</div>
                <div className="mt-1 text-lg font-extrabold text-gray-900">
                  {summary.totalWeightTons != null ? `${formatWeight(summary.totalWeightTons)} 吨` : ""}
                </div>
              </div>
              <div className="rounded-2xl bg-white px-4 py-3 shadow-sm">
                <div className="text-xs font-semibold text-gray-500">含税总价</div>
                <div className="mt-1 text-lg font-extrabold text-red-600">
                  {summary.totalTaxAmount != null
                    ? `含税：${formatMoney(summary.totalTaxAmount)}`
                    : ""}
                </div>
              </div>
              <div className="rounded-2xl bg-white px-4 py-3 shadow-sm">
                <div className="text-xs font-semibold text-gray-500">不含税总价</div>
                <div className="mt-1 text-lg font-extrabold text-gray-900">
                  {summary.totalNetAmount != null
                    ? `不含税：${formatMoney(summary.totalNetAmount)}`
                    : ""}
                </div>
              </div>
            </div>
          ) : null}

          <div className="border-t border-gray-200 bg-white px-4 py-3 text-xs text-gray-500 md:px-6">
            规则：直接填写吨数，系统按吨数实时计算总重、含税总价和不含税总价。
          </div>
        </div>
      </div>
    </main>
  );
}
