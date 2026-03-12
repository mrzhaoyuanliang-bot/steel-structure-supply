"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronRight, Heart, Lock, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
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
  material?: string | null;
  pack?: string | null;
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
  pack?: string | null;
  priceTax?: number | null;
  priceNet?: number | null;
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
  pack: string;
  taxPrice: number | null;
  netPrice: number | null;
};

function formatMoney(v?: number | null) {
  if (v === null || v === undefined) return "";
  const n = Number(v);
  if (!Number.isFinite(n)) return "";
  return n.toLocaleString("zh-CN");
}

function formatWeight(v?: number | null) {
  if (v === null || v === undefined) return "";
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return "";
  return n.toLocaleString("zh-CN", { minimumFractionDigits: 0, maximumFractionDigits: 3 });
}

function normalizeDisplayText(v?: string | number | null) {
  const text = String(v ?? "").trim();
  if (!text) return "";
  const lower = text.toLowerCase();
  if (lower === "-" || lower === "—" || lower === "null" || lower === "undefined") return "";
  return text;
}

function parseTonValue(v?: string) {
  const n = Number(String(v ?? "").trim());
  if (!Number.isFinite(n) || n <= 0) return 0;
  return n;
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

  const goLogin = () => {
    const next =
      typeof window !== "undefined"
        ? `${window.location.pathname}${window.location.search || ""}`
        : "/favorites";
    router.push(`/login?next=${encodeURIComponent(next)}`);
  };

  return (
    <main className="min-h-[70vh] bg-white">
      <div className="gxt-container py-6 sm:py-10 lg:py-12">
        <div className="grid gap-4 sm:gap-6 lg:grid-cols-2 lg:items-stretch">
          <div className="rounded-[28px] border border-gray-200 bg-white p-5 shadow-sm sm:p-8">
            <div className="inline-flex w-fit items-center gap-2 rounded-full bg-gray-900 px-3 py-1.5 text-[12px] font-semibold text-white">
              <Lock size={14} />
              登录后解锁“我的收藏”
            </div>

            <div className="mt-4 space-y-3 sm:space-y-4">
              <h1 className="overflow-hidden text-ellipsis whitespace-nowrap text-[clamp(15px,5vw,22px)] leading-[1.2] font-extrabold tracking-[-0.03em] text-gray-900 sm:text-[28px] lg:text-[34px]">
                收藏常用规格，下次查价更快
              </h1>

              <p className="max-w-[34rem] text-[14px] leading-6 text-gray-600 sm:text-[15px] sm:leading-7">
                登录后可快速查看收藏规格的含税价、不含税价，并进入详情页继续询价。
              </p>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-3 sm:mt-8 sm:flex sm:flex-wrap">
              <Button
                onClick={goLogin}
                className="h-12 w-full rounded-2xl bg-yellow-400 px-4 text-base font-extrabold text-black hover:bg-yellow-300 sm:w-auto sm:px-6"
              >
                去登录 <ChevronRight className="ml-1" size={18} />
              </Button>

              <Button
                variant="outline"
                onClick={() => router.push("/products")}
                className="h-12 w-full rounded-2xl px-4 text-base font-bold sm:w-auto sm:px-6"
              >
                先逛产品中心
              </Button>
            </div>

            <div className="mt-5 grid gap-3 rounded-3xl bg-slate-50 p-4 sm:mt-8 sm:grid-cols-3 sm:bg-transparent sm:p-0">
              <div className="rounded-2xl bg-white px-4 py-3 sm:border sm:border-gray-200">
                <div className="text-[15px] font-bold text-gray-900">收藏规格</div>
                <div className="mt-1 text-[14px] leading-6 text-gray-600">常用规格统一留存，不用重复筛选</div>
              </div>
              <div className="rounded-2xl bg-white px-4 py-3 sm:border sm:border-gray-200">
                <div className="text-[15px] font-bold text-gray-900">快速看价</div>
                <div className="mt-1 text-[14px] leading-6 text-gray-600">含税价、不含税价一页查看</div>
              </div>
              <div className="rounded-2xl bg-white px-4 py-3 sm:border sm:border-gray-200">
                <div className="text-[15px] font-bold text-gray-900">继续询价</div>
                <div className="mt-1 text-[14px] leading-6 text-gray-600">可直接进入详情页继续操作</div>
              </div>
            </div>
          </div>

          <div className="rounded-[28px] border border-gray-200 bg-white p-5 shadow-sm sm:p-8">
            <div className="text-xl font-extrabold leading-8 text-gray-900 sm:text-2xl">
              登录后可查看收藏报价清单
            </div>
            <div className="mt-4 grid gap-3 text-sm text-gray-600">
              <div className="rounded-2xl border border-gray-200 px-4 py-3 sm:px-5 sm:py-4">
                <div className="font-semibold text-gray-900">一页查看关键字段</div>
                <div className="mt-1 leading-6 text-gray-600">仓库、规格、材质、价格统一展示，手机端阅读更清晰。</div>
              </div>
              <div className="rounded-2xl border border-gray-200 px-4 py-3 sm:px-5 sm:py-4">
                <div className="font-semibold text-gray-900">支持后续操作</div>
                <div className="mt-1 leading-6 text-gray-600">可删除收藏，也可进入详情页继续查价和询单。</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function FavoritesPage() {
  const router = useRouter();
  const [favorites, setFavorites] = useState<FavoriteItem[]>([]);
  const [quoteByKey, setQuoteByKey] = useState<Record<string, QuoteByKey>>({});
  const [tonsByKey, setTonsByKey] = useState<Record<string, string>>({});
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
      setQuoteByKey(next as Record<string, QuoteByKey>);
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
        setFavorites((prev) => prev.filter((f) => String(f.key || "").trim() !== k));
        setTonsByKey((prev) => {
          const next = { ...prev };
          delete next[k];
          return next;
        });
        setQuoteByKey((prev) => {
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

      const materialRaw = q?.material || item.material || parsedKey?.material || "";
      const material = materialRaw === "UNDEFINED" ? "" : normalizeDisplayText(materialRaw);
      const warehouseName = String(q?.warehouseName ?? item.warehouseName ?? "").trim();

      return {
        index: index + 1,
        item,
        key,
        warehouseName,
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
        pack: normalizeDisplayText(q?.pack ?? item.pack ?? ""),
        taxPrice: toRoundedPrice(q?.priceTax ?? item.taxPrice ?? null),
        netPrice: toRoundedPrice(q?.priceNet ?? item.netPrice ?? null),
      };
    });
  }, [favorites, quoteByKey]);

  const totals = useMemo(() => {
    return rows.reduce(
      (acc, row) => {
        const tons = parseTonValue(tonsByKey[row.key]);
        if (tons <= 0) return acc;
        acc.weight += tons;
        if (row.taxPrice != null) acc.tax += row.taxPrice * tons;
        if (row.netPrice != null) acc.net += row.netPrice * tons;
        return acc;
      },
      { weight: 0, tax: 0, net: 0 }
    );
  }, [rows, tonsByKey]);

  const hasSummary = totals.weight > 0;

  useEffect(() => {
    fetchFavorites();
  }, []);

  useEffect(() => {
    if (needLogin) return;
    const keys = favorites.map((x) => String(x.key || "").trim()).filter(Boolean);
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

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-lg text-gray-500">
        正在加载收藏列表...
      </div>
    );
  }

  if (needLogin) return <NeedLoginGate />;

  if (!favorites.length) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center text-gray-500">
        <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 120 }}>
          <Heart className="mb-3 h-12 w-12 animate-pulse fill-red-500 text-red-500" />
        </motion.div>
        <p className="mt-1 text-gray-600">还没有收藏任何产品</p>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <div className="border-b border-gray-200 bg-white">
        <div className="gxt-container px-4 py-6 md:px-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="text-center md:text-left">
              <h1 className="text-3xl font-extrabold text-gray-900">我的收藏</h1>
              <p className="mt-2 text-sm text-gray-500">
                用列表查看当前收藏的仓库、规格和最新报价。
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="rounded-full bg-gray-100 px-4 py-2 text-sm text-gray-700">
                共 <span className="font-extrabold text-gray-900">{favorites.length}</span> 条
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="gxt-container px-4 py-6 md:px-8">
        <AnimatePresence>
          {priceUpdated && (
            <motion.div
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.35 }}
              className="fixed left-0 right-0 top-20 z-50 mx-auto max-w-lg rounded-2xl bg-green-500 px-4 py-3 text-center text-white shadow-lg"
            >
              收藏产品价格已更新
            </motion.div>
          )}
        </AnimatePresence>

        <div className="overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-sm">
          <div className="p-3 md:p-5">
            <div className="space-y-3">
              {rows.map((row) => {
                const tons = tonsByKey[row.key] ?? "";
                const tonValue = parseTonValue(tons);
                const rowTaxTotal = row.taxPrice != null && tonValue > 0 ? row.taxPrice * tonValue : null;
                const rowNetTotal = row.netPrice != null && tonValue > 0 ? row.netPrice * tonValue : null;

                return (
                  <div
                    key={row.key || `${row.item.productId}-${row.index}`}
                    className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm transition"
                  >
                    <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                      <div className="min-w-0 flex-1">
                        <button
                          onClick={() =>
                            router.push(
                              row.item.slug
                                ? `/products/${row.item.slug}`
                                : `/products/p-${row.item.productId}`
                            )
                          }
                          className="block w-full truncate text-left text-base font-extrabold text-gray-900 md:text-lg"
                        >
                          {row.productName}
                          {row.warehouseName ? (
                            <span className="ml-2 text-sm font-semibold text-gray-500">
                              {row.warehouseName}
                            </span>
                          ) : null}
                        </button>

                        <div className="mt-2 flex flex-wrap gap-2">
                          <span className="inline-flex items-center rounded-full bg-gray-100 px-2.5 py-1 text-xs font-bold text-gray-800">
                            {row.spec || "未标注规格"}
                          </span>
                          {normalizeDisplayText(row.thickness) && (
                            <span className="inline-flex items-center rounded-full bg-gray-100 px-2.5 py-1 text-xs font-bold text-gray-800">
                              厚 {row.thickness}
                            </span>
                          )}
                          {row.material && (
                            <span className="inline-flex items-center rounded-full border border-gray-100 bg-slate-50 px-2.5 py-1 text-xs font-bold text-gray-700">
                              {row.material}
                            </span>
                          )}
                          {row.pack && (
                            <span className="inline-flex items-center rounded-full border border-sky-100 bg-sky-50 px-2.5 py-1 text-xs font-bold text-sky-700">
                              支/件 {row.pack}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-col gap-2 md:min-w-[360px]">
                        <div className="flex items-start justify-between gap-3 md:items-end">
                          <div className="text-right">
                            <div className="text-[11px] text-gray-500">含税</div>
                            <div className="text-lg font-extrabold tabular-nums text-red-600">
                              {row.taxPrice != null ? `¥${formatMoney(row.taxPrice)}` : ""}
                            </div>
                            {row.netPrice != null && (
                              <div className="mt-1 text-[11px] tabular-nums text-gray-600">
                                不含税：{formatMoney(row.netPrice)}
                              </div>
                            )}
                          </div>

                          <div className="flex shrink-0 items-end gap-2">
                            <div className="w-[110px]">
                              <div className="text-[11px] text-gray-500">吨数</div>
                              <input
                                value={tons}
                                onChange={(e) =>
                                  setTonsByKey((prev) => ({
                                    ...prev,
                                    [row.key]: e.target.value,
                                  }))
                                }
                                inputMode="decimal"
                                placeholder="输入吨数"
                                className="mt-1 h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 outline-none focus:border-blue-500"
                              />
                            </div>
                            <button
                              onClick={() => removeFavorite(row.item.productId, row.item.key)}
                              className="inline-flex h-10 items-center justify-center rounded-full border border-red-200 bg-red-50 px-4 text-xs font-extrabold text-red-600 transition hover:bg-red-100"
                              title="删除收藏"
                            >
                              <Trash2 className="mr-1 h-4 w-4" />
                              删除
                            </button>
                          </div>
                        </div>

                        <div className="flex items-end justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="text-[11px] text-gray-500">吨数</div>
                            <input
                              value={tons}
                              onChange={(e) =>
                                setTonsByKey((prev) => ({
                                  ...prev,
                                  [row.key]: e.target.value,
                                }))
                              }
                              inputMode="decimal"
                              placeholder="输入吨数"
                              className="mt-1 h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 outline-none focus:border-blue-500"
                            />
                          </div>
                          <button
                            onClick={() => removeFavorite(row.item.productId, row.item.key)}
                            className="inline-flex h-10 shrink-0 items-center justify-center rounded-full border border-red-200 bg-red-50 px-4 text-xs font-extrabold text-red-600 transition hover:bg-red-100"
                            title="删除收藏"
                          >
                            <Trash2 className="mr-1 h-4 w-4" />
                            删除
                          </button>
                        </div>

                        <div className="text-[11px] text-gray-400 md:text-right">输入吨数后自动汇总金额</div>
                      </div>
                    </div>

                    {tonValue > 0 && (
                      <div className="mt-4 border-t border-dashed border-gray-200 pt-4">
                        <div className="grid gap-2 sm:grid-cols-2">
                          {rowTaxTotal != null && (
                            <div className="rounded-2xl bg-red-50 px-3 py-3">
                              <div className="text-[11px] font-semibold text-red-500">总含税</div>
                              <div className="mt-1 text-base font-extrabold text-red-600">
                                {formatMoney(rowTaxTotal)} 元
                              </div>
                            </div>
                          )}
                          {rowNetTotal != null && (
                            <div className="rounded-2xl bg-gray-50 px-3 py-3">
                              <div className="text-[11px] font-semibold text-gray-500">总不含税</div>
                              <div className="mt-1 text-base font-extrabold text-gray-900">
                                {formatMoney(rowNetTotal)} 元
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {hasSummary && (
              <div className="mt-5 border-t border-gray-200 pt-5">
                <div className="grid gap-3 md:grid-cols-3">
                  <div className="rounded-2xl bg-gray-50 px-4 py-4">
                    <div className="text-xs font-semibold text-gray-500">汇总重量</div>
                    <div className="mt-1 text-lg font-extrabold text-gray-900">
                      {formatWeight(totals.weight)} 吨
                    </div>
                  </div>
                  <div className="rounded-2xl bg-red-50 px-4 py-4">
                    <div className="text-xs font-semibold text-red-500">含税汇总</div>
                    <div className="mt-1 text-lg font-extrabold text-red-600">
                      {formatMoney(totals.tax)} 元
                    </div>
                  </div>
                  <div className="rounded-2xl bg-gray-50 px-4 py-4">
                    <div className="text-xs font-semibold text-gray-500">不含税汇总</div>
                    <div className="mt-1 text-lg font-extrabold text-gray-900">
                      {formatMoney(totals.net)} 元
                    </div>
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
