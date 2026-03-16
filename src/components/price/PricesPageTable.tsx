// src/components/price/PricesPageTable.tsx
"use client";

import { useEffect, useMemo, useState, useCallback } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import {
  Loader2,
  Search,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Lock,
  Menu,
  X,
} from "lucide-react";
import { getProductCategory } from "@/lib/productCatalog";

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
  pack?: string | null;

  priceTax?: number | null;
  priceNet?: number | null;
  weightPerMeter?: number | null;
  weightPerPiece?: number | null;
  weight?: number | null;
  weightDisplayText?: string | null;

  updatedAt?: string | null;

  is_favorite?: number | boolean | null;
}

type RowRecord = Record<string, unknown>;

function toRecord(value: unknown): RowRecord | null {
  return value && typeof value === "object" ? (value as RowRecord) : null;
}

function readString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function readDisplayValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  const text = String(value).trim();
  if (!text) return "";

  const normalized = text.toLowerCase();
  if (
    normalized === "-" ||
    normalized === "—" ||
    normalized === "null" ||
    normalized === "undefined"
  ) {
    return "";
  }

  return text;
}

function fmtPricePlain(v: unknown) {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return "-";
  return `${n.toLocaleString()}`;
}

function formatWeightNumber(value: number) {
  return value.toFixed(3).replace(/\.?0+$/, "");
}

function getWeightBadgeText(row: RowRecord, code: string): string | null {
  const direct = readDisplayValue(row.weightDisplayText);
  if (direct) return direct;

  const weightPerPiece = Number(row.weightPerPiece);
  if (Number.isFinite(weightPerPiece) && weightPerPiece > 0) {
    return `${formatWeightNumber(weightPerPiece)} kg/支`;
  }

  const category = getProductCategory(code);
  const weightPerMeter = Number(row.weightPerMeter ?? row.weight);
  if (category === "管材" && Number.isFinite(weightPerMeter) && weightPerMeter > 0) {
    return `${formatWeightNumber(weightPerMeter)} kg/米`;
  }

  if (category === "型钢" && Number.isFinite(weightPerMeter) && weightPerMeter > 0) {
    return `${formatWeightNumber(weightPerMeter)} kg/支`;
  }

  return null;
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
  if (!r.ok || !d?.ok) throw new Error(d?.msg || "拉取 matrix 失败");
  return d as {
    ok: true;
    canSeeNet: boolean;
    total: number;
    page: number;
    pageSize: number;
    rows: MatrixRow[];
  };
}

