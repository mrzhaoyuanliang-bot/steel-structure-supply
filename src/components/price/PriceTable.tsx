// src/components/price/PriceTable.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpDown, Clock, Loader2, Search } from "lucide-react";

type SortKey = "price" | "updated";

interface MatrixRow {
  key: string;
  productId: number | null;
  productSlug?: string | null;

  warehouseName?: string | null;
  factory?: string | null;

  spec?: string | null;
  thickness?: number | string | null;
  material?: string | null;

  priceTax?: number | null;
  priceNet?: number | null;

  updatedAt?: string | null;

  is_favorite?: number | boolean | null;
}

type RowRecord = Record<string, unknown>;

function toRecord(value: unknown): RowRecord | null {
  return value && typeof value === "object" ? (value as RowRecord) : null;
}

function pickThickness(row: unknown) {
  const record = toRecord(row);
  const v = record?.thickness;
  if (v === null || v === undefined) return "";
  const s = String(v).trim();
  return s;
}

function fmtMoney(v: unknown) {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return "—";
  return `￥${n.toLocaleString()}`;
}

async function fetchMatrix(params: {
  code: string;
  q: string;
  sort: SortKey;
  page: number;
  pageSize: number;
}) {
  const usp = new URLSearchParams();
  usp.set("code", params.code);
  if (params.q) usp.set("q", params.q);
  usp.set("sort", params.sort);
  usp.set("page", String(params.page));
  usp.set("pageSize", String(params.pageSize));

  const r = await fetch(`/api/public/matrix?${usp.toString()}`, {
    cache: "no-store",
    credentials: "include",
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d?.ok) throw new Error(d?.msg || "加载 matrix 失败");
  return d as {
    ok: true;
    canSeeNet: boolean;
    total: number;
    page: number;
    pageSize: number;
    rows: MatrixRow[];
  };
}

async function apiCheckFavoriteBatch(keys: string[]): Promise<Record<string, true> | null> {
  try {
    const list = (keys || []).map((k) => String(k || "").trim()).filter(Boolean);
    if (!list.length) return {};

    const res = await fetch("/api/favorites/check-batch", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ keys: list }),
      cache: "no-store",
    });
    if (res.status === 401) return null;
    const json = (await res.json().catch(() => null)) as
      | { ok: boolean; set?: Record<string, true> }
      | null;
    if (!json?.ok || !json.set) return {};
    return json.set;
  } catch {
    return {};
  }
}

async function apiToggleFavorite(payload: {
  productId: number;
  key: string;
  on: boolean;
  warehouseName?: string | null;
}): Promise<{ ok: boolean; status: number }> {
  try {
    const res = await fetch("/api/favorites/toggle", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
    });
    const json = (await res.json().catch(() => null)) as { ok?: boolean } | null;
    return { ok: !!json?.ok, status: res.status };
  } catch {
    return { ok: false, status: 500 };
  }
}

type DisplayRow = {
  key: string;
  productId: number;
  specification: string | null;
  thickness: string | null;
  material: string | null;
  warehouseName: string | null;
  factory: string | null;
  taxPrice: number | null;
  netPrice: number | null;
  updateTime: string | null;
  is_favorite: boolean;
};

