"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronRight, FileSpreadsheet, Heart, Lock, Trash2 } from "lucide-react";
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
};

function formatMoney(v?: number | null) {
  if (v === null || v === undefined) return "";
  const n = Number(v);
  if (!Number.isFinite(n)) return "";
  return n.toLocaleString("zh-CN");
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
              登录后可快速查看收藏规格的含税价、不含税价，并进入详情页继续询价。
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
            <div className="text-lg font-extrabold text-gray-900">登录后可查看收藏报价清单</div>
            <div className="mt-4 grid gap-3 text-sm text-gray-600">
              <div className="rounded-2xl border border-gray-200 px-4 py-3">
                一页查看仓库、规格、材质和价格
              </div>
              <div className="rounded-2xl border border-gray-200 px-4 py-3">
                支持删除收藏或进入详情继续查价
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

      const materialRaw = q?.material || parsedKey?.material || "";
      const material = materialRaw === "UNDEFINED" ? "" : materialRaw;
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
        taxPrice: toRoundedPrice(q?.priceTax ?? item.taxPrice ?? null),
        netPrice: toRoundedPrice(q?.priceNet ?? item.netPrice ?? null),
      };
    });
  }, [favorites, quoteByKey]);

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
            <div>
              <h1 className="text-3xl font-extrabold text-gray-900">我的收藏</h1>
              <p className="mt-2 text-sm text-gray-500">
                用列表查看当前收藏的仓库、规格和最新报价。
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() => router.push("/favorites/estimate")}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <FileSpreadsheet size={16} />
                生成采购测算单
              </button>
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
          <div className="divide-y divide-gray-100 md:hidden">
            {rows.map((row) => (
              <div key={row.key || `${row.item.productId}-${row.index}`} className="p-4">
                <div className="flex items-start justify-between gap-3">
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

                    <div className="mt-3 rounded-2xl bg-gray-50 px-3 py-3">
                      <div className="text-xs font-semibold text-gray-500">仓库</div>
                      <div className="mt-1 text-sm font-semibold text-gray-900">
                        {row.warehouseName || "未标注"}
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                      <div className="rounded-2xl border border-gray-200 px-3 py-3">
                        <div className="text-xs font-semibold text-gray-500">规格</div>
                        <div className="mt-1 font-semibold text-gray-900 break-all">
                          {row.spec || "-"}
                        </div>
                      </div>
                      <div className="rounded-2xl border border-gray-200 px-3 py-3">
                        <div className="text-xs font-semibold text-gray-500">厚度</div>
                        <div className="mt-1 font-semibold text-gray-900">{row.thickness || "-"}</div>
                      </div>
                      <div className="rounded-2xl border border-gray-200 px-3 py-3">
                        <div className="text-xs font-semibold text-gray-500">材质</div>
                        <div className="mt-1 font-semibold text-gray-900 break-all">
                          {row.material || "-"}
                        </div>
                      </div>
                      <div className="rounded-2xl border border-gray-200 px-3 py-3">
                        <div className="text-xs font-semibold text-gray-500">不含税价</div>
                        <div className="mt-1 font-semibold text-gray-900">
                          {row.netPrice != null ? `${formatMoney(row.netPrice)} 元/吨` : "-"}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 rounded-2xl bg-red-50 px-3 py-3">
                      <div className="text-xs font-semibold text-red-500">含税价</div>
                      <div className="mt-1 text-lg font-extrabold text-red-600">
                        {row.taxPrice != null ? `${formatMoney(row.taxPrice)} 元/吨` : "-"}
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={() => removeFavorite(row.item.productId, row.item.key)}
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-red-500 hover:bg-red-50 hover:text-red-600"
                    title="取消收藏"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[1080px] text-sm">
              <thead className="border-b border-gray-200 bg-gray-100">
                <tr>
                  <th className="px-4 py-4 text-left font-bold text-gray-900">序号</th>
                  <th className="px-4 py-4 text-left font-bold text-gray-900">仓库</th>
                  <th className="px-4 py-4 text-left font-bold text-gray-900">产品名称</th>
                  <th className="px-4 py-4 text-left font-bold text-gray-900">规格</th>
                  <th className="px-4 py-4 text-left font-bold text-gray-900">厚度</th>
                  <th className="px-4 py-4 text-left font-bold text-gray-900">材质</th>
                  <th className="px-4 py-4 text-right font-bold text-gray-900">含税价</th>
                  <th className="px-4 py-4 text-right font-bold text-gray-900">不含税价</th>
                  <th className="px-4 py-4 text-center font-bold text-gray-900">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map((row) => (
                  <tr key={row.key || `${row.item.productId}-${row.index}`} className="hover:bg-gray-50">
                    <td className="px-4 py-4 text-gray-600">{row.index}</td>
                    <td className="px-4 py-4 whitespace-nowrap text-gray-900">{row.warehouseName}</td>
                    <td className="px-4 py-4 min-w-[180px]">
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
                    <td className="px-4 py-4 whitespace-nowrap text-gray-900">{row.spec}</td>
                    <td className="px-4 py-4 whitespace-nowrap text-gray-900">{row.thickness}</td>
                    <td className="px-4 py-4 whitespace-nowrap text-gray-900">{row.material}</td>
                    <td className="px-4 py-4 whitespace-nowrap text-right font-bold text-red-600">
                      {row.taxPrice != null ? `${formatMoney(row.taxPrice)} 元/吨` : ""}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-right font-semibold text-gray-900">
                      {row.netPrice != null ? `${formatMoney(row.netPrice)} 元/吨` : ""}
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
            </table>
          </div>
        </div>
      </div>
    </main>
  );
}