/** 兼容不同字段名：matrix 行 productId */
function getRowProductId(row: unknown) {
  const record = toRecord(row) || {};
  const v = record.productId ?? record.product_id ?? record.productID ?? record.productid ?? 0;
  const n = Number(v);
  if (Number.isFinite(n) && n > 0) return n;

  // ✅ 临时解决方案：基于产品类型映射到产品ID
  const code = readString(record.code);
  const productCodeMap: Record<string, number> = {
    strip_hot: 1,
    strip_galv: 2,
    coil_galv: 3,
    coil_color: 4,
    c_steel: 5,
    z_steel: 6,
    square: 7,
    rect: 8,
    round: 9,
    angle: 10,
    channel: 11,
    h_beam: 12,
    ipe: 13,
  };

  return productCodeMap[code] || 1;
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
}): Promise<{ ok: boolean }> {
  try {
    const res = await fetch("/api/favorites/toggle", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
    });
    const json = (await res.json().catch(() => null)) as { ok?: boolean } | null;
    if (!json?.ok) return { ok: false };
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

/* ============================================================
🍎 Apple-grade UI Tokens (与 HomeClient 统一)
============================================================ */
const UI = {
  H1: "text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.08]",
  Subhead: "text-base sm:text-lg text-gray-600 leading-relaxed",
  SectionTitle: "text-xl md:text-2xl font-extrabold text-gray-900",
  Body: "text-sm md:text-base text-gray-600 leading-relaxed",
  Meta: "text-xs text-gray-500",

  PrimaryBtn:
    "rounded-xl bg-yellow-400 hover:bg-yellow-300 text-black font-bold shadow-lg active:scale-[0.98] transition-all",
  SecondaryBtn:
    "rounded-xl bg-white/10 border border-white/30 text-white hover:bg-white/20 backdrop-blur-md active:scale-[0.98] transition-all",

  Card: "rounded-2xl border border-gray-200 bg-white shadow-sm hover:shadow-md transition",
  CardPad: "p-5",
  CardPadSm: "p-4",

  Pill: "rounded-full bg-gray-900 text-white border border-gray-900 hover:opacity-90 transition",
  PillIdle:
    "rounded-full bg-white border border-gray-200 text-gray-800 hover:bg-yellow-50 transition",
  PillText: "text-[12px] sm:text-sm font-semibold",

  SectionY: "py-14",
};

interface PricesPageTableProps {
  BASE_PRODUCTS: Array<{ code: string; label: string }>;
}

export default function PricesPageTable({ BASE_PRODUCTS }: PricesPageTableProps) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();

  const [selectedCode, setSelectedCode] = useState(() => BASE_PRODUCTS[0]?.code || "strip_hot");
  const [publishedOptions, setPublishedOptions] = useState<Array<{ code: string; label: string }>>(
    []
  );
  const [availableOptions, setAvailableOptions] = useState<Array<{ code: string; label: string }>>(
    []
  );

  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState<RowRecord[]>([]);
  const [total, setTotal] = useState(0);

  // ✅ 前端只保留一个"升序/降序"按钮（对当前页结果做反转）
  const [asc, setAsc] = useState(true);

  const [searchTerm, setSearchTerm] = useState("");
  const [mobileTabMenuOpen, setMobileTabMenuOpen] = useState(false);

  const [page, setPage] = useState(1);
  const pageSize = 80;

  const [, setCanSeeNet] = useState(false);

  /**
   * ✅ 三态：
   * null = 正在检查登录
   * true = 已登录
   * false = 未登录
   */
  const [isLogin, setIsLogin] = useState<boolean | null>(null);

  const catalogOrderMap = useMemo(() => {
    return new Map(BASE_PRODUCTS.map((item, index) => [item.code, index]));
  }, [BASE_PRODUCTS]);

  // ✅ 构造"回跳到当前页"的 next
  const buildNextUrl = useCallback(() => {
    const qs = sp?.toString() || "";
    const current = qs ? `${pathname}?${qs}` : `${pathname}`;
    return current || "/prices";
  }, [pathname, sp]);

  const goLogin = useCallback(() => {
    const next = buildNextUrl();
    router.push(`/login?next=${encodeURIComponent(next)}`);
  }, [router, buildNextUrl]);

  // 检查登录状态
  const checkLogin = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", {
        credentials: "include",
        cache: "no-store",
      });
      if (res.status === 401) {
        setIsLogin(false);
        return;
      }
      const data = (await res.json().catch(() => ({}))) as unknown;
      const record = toRecord(data);
      setIsLogin(!!record?.loggedIn);
    } catch {
      setIsLogin(false);
    }
  }, []);

  useEffect(() => {
    checkLogin();
  }, [checkLogin]);

  useEffect(() => {
    if (BASE_PRODUCTS.length > 0) setSelectedCode(BASE_PRODUCTS[0].code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [BASE_PRODUCTS.length]);

  // 读取已发布产品列表（来自 product 表），按 productType 去重后用于下拉快捷切换
  useEffect(() => {
    let alive = true;

    async function loadPublishedProducts() {
      try {
        const labelMap = new Map(BASE_PRODUCTS.map((p) => [p.code, p.label]));
        const dedup = new Map<string, { code: string; label: string }>();

        let pageNo = 1;
        let totalPages = 1;

        while (pageNo <= totalPages) {
          const res = await fetch(`/api/products?page=${pageNo}&pageSize=100`, {
            cache: "no-store",
            credentials: "include",
          });
          const data = (await res.json().catch(() => ({}))) as {
            ok?: boolean;
            items?: Array<{ productType?: string | null; name?: string | null }>;
            totalPages?: number;
          };
          if (!res.ok || !data?.ok || !Array.isArray(data.items) || !alive) break;

          totalPages = Math.max(1, Number(data.totalPages || 1));
          for (const item of data.items) {
            const code = String(item?.productType || "").trim();
            if (!code || dedup.has(code)) continue;
            const label = labelMap.get(code) || String(item?.name || code).trim() || code;
            dedup.set(code, { code, label });
          }
          pageNo += 1;
        }

        if (!alive) return;
        setPublishedOptions(Array.from(dedup.values()));
      } catch {
        // ignore
      }
    }
    loadPublishedProducts();
    return () => {
      alive = false;
    };
  }, [BASE_PRODUCTS]);

  useEffect(() => {
    let alive = true;

    async function loadAvailableOptions() {
      const candidates =
        publishedOptions.length > 0
          ? publishedOptions
          : BASE_PRODUCTS.map((item) => ({ code: item.code, label: item.label }));

      if (!candidates.length) {
        if (alive) setAvailableOptions([]);
        return;
      }

      try {
        const checks = await Promise.all(
          candidates.map(async (item) => {
            try {
              const usp = new URLSearchParams();
              usp.set("code", item.code);
              usp.set("page", "1");
              usp.set("pageSize", "1");

              const res = await fetch(`/api/public/matrix?${usp.toString()}`, {
                cache: "no-store",
                credentials: "include",
              });
              const data = (await res.json().catch(() => null)) as { ok?: boolean; total?: number } | null;
              if (!res.ok || !data?.ok) return null;
              return Number(data.total || 0) > 0 ? item : null;
            } catch {
              return null;
            }
          })
        );

        if (!alive) return;

        const next = checks.filter((item): item is { code: string; label: string } => !!item);
        setAvailableOptions(next);
      } catch {
        if (!alive) return;
        setAvailableOptions([]);
      }
    }

    loadAvailableOptions();
    return () => {
      alive = false;
    };
  }, [publishedOptions, BASE_PRODUCTS]);

  const tabOptions = useMemo(() => {
    const raw =
      availableOptions.length > 0
      ? availableOptions
      : BASE_PRODUCTS.map((item) => ({ code: item.code, label: item.label }));

    const categoryRank = (code: string) => {
      if (BASE_PRODUCTS.some((item) => item.code === code)) return 0;
      const category = getProductCategory(code);
      if (category === "管材") return 1;
      if (category === "型钢") return 2;
      return 9;
    };

    return [...raw].sort((a, b) => {
      const rankDiff = categoryRank(a.code) - categoryRank(b.code);
      if (rankDiff !== 0) return rankDiff;

      const orderA = catalogOrderMap.get(a.code) ?? Number.MAX_SAFE_INTEGER;
      const orderB = catalogOrderMap.get(b.code) ?? Number.MAX_SAFE_INTEGER;
      if (orderA !== orderB) return orderA - orderB;

      return a.label.localeCompare(b.label, "zh-CN");
    });
  }, [availableOptions, BASE_PRODUCTS, catalogOrderMap]);

  const groupedTabOptions = useMemo(() => {
    const baseCodes = new Set(BASE_PRODUCTS.map((item) => item.code));
    const groups = {
      base: [] as Array<{ code: string; label: string }>,
      pipe: [] as Array<{ code: string; label: string }>,
      steel: [] as Array<{ code: string; label: string }>,
      other: [] as Array<{ code: string; label: string }>,
    };

    for (const item of tabOptions) {
      if (baseCodes.has(item.code)) {
        groups.base.push(item);
        continue;
      }
      const category = getProductCategory(item.code);
      if (category === "管材") {
        groups.pipe.push(item);
        continue;
      }
      if (category === "型钢") {
        groups.steel.push(item);
        continue;
      }
      groups.other.push(item);
    }

    return groups;
  }, [tabOptions, BASE_PRODUCTS]);

  useEffect(() => {
    if (!tabOptions.length) return;
    if (tabOptions.some((item) => item.code === selectedCode)) return;
    setSelectedCode(tabOptions[0].code);
  }, [tabOptions, selectedCode]);

  useEffect(() => {
    setMobileTabMenuOpen(false);
  }, [selectedCode]);

  // ✅ 条件变化回到第一页
  useEffect(() => {
    setPage(1);
  }, [selectedCode, searchTerm]);

  // ✅ 拉行情（依赖 isLogin：避免登录态更新后 canSeeNet 被旧值卡住）
  useEffect(() => {
    let alive = true;

    async function run() {
      if (isLogin === null) return;

      setLoading(true);
      try {
      const d = await fetchMatrix({
        code: selectedCode,
        q: searchTerm.trim(),
        sort: "price",
        page,
        pageSize,
      });
        if (!alive) return;
        let nextRows = (Array.isArray(d.rows) ? d.rows : []).map((r) => toRecord(r) || {});
        if (isLogin === true) {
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
        }
        setRows(nextRows);
        setTotal(Number(d.total || 0));
        setCanSeeNet(!!d.canSeeNet);
      } catch (e) {
        if (!alive) return;
        setRows([]);
        setTotal(0);
        setCanSeeNet(false);
        console.error(e);
      } finally {
        if (alive) setLoading(false);
      }
    }

    run();
    return () => {
      alive = false;
    };
  }, [selectedCode, searchTerm, page, isLogin]);

  const selectedLabel = useMemo(() => {
    return (
      tabOptions.find((p) => p.code === selectedCode)?.label ||
      publishedOptions.find((p) => p.code === selectedCode)?.label ||
      BASE_PRODUCTS.find((p) => p.code === selectedCode)?.label ||
      "行情矩阵"
    );
  }, [selectedCode, tabOptions, publishedOptions, BASE_PRODUCTS]);

  const pageCount = useMemo(() => {
    return total > 0 ? Math.ceil(total / pageSize) : 1;
  }, [total]);

  const visibleRows = useMemo(() => {
    const arr = Array.isArray(rows) ? [...rows] : [];
    return asc ? arr : arr.reverse();
  }, [rows, asc]);

  const columnVisibility = useMemo(() => {
    const hasThickness = rows.some((row) => !!readDisplayValue((toRecord(row) || {}).thickness));
    const hasMaterial = rows.some((row) => !!readDisplayValue((toRecord(row) || {}).material));
    const hasPack = rows.some((row) => !!readDisplayValue((toRecord(row) || {}).pack));

    return { hasThickness, hasMaterial, hasPack };
  }, [rows]);

  const desktopColSpan =
    5 +
    (columnVisibility.hasThickness ? 1 : 0) +
    (columnVisibility.hasMaterial ? 1 : 0) +
    (columnVisibility.hasPack ? 1 : 0);

  const goDetail = (row: unknown) => {
    const record = toRecord(row) || {};
    const slug = record.productSlug ? String(record.productSlug) : "";
    const id = getRowProductId(row);
    const path = slug ? `/products/${slug}` : id ? `/products/p-${id}` : "";
    if (path) router.push(path);
  };

  const toggleFav = useCallback(
    async (row: RowRecord) => {
      if (isLogin !== true) {
        goLogin();
        return;
      }

      const rowKey = String(row?.key || "").trim();
      const productId = getRowProductId(row);
      if (!rowKey || !productId) return;

      const cur = !!row.is_favorite;

      setRows((prev) =>
        prev.map((r) =>
          String(r?.key || "") === rowKey
            ? { ...r, is_favorite: !cur }
            : r
        )
      );

      const res = await apiToggleFavorite({
        productId,
        key: rowKey,
        on: !cur,
        warehouseName: readString(row?.warehouseName) || readString(row?.factory) || null,
      });
      if (!res.ok) {
        setRows((prev) =>
          prev.map((r) =>
            String(r?.key || "") === rowKey
              ? { ...r, is_favorite: cur }
              : r
          )
        );
      }
    },
    [goLogin, isLogin]
  );

  return (
    <main className="min-h-screen bg-white">
      <div className="max-w-7xl mx-auto px-3 sm:px-4 md:px-8 py-6 md:py-10">
        {/* ✅ 一屏只允许一个 H1 */}
        <header className="text-center">
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-[1.08] text-gray-900">
            钢材智能查询
          </h1>
          <p className={`mt-3 mx-auto max-w-[46rem] ${UI.Body} line-clamp-2`}>
            基于实时快照与 LBS 推荐最优发货方案
          </p>
        </header>

        {/* ✅ 品类 Pills（轻信息，不做按钮阵列） */}
        <section className="mt-6">
          <div className={`${UI.Card} p-2`}>
            <div className="flex items-center gap-2 py-1 px-1 md:flex-col md:items-stretch xl:flex-row xl:items-center">
              <div className="hidden min-w-0 flex-1 flex-wrap gap-2 md:flex">
                {[
                  groupedTabOptions.base,
                  groupedTabOptions.pipe,
                  groupedTabOptions.steel,
                  groupedTabOptions.other,
                ]
                  .filter((group) => group.length > 0)
                  .map((group, groupIndex, allGroups) => (
                    <div key={`group-${groupIndex}`} className="flex flex-wrap items-center gap-2">
                      {group.map((prod) => (
                        <button
                          key={prod.code}
                          onClick={() => setSelectedCode(prod.code)}
                          className={`shrink-0 px-3 py-1.5 ${UI.PillText} ${
                            selectedCode === prod.code ? UI.Pill : UI.PillIdle
                          }`}
                          title={prod.label}
                        >
                          {prod.label}
                        </button>
                      ))}
                      {groupIndex < allGroups.length - 1 && (
                        <span className="mx-1 hidden h-5 w-px shrink-0 rounded-full bg-gray-500 2xl:block" />
                      )}
                    </div>
                  ))}
              </div>

              <div className="md:hidden relative flex-1">
                <button
                  type="button"
                  onClick={() => setMobileTabMenuOpen((open) => !open)}
                  className="flex h-10 w-full items-center justify-between rounded-xl border border-gray-200 bg-white px-3 text-sm font-semibold text-gray-800 shadow-sm transition hover:bg-gray-50"
                  aria-expanded={mobileTabMenuOpen}
                  aria-label="打开产品分类菜单"
                >
                  <span className="truncate">{selectedLabel}</span>
                  {mobileTabMenuOpen ? <X size={18} /> : <Menu size={18} />}
                </button>

                {mobileTabMenuOpen && (
                  <div className="absolute left-0 right-0 top-[calc(100%+8px)] z-20 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xl">
                    <div className="max-h-[60vh] overflow-y-auto p-2">
                      {[
                        groupedTabOptions.base,
                        groupedTabOptions.pipe,
                        groupedTabOptions.steel,
                        groupedTabOptions.other,
                      ]
                        .filter((group) => group.length > 0)
                        .map((group, groupIndex) => (
                          <div
                            key={`mobile-group-${groupIndex}`}
                            className={groupIndex > 0 ? "mt-2 border-t border-gray-100 pt-2" : ""}
                          >
                            {group.map((prod) => (
                              <button
                                key={prod.code}
                                type="button"
                                onClick={() => setSelectedCode(prod.code)}
                                className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition ${
                                  selectedCode === prod.code
                                    ? "bg-gray-900 text-white"
                                    : "text-gray-800 hover:bg-gray-50"
                                }`}
                              >
                                <span className="truncate">{prod.label}</span>
                              </button>
                            ))}
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="md:hidden flex w-[148px] shrink-0 items-center gap-2 rounded-2xl border border-gray-200 bg-white px-3 py-2 shadow-sm">
                <span className="mobile-menu-hint-arrow shrink-0 text-base font-bold">←</span>
                <span className="mobile-menu-hint-line h-px flex-1" />
                <span className="shrink-0 text-[13px] font-semibold tracking-[0.02em] text-gray-900">
                  选择品种
                </span>
              </div>

              <select
                className="hidden h-9 self-end rounded-lg border border-gray-200 bg-white px-3 text-sm text-gray-700 outline-none focus:ring-2 focus:ring-blue-500 md:block md:min-w-[168px] md:max-w-[220px] xl:self-auto"
                value={selectedCode}
                onChange={(e) => setSelectedCode(e.target.value)}
                title="已发布产品快捷选择"
              >
                {tabOptions.length === 0 && <option value={selectedCode}>已发布产品</option>}
                {!tabOptions.some((opt) => opt.code === selectedCode) && (
                  <option value={selectedCode}>{selectedLabel || "当前产品"}</option>
                )}

                {groupedTabOptions.base.length > 0 && (
                  <>
                    <option disabled>基础价格类</option>
                    {groupedTabOptions.base.map((opt) => (
                      <option key={opt.code} value={opt.code}>
                        {opt.label}
                      </option>
                    ))}
                  </>
                )}

                {groupedTabOptions.pipe.length > 0 && (
                  <>
                    <option disabled>管类</option>
                    {groupedTabOptions.pipe.map((opt) => (
                      <option key={opt.code} value={opt.code}>
                        {opt.label}
                      </option>
                    ))}
                  </>
                )}

                {groupedTabOptions.steel.length > 0 && (
                  <>
                    <option disabled>型钢类</option>
                    {groupedTabOptions.steel.map((opt) => (
                      <option key={opt.code} value={opt.code}>
                        {opt.label}
                      </option>
                    ))}
                  </>
                )}

                {groupedTabOptions.other.length > 0 && (
                  <>
                    <option disabled>其他</option>
                    {groupedTabOptions.other.map((opt) => (
                      <option key={opt.code} value={opt.code}>
                        {opt.label}
                      </option>
                    ))}
                  </>
                )}
              </select>
            </div>
          </div>
        </section>

        {/* ✅ 主卡片容器（与首页卡片体系统一：rounded-2xl + border + shadow-sm） */}
        <section className="mt-6">
          <div className={`${UI.Card} overflow-hidden`}>
            {/* 顶部工具条 */}
            <div className="px-4 sm:px-5 py-4 bg-gray-50 border-b border-gray-200">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <div className="min-w-0">
                  <h2 className={`${UI.SectionTitle} text-gray-900 truncate`}>
                    {selectedLabel} 行情矩阵
                  </h2>
                  <div className={`mt-1 ${UI.Meta}`}>
                    共 {total} 条 · 第 {page}/{pageCount} 页
                  </div>
                </div>

                <div className="flex items-center justify-between md:justify-end gap-2">
                  {/* ✅ 只保留一个升/降序按钮 */}
                  <button
                    onClick={() => setAsc((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full border text-[12px] sm:text-sm font-semibold bg-white text-gray-800 border-gray-200 hover:bg-gray-50 transition"
                    title={asc ? "当前升序（点一下切换为降序）" : "当前降序（点一下切换为升序）"}
                  >
                    <ArrowUpDown size={16} />
                    {asc ? "升序" : "降序"}
                  </button>

                  {/* 搜索 */}
                  <div className="relative w-full md:w-96">
                    <Search
                      className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400"
                      size={18}
                    />
                    <input
                      placeholder="按型号筛选：355 / 1.2 / 355*2.5"
                      className="w-full pl-11 pr-4 py-2.5 bg-white border border-gray-200 rounded-2xl text-sm outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      inputMode="search"
                    />
                  </div>
                </div>
              </div>
            </div>

            {loading ? (
              <div className="py-20 md:py-28 flex flex-col items-center justify-center">
                <Loader2 className="animate-spin text-blue-600 mb-3" size={42} />
                <p className="text-gray-400 font-extrabold tracking-widest text-sm">
                  正在拉取行情...
                </p>
              </div>
            ) : (
              <>
                {/* ✅ 手机端：卡片列表（苹果式：留白 + 轻边框 + 轻阴影） */}
                <div className="md:hidden p-3 space-y-3">
                  {visibleRows.length > 0 ? (
                    visibleRows.map((row, i) => {
                      const record = toRecord(row) || {};
                      const thickness = readDisplayValue(record.thickness);
                      const spec = String(record.spec ?? "");
                      const weightText = getWeightBadgeText(record, selectedCode);
                      const fav = !!record.is_favorite;
                      const tax = (record.priceTax as number | null | undefined) ?? null;
                      const net = (record.priceNet as number | null | undefined) ?? null;
                      const wh = String(record.warehouseName || "-");
                      const mat = readDisplayValue(record.material);
                      const pack = readDisplayValue(record.pack);

                      return (
                        <div
                          key={`${record.key || record.spec || "row"}-${i}`}
                          className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm active:scale-[0.99] transition"
                          onClick={() => goDetail(row)}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-sm font-extrabold text-gray-900 truncate">
                                {wh}
                              </div>
                              <div className="mt-2 flex flex-wrap gap-2">
                                <span className="inline-flex items-center bg-gray-100 text-gray-800 px-2.5 py-1 rounded-full text-xs font-bold">
                                  {spec || "-"}
                                </span>
                                {weightText && (
                                  <span className="inline-flex items-center rounded-full border border-emerald-100 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                                    {weightText}
                                  </span>
                                )}
                                {columnVisibility.hasThickness && (
                                  <span className="inline-flex items-center bg-gray-100 text-gray-800 px-2.5 py-1 rounded-full text-xs font-bold">
                                    厚 {thickness || "-"}
                                  </span>
                                )}
                                {columnVisibility.hasMaterial && (
                                  <span className="inline-flex items-center bg-slate-50 text-gray-700 px-2.5 py-1 rounded-full text-xs font-bold border border-gray-100">
                                    {mat || "-"}
                                  </span>
                                )}
                                {columnVisibility.hasPack && (
                                  <span className="inline-flex items-center bg-sky-50 text-sky-700 px-2.5 py-1 rounded-full text-xs font-bold border border-sky-100">
                                    {pack || "-"}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <div className="text-[11px] text-gray-500">含税</div>
                              <div className="text-lg font-extrabold text-red-600 tabular-nums">
                                {tax != null ? `¥${fmtPricePlain(tax)}` : "—"}
                              </div>
                              <div className="mt-1 text-[11px] text-gray-600 tabular-nums">
                                不含税：
                                {isLogin ? (net != null ? fmtPricePlain(net) : "—") : "登录"}
                              </div>
                            </div>
                          </div>

                          <div className="mt-3 flex items-center justify-between gap-2">
                            <div className="text-[11px] text-gray-400">点卡片进入详情页</div>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleFav(row);
                              }}
                              className={[
                                "inline-flex items-center justify-center px-4 py-2 rounded-full text-xs font-extrabold border transition",
                                fav
                                  ? "bg-red-50 text-red-600 border-red-200 active:bg-red-100"
                                  : "bg-white text-gray-700 border-gray-200 active:border-blue-200 active:text-blue-700",
                              ].join(" ")}
                            >
                              {fav ? "已藏" : "收藏"}
                            </button>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="py-16 text-center text-gray-300 font-extrabold text-lg">
                      暂无该品种的实时报价记录
                    </div>
                  )}

                  {/* ✅ 手机端分页（统一按钮体系：主按钮黄） */}
                  {total > 0 && (
                    <div className="pt-2 pb-1">
                      <div className="flex items-center justify-center gap-3">
                        <button
                          disabled={page <= 1}
                          onClick={() => setPage((p) => Math.max(1, p - 1))}
                          className={`inline-flex items-center gap-2 px-4 py-2 ${UI.PrimaryBtn} text-sm disabled:opacity-40 disabled:cursor-not-allowed`}
                        >
                          <ChevronLeft size={18} />
                          上一页
                        </button>
                        <button
                          disabled={page >= pageCount}
                          onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
                          className={`inline-flex items-center gap-2 px-4 py-2 ${UI.PrimaryBtn} text-sm disabled:opacity-40 disabled:cursor-not-allowed`}
                        >
                          下一页
                          <ChevronRight size={18} />
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* ✅ 桌面端：表格 */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left">
                    <thead className="bg-white">
                      <tr className={`border-b border-gray-100 ${UI.Meta}`}>
                        <th className="px-6 py-4">仓库</th>
                        <th className="px-6 py-4 text-center">规格</th>
                        {columnVisibility.hasThickness && (
                          <th className="px-6 py-4 text-center">厚度</th>
                        )}
                        {columnVisibility.hasMaterial && (
                          <th className="px-6 py-4 text-center">材质</th>
                        )}
                        {columnVisibility.hasPack && (
                          <th className="px-6 py-4 text-center">支/件</th>
                        )}
                        <th className="px-6 py-4 text-right">含税价</th>
                        <th className="px-6 py-4 text-right">不含税价</th>
                        <th className="px-6 py-4 text-center">收藏</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-gray-100">
                      {visibleRows.length > 0 ? (
                        visibleRows.map((row, i) => {
                          const record = toRecord(row) || {};
                          const thickness = readDisplayValue(record.thickness);
                          const spec = String(record.spec ?? "");
                          const weightText = getWeightBadgeText(record, selectedCode);
                          const warehouseName = readString(record.warehouseName) || "-";
                          const material = readDisplayValue(record.material);
                          const pack = readDisplayValue(record.pack);
                          const fav = !!record.is_favorite;

                          return (
                            <tr
                              key={`${record.key || record.spec || "row"}-${i}`}
                              className="hover:bg-yellow-50/60 transition cursor-pointer"
                              onClick={() => goDetail(row)}
                            >
                              <td className="px-6 py-5">
                                <div className="font-semibold text-gray-900">
                                  {warehouseName}
                                </div>
                              </td>

                              <td className="px-6 py-5 text-center">
                                <span className="inline-flex items-center px-3 py-1.5 rounded-2xl bg-gray-100 text-sm font-semibold text-gray-800">
                                  {spec || "-"}
                                </span>
                                {weightText ? (
                                  <span className="ml-2 inline-flex items-center rounded-full border border-emerald-100 bg-emerald-50 px-3 py-1.5 text-sm font-semibold text-emerald-700">
                                    {weightText}
                                  </span>
                                ) : null}
                              </td>

                              {columnVisibility.hasThickness && (
                                <td className="px-6 py-5 text-center">
                                  <span className="inline-flex items-center px-3 py-1.5 rounded-2xl bg-gray-50 border border-gray-200 text-sm font-semibold text-gray-800">
                                    {thickness || "-"}
                                  </span>
                                </td>
                              )}

                              {columnVisibility.hasMaterial && (
                                <td className="px-6 py-5 text-center">
                                  <span className="text-sm text-gray-600 font-semibold">
                                    {material || "-"}
                                  </span>
                                </td>
                              )}

                              {columnVisibility.hasPack && (
                                <td className="px-6 py-5 text-center">
                                  <span className="text-sm text-sky-700 font-semibold">
                                    {pack || "-"}
                                  </span>
                                </td>
                              )}

                              <td className="px-6 py-5 text-right">
                                <span className="text-base font-extrabold text-red-600">
                                  {fmtPricePlain(record.priceTax)}
                                  <span className="ml-1 text-xs font-semibold text-gray-500">
                                    元/吨
                                  </span>
                                </span>
                              </td>

                              <td className="px-6 py-5 text-right">
                                {isLogin ? (
                                  <span className="text-base font-extrabold text-gray-900">
                                    {fmtPricePlain(record.priceNet)}
                                    <span className="ml-1 text-xs font-semibold text-gray-500">
                                      元/吨
                                    </span>
                                  </span>
                                ) : (
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      goLogin();
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] bg-gray-50 border border-gray-200 text-gray-600 hover:bg-gray-100"
                                  >
                                    <Lock size={12} />
                                    登录查看
                                  </button>
                                )}
                              </td>

                              <td
                                className="px-6 py-5 text-center"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleFav(row);
                                  }}
                                  className={[
                                    "inline-flex items-center justify-center px-3 py-1.5 rounded-full text-xs font-bold border transition",
                                    fav
                                      ? "bg-red-50 text-red-600 border-red-200 hover:bg-red-100"
                                      : "bg-white text-gray-600 border-gray-200 hover:border-blue-200 hover:text-blue-700",
                                  ].join(" ")}
                                >
                                  {fav ? "已藏" : "收藏"}
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td
                            colSpan={desktopColSpan}
                            className="py-20 text-center text-gray-300 font-extrabold text-lg"
                          >
                            暂无该品种的实时报价记录
                          </td>
                        </tr>
                      )}

                      {/* ✅ 桌面端分页（主按钮黄） */}
                      {total > 0 && (
                        <tr>
                          <td colSpan={desktopColSpan} className="px-6 py-6">
                            <div className="flex items-center justify-center gap-3">
                              <button
                                disabled={page <= 1}
                                onClick={() => setPage((p) => Math.max(1, p - 1))}
                                className={`px-5 py-2 ${UI.PrimaryBtn} text-sm disabled:opacity-40 disabled:cursor-not-allowed`}
                              >
                                上一页
                              </button>
                              <button
                                disabled={page >= pageCount}
                                onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
                                className={`px-5 py-2 ${UI.PrimaryBtn} text-sm disabled:opacity-40 disabled:cursor-not-allowed`}
                              >
                                下一页
                              </button>
                            </div>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </section>

        {/* no-scrollbar */}
        <style jsx>{`
          .no-scrollbar::-webkit-scrollbar {
            display: none;
          }
          .no-scrollbar {
            -ms-overflow-style: none;
            scrollbar-width: none;
          }
        `}</style>
      </div>
    </main>
  );
}