export default function PriceTable({
  userId,
  productType,
  showNetPrice = false,
}: {
  userId?: number; // 兼容老调用：这里不再依赖 userId
  productType?: string; // ✅ 这里应传产品 code（例如 strip_hot）
  showNetPrice?: boolean;
}) {
  void userId;

  const router = useRouter();

  const code = String(productType || "").trim();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [rows, setRows] = useState<MatrixRow[]>([]);
  const [total, setTotal] = useState(0);
  const [canSeeNet, setCanSeeNet] = useState(false);

  const [sortKey, setSortKey] = useState<SortKey>("price");
  const [searchTerm, setSearchTerm] = useState("");

  const [page, setPage] = useState(1);
  const pageSize = 60;

  // ✅ 输入变化回到第一页
  useEffect(() => {
    setPage(1);
  }, [code, sortKey, searchTerm]);

  // ✅ 拉取 matrix（分页/搜索/排序在 API 做）
  const load = async () => {
    if (!code) {
      setRows([]);
      setTotal(0);
      setCanSeeNet(false);
      setLoading(false);
      setError("缺少 productType(code)");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const d = await fetchMatrix({
        code,
        q: searchTerm.trim(),
        sort: sortKey,
        page,
        pageSize,
      });

      let nextRows = d.rows || [];
      const favSet = await apiCheckFavoriteBatch(
        nextRows.map((r) => String(r?.key || "").trim()).filter(Boolean)
      );
      if (favSet) {
        nextRows = nextRows.map((r) => {
          const k = String(r?.key || "").trim();
          if (!k) return r;
          return { ...r, is_favorite: !!favSet[k] };
        });
      }
      setRows(nextRows);
      setTotal(Number(d.total || 0));
      setCanSeeNet(!!d.canSeeNet);
    } catch (e: unknown) {
      setRows([]);
      setTotal(0);
      setCanSeeNet(false);
      setError(e instanceof Error ? e.message : "加载失败，请稍后再试");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let aborted = false;

    (async () => {
      if (aborted) return;
      await load();
    })();

    // ✅ 收藏变化时刷新（可选）
    const onFav = () => {
      load().catch(() => {});
    };
    window.addEventListener("gxt_favorite_changed", onFav);

    return () => {
      aborted = true;
      window.removeEventListener("gxt_favorite_changed", onFav);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, sortKey, searchTerm, page]);

  const showNet = showNetPrice && canSeeNet;

  const pageCount = useMemo(() => {
    return total > 0 ? Math.ceil(total / pageSize) : 1;
  }, [total]);

  const tableRows = useMemo<DisplayRow[]>(() => {
    return (rows || []).map((r) => {
      const record = toRecord(r) || {};
      const key = String(record.key || "").trim();
      const productId = Number(record.productId ?? 0);
      const spec = String(record.spec ?? "").trim();
      const thickness = pickThickness(record);
      const material = String(record.material ?? "").trim();
      const wh = String(record.warehouseName ?? "").trim();
      const factory = String(record.factory ?? "").trim();
      const tax = (record.priceTax as number | null | undefined) ?? null;
      const net = (record.priceNet as number | null | undefined) ?? null;
      const updatedAt = (record.updatedAt as string | null | undefined) ?? null;

      return {
        key,
        productId,
        specification: spec || null,
        thickness: thickness || null,
        material: material || null,
        warehouseName: wh || null,
        factory: factory || null,
        taxPrice: tax,
        netPrice: net,
        updateTime: updatedAt,
        is_favorite: Boolean(record.is_favorite),
      };
    });
  }, [rows]);

  const toggleFav = async (row: DisplayRow) => {
    const rowKey = String(row.key || "").trim();
    const pid = Number(row.productId || 0);
    if (!rowKey || !pid) return;

    const cur = !!row.is_favorite;

    setRows((prev) =>
      prev.map((r) =>
        String(r?.key || "") === rowKey ? { ...r, is_favorite: !cur } : r
      )
    );

    const res = await apiToggleFavorite({
      productId: pid,
      key: rowKey,
      on: !cur,
      warehouseName: row.warehouseName || row.factory || null,
    });
    if (res.status === 401) {
      const next =
        typeof window !== "undefined"
          ? window.location.pathname + window.location.search + window.location.hash
          : "/prices";
      router.push(`/login?next=${encodeURIComponent(next)}`);
      return;
    }
    if (!res.ok) {
      setRows((prev) =>
        prev.map((r) =>
          String(r?.key || "") === rowKey ? { ...r, is_favorite: cur } : r
        )
      );
    }
  };

  if (loading) {
    return (
      <div className="text-center py-8 text-gray-500 flex items-center justify-center gap-2">
        <Loader2 className="animate-spin" size={18} />
        正在加载价格数据…
      </div>
    );
  }

  if (error) return <div className="text-center py-6 text-red-500">❌ {error}</div>;

  if (!tableRows.length)
    return <div className="text-center py-6 text-gray-400">暂无数据，请上传或刷新页面。</div>;

  return (
    <div className="rounded-xl bg-white shadow-md p-4 border border-gray-100">
      {/* 顶部工具条 */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-4">
        <div className="text-xs text-gray-500 font-semibold">
          共 {total} 条，当前第 {page}/{pageCount} 页
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setSortKey("price")}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-black border transition-all ${
              sortKey === "price"
                ? "bg-gray-900 text-white border-gray-900"
                : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"
            }`}
            title="按含税价从低到高"
          >
            <ArrowUpDown size={14} />
            低价优先
          </button>

          <button
            onClick={() => setSortKey("updated")}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-black border transition-all ${
              sortKey === "updated"
                ? "bg-gray-900 text-white border-gray-900"
                : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"
            }`}
            title="按更新时间从新到旧"
          >
            <Clock size={14} />
            最新优先
          </button>

          <div className="relative w-full md:w-80">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
            <input
              placeholder="搜索规格/厚度/仓库/材质…"
              className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500 transition-all"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full text-center text-sm">
          <thead className="bg-gray-100 text-gray-700 font-semibold">
            <tr>
              <th className="py-2 px-4">仓库</th>
              <th className="py-2 px-4">规格</th>
              <th className="py-2 px-4">厚度</th>
              <th className="py-2 px-4">材质</th>
              <th className="py-2 px-4 text-green-700">含税价</th>
              {showNet && <th className="py-2 px-4 text-blue-700">不含税价</th>}
              <th className="py-2 px-4">更新时间</th>
              <th className="py-2 px-4">收藏</th>
            </tr>
          </thead>

          <tbody>
            {tableRows.map((r) => (
              <tr
                key={r.key || `${r.productId}-${r.specification}-${r.thickness}`}
                className="border-t hover:bg-gray-50 transition-all"
              >
                <td className="py-2 px-4 font-semibold text-gray-900">{r.warehouseName ?? "—"}</td>
                <td className="py-2 px-4">{r.specification ?? "—"}</td>
                <td className="py-2 px-4">{r.thickness ?? "—"}</td>
                <td className="py-2 px-4">{r.material ?? "—"}</td>

                <td className="py-2 px-4 text-green-700 font-medium">{fmtMoney(r.taxPrice)}</td>

                {showNet && (
                  <td className="py-2 px-4 text-gray-700 font-medium">{fmtMoney(r.netPrice)}</td>
                )}

                <td className="py-2 px-4 text-gray-500 text-sm">
                  {r.updateTime ? String(r.updateTime).slice(0, 10) : "—"}
                </td>

                <td className="py-2 px-4">
                  {r.productId > 0 && r.key ? (
                    <button
                      onClick={() => toggleFav(r)}
                      className={[
                        "inline-flex items-center justify-center px-3 py-1.5 rounded-full text-xs font-bold border transition",
                        r.is_favorite
                          ? "bg-red-50 text-red-600 border-red-200 hover:bg-red-100"
                          : "bg-white text-gray-600 border-gray-200 hover:border-blue-200 hover:text-blue-700",
                      ].join(" ")}
                    >
                      {r.is_favorite ? "已藏" : "收藏"}
                    </button>
                  ) : (
                    <span className="text-xs text-red-500">缺 key</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 分页 */}
      {total > 0 && (
        <div className="flex items-center justify-center gap-3 mt-4">
          <button
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="px-4 py-2 rounded-lg font-black text-xs border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            上一页
          </button>
          <button
            disabled={page >= pageCount}
            onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
            className="px-4 py-2 rounded-lg font-black text-xs border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            下一页
          </button>
        </div>
      )}

      <p className="text-gray-400 text-xs mt-3 text-center">
        * 报价仅供参考，含税价为含13%增值税出厂价，实际成交价请以实时沟通为准。
      </p>
    </div>
  );
}
