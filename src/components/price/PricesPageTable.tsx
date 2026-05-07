// src/components/price/PricesPageTable.tsx
"use client";

import { useEffect, useMemo, useState, useCallback } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Loader2, Search, ArrowUpDown, ChevronLeft, ChevronRight, Menu, X } from "lucide-react";
import {
  getParseStrategy,
  getProductCategory,
  shouldShowPriceTableWeight,
} from "@/lib/productCatalog";
import {
  renderPriceSpecWithThickness,
  shouldShowSeparateThicknessColumn,
} from "@/lib/priceSpecDisplay";
import { buildLocalProductSeoPath, getPrimaryLocalSeoAreas } from "@/lib/seo/localProductSeo";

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

function getWeightBadgeText(row: RowRecord): string | null {
  const direct = readDisplayValue(row.weightDisplayText);
  if (direct) return direct;

  const weightPerPiece = Number(row.weightPerPiece);
  if (Number.isFinite(weightPerPiece) && weightPerPiece > 0) {
    return `${formatWeightNumber(weightPerPiece)} kg/支`;
  }

  return null;
}

function toNumOrNull(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function sameNum(a: number, b: number, eps = 1e-6) {
  return Math.abs(a - b) <= eps;
}

function splitSpecParts(specRaw: unknown) {
  return String(specRaw || "")
    .trim()
    .replace(/[×xX]/g, "*")
    .replace(/\s+/g, "")
    .split("*")
    .map((part) => part.trim())
    .filter(Boolean);
}

function compareSquareRectSpec(aRaw: unknown, bRaw: unknown) {
  const aParts = splitSpecParts(aRaw);
  const bParts = splitSpecParts(bRaw);
  const aNums = aParts.map((part) => toNumOrNull(part));
  const bNums = bParts.map((part) => toNumOrNull(part));

  if (
    aNums.length < 2 ||
    bNums.length < 2 ||
    aNums.some((n) => n === null) ||
    bNums.some((n) => n === null)
  ) {
    return 0;
  }

  const a1 = aNums[0] as number;
  const a2 = aNums[1] as number;
  const b1 = bNums[0] as number;
  const b2 = bNums[1] as number;

  const aMin = Math.min(a1, a2);
  const aMax = Math.max(a1, a2);
  const bMin = Math.min(b1, b2);
  const bMax = Math.max(b1, b2);

  const aIsSquare = sameNum(aMin, aMax);
  const bIsSquare = sameNum(bMin, bMax);
  if (aIsSquare !== bIsSquare) return aIsSquare ? -1 : 1;

  if (!sameNum(aMin, bMin)) return aMin - bMin;
  if (!sameNum(aMax, bMax)) return aMax - bMax;

  return 0;
}

function parseRoundPipeSpecOrder(specRaw: unknown): number | null {
  const spec = String(specRaw || "")
    .trim()
    .replace(/[×xX]/g, "*")
    .replace(/\s+/g, "");
  if (!spec) return null;

  const normalized = spec
    .replace(/吋/g, "寸")
    .replace(/寸半/g, "1.5寸")
    .replace(/寸2/g, ".2寸")
    .replace(/寸5/g, ".5寸");

  const fenMatch = normalized.match(/^([0-9]+(?:\.[0-9]+)?)分$/);
  if (fenMatch) {
    const fen = Number(fenMatch[1]);
    return Number.isFinite(fen) ? fen / 8 : null;
  }

  const cunMatch = normalized.match(/^([0-9]+(?:\.[0-9]+)?)寸$/);
  if (cunMatch) {
    const cun = Number(cunMatch[1]);
    return Number.isFinite(cun) ? cun : null;
  }

  const mm = toNumOrNull(normalized);
  if (mm !== null && mm > 0) return mm / 33.7;

  return null;
}

function compareSpecValue(strategy: string | undefined, aRaw: unknown, bRaw: unknown) {
  if (strategy === "AB_C") {
    const diff = compareSquareRectSpec(aRaw, bRaw);
    if (diff !== 0) return diff;
  }

  if (strategy === "MAX_MIN") {
    const aOrder = parseRoundPipeSpecOrder(aRaw);
    const bOrder = parseRoundPipeSpecOrder(bRaw);
    if (aOrder !== null && bOrder !== null && !sameNum(aOrder, bOrder)) return aOrder - bOrder;
    if (aOrder !== null && bOrder === null) return -1;
    if (aOrder === null && bOrder !== null) return 1;
  }

  const aParts = splitSpecParts(aRaw);
  const bParts = splitSpecParts(bRaw);
  const maxLen = Math.max(aParts.length, bParts.length);

  for (let i = 0; i < maxLen; i += 1) {
    const a = aParts[i] || "";
    const b = bParts[i] || "";
    const an = toNumOrNull(a);
    const bn = toNumOrNull(b);

    if (an !== null && bn !== null && !sameNum(an, bn)) return an - bn;
    if (a !== b) return a.localeCompare(b, "zh-CN", { numeric: true });
  }

  return 0;
}

function compareThicknessValue(aRaw: unknown, bRaw: unknown) {
  const a = toNumOrNull(aRaw);
  const b = toNumOrNull(bRaw);

  if (a !== null && b !== null && !sameNum(a, b)) return a - b;
  if (a !== null && b === null) return -1;
  if (a === null && b !== null) return 1;

  return String(aRaw || "").localeCompare(String(bRaw || ""), "zh-CN", { numeric: true });
}

function compareRowsForDisplay(strategy: string | undefined, a: RowRecord, b: RowRecord) {
  const specDiff = compareSpecValue(strategy, a.spec, b.spec);
  if (specDiff !== 0) return specDiff;

  const thicknessDiff = compareThicknessValue(a.thickness, b.thickness);
  if (thicknessDiff !== 0) return thicknessDiff;

  const materialDiff = String(a.material || "").localeCompare(String(b.material || ""), "zh-CN", {
    numeric: true,
  });
  if (materialDiff !== 0) return materialDiff;

  const warehouseDiff = String(a.warehouseName || "").localeCompare(
    String(b.warehouseName || ""),
    "zh-CN",
    { numeric: true }
  );
  if (warehouseDiff !== 0) return warehouseDiff;

  const priceA = toNumOrNull(a.priceTax) ?? Number.MAX_SAFE_INTEGER;
  const priceB = toNumOrNull(b.priceTax) ?? Number.MAX_SAFE_INTEGER;
  if (priceA !== priceB) return priceA - priceB;

  return String(a.key || "").localeCompare(String(b.key || ""), "zh-CN", { numeric: true });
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
    const json = (await res.json().catch(() => null)) as {
      ok: boolean;
      set?: Record<string, true>;
    } | null;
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
              const data = (await res.json().catch(() => null)) as {
                ok?: boolean;
                total?: number;
              } | null;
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

  const localSeoAreas = useMemo(() => getPrimaryLocalSeoAreas(4), []);

  const pageCount = useMemo(() => {
    return total > 0 ? Math.ceil(total / pageSize) : 1;
  }, [total]);

  const visibleRows = useMemo(() => {
    const arr = Array.isArray(rows) ? [...rows] : [];
    const strategy = getParseStrategy(selectedCode);
    arr.sort((a, b) => compareRowsForDisplay(strategy, a, b));
    return asc ? arr : arr.reverse();
  }, [rows, asc, selectedCode]);

  const columnVisibility = useMemo(() => {
    const hasThickness = rows.some((row) => {
      const thickness = readDisplayValue((toRecord(row) || {}).thickness);
      return shouldShowSeparateThicknessColumn(selectedCode, thickness);
    });
    const hasMaterial = rows.some((row) => !!readDisplayValue((toRecord(row) || {}).material));
    const hasPack = rows.some((row) => !!readDisplayValue((toRecord(row) || {}).pack));

    return { hasThickness, hasMaterial, hasPack };
  }, [rows, selectedCode]);
  const allowWeightDisplay = shouldShowPriceTableWeight(selectedCode);
  const showDesktopWeightColumn =
    allowWeightDisplay && visibleRows.some((row) => !!getWeightBadgeText(toRecord(row) || {}));

  const desktopGridTemplate = [
    "minmax(0,2fr)",
    "minmax(0,2.6fr)",
    ...(columnVisibility.hasThickness ? ["minmax(88px,1fr)"] : []),
    ...(showDesktopWeightColumn ? ["minmax(112px,1.2fr)"] : []),
    ...(columnVisibility.hasMaterial ? ["minmax(88px,1fr)"] : []),
    ...(columnVisibility.hasPack ? ["minmax(88px,1fr)"] : []),
    "minmax(120px,2fr)",
    "minmax(88px,1fr)",
    "minmax(88px,1fr)",
  ].join(" ");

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
        prev.map((r) => (String(r?.key || "") === rowKey ? { ...r, is_favorite: !cur } : r))
      );

      const res = await apiToggleFavorite({
        productId,
        key: rowKey,
        on: !cur,
        warehouseName: readString(row?.warehouseName) || readString(row?.factory) || null,
      });
      if (!res.ok) {
        setRows((prev) =>
          prev.map((r) => (String(r?.key || "") === rowKey ? { ...r, is_favorite: cur } : r))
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

        <section className="mt-5">
          <div className="mx-auto flex max-w-4xl flex-wrap justify-center gap-2">
            {localSeoAreas.map((area) => (
              <Link
                key={area.slug}
                href={buildLocalProductSeoPath(area.slug, selectedCode)}
                className="rounded-full border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm font-semibold text-gray-700 hover:border-green-200 hover:bg-green-50"
              >
                {area.label}
                {selectedLabel}价格表
              </Link>
            ))}
          </div>
        </section>

        {/* ✅ 品类选择：桌面端紧凑分组，手机端下拉 */}
        <section className="mt-6">
          <div className={`${UI.Card} overflow-visible md:overflow-hidden`}>
            <div className="hidden p-4 md:block">
              <div className="flex items-center justify-between gap-4 border-b border-gray-100 pb-3">
                <div>
                  <div className="text-sm font-extrabold text-gray-950">选择品种</div>
                  <div className="mt-1 text-xs text-gray-500">当前：{selectedLabel}</div>
                </div>
                <div className="rounded-full border border-gray-200 bg-gray-50 px-3 py-1 text-xs font-bold text-gray-500">
                  {tabOptions.length} 个可查品种
                </div>
              </div>

              <div className="mt-3 space-y-3">
                {[
                  { label: "主营", items: groupedTabOptions.base },
                  { label: "管材", items: groupedTabOptions.pipe },
                  { label: "型钢", items: groupedTabOptions.steel },
                  { label: "其他", items: groupedTabOptions.other },
                ]
                  .filter((group) => group.items.length > 0)
                  .map((group) => (
                    <div
                      key={group.label}
                      className="grid grid-cols-[52px_minmax(0,1fr)] items-start gap-3"
                    >
                      <div className="pt-1 text-xs font-extrabold text-gray-400">{group.label}</div>
                      <div className="flex flex-wrap gap-2">
                        {group.items.map((prod) => (
                          <button
                            key={prod.code}
                            type="button"
                            onClick={() => setSelectedCode(prod.code)}
                            className={`inline-flex h-8 max-w-[180px] items-center rounded-full border px-3 text-[13px] font-bold transition ${
                              selectedCode === prod.code
                                ? "border-gray-950 bg-gray-950 text-white shadow-sm"
                                : "border-gray-200 bg-gray-50 text-gray-700 hover:border-yellow-300 hover:bg-yellow-50 hover:text-gray-950"
                            }`}
                            title={prod.label}
                          >
                            <span className="truncate">{prod.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
              </div>
            </div>

            <div className="flex items-center gap-2 p-2 md:hidden">
              <div className="relative flex-1">
                <button
                  type="button"
                  onClick={() => setMobileTabMenuOpen((open) => !open)}
                  className="relative flex h-10 w-full items-center justify-center rounded-xl border border-gray-200 bg-white px-3 pr-11 text-sm font-semibold text-gray-800 shadow-sm transition hover:bg-gray-50"
                  aria-expanded={mobileTabMenuOpen}
                  aria-label="打开产品分类菜单"
                >
                  <span className="block max-w-full truncate text-center">{selectedLabel}</span>
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2">
                    {mobileTabMenuOpen ? <X size={18} /> : <Menu size={18} />}
                  </span>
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

              <div
                className="flex w-[148px] shrink-0 items-center gap-2 rounded-2xl border border-gray-200 bg-white px-3 py-2 shadow-sm"
                role="button"
                tabIndex={0}
                onClick={() => setMobileTabMenuOpen((open) => !open)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setMobileTabMenuOpen((open) => !open);
                  }
                }}
              >
                <span className="mobile-menu-hint-arrow shrink-0 text-base font-bold">←</span>
                <span className="mobile-menu-hint-line h-px flex-1" />
                <span className="shrink-0 text-[13px] font-semibold tracking-[0.02em] text-gray-900">
                  选择品种
                </span>
              </div>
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
                <div className="md:hidden space-y-3">
                  {visibleRows.length > 0 ? (
                    visibleRows.map((row, i) => {
                      const record = toRecord(row) || {};
                      const thickness = readDisplayValue(record.thickness);
                      const spec = String(record.spec ?? "");
                      const weightText = allowWeightDisplay ? getWeightBadgeText(record) : null;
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
                                  {renderPriceSpecWithThickness({
                                    productType: selectedCode,
                                    spec,
                                    thickness,
                                    fallback: "-",
                                  })}
                                </span>
                                {columnVisibility.hasThickness && (
                                  <span className="inline-flex items-center bg-gray-100 text-gray-800 px-2.5 py-1 rounded-full text-xs font-bold">
                                    厚度 {thickness || "-"}
                                  </span>
                                )}
                                {columnVisibility.hasPack && (
                                  <span className="inline-flex items-center bg-sky-50 text-sky-700 px-2.5 py-1 rounded-full text-xs font-bold border border-sky-100">
                                    {pack || "-"}
                                  </span>
                                )}
                                {columnVisibility.hasMaterial && (
                                  <span className="inline-flex items-center bg-slate-50 text-gray-700 px-2.5 py-1 rounded-full text-xs font-bold border border-gray-100">
                                    {mat || "-"}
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
                            <div className="min-w-0">
                              {weightText ? (
                                <span className="inline-flex items-center rounded-full border border-emerald-100 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                                  理论重量 {weightText}
                                </span>
                              ) : null}
                            </div>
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

                {/* ✅ 桌面端：与详情页价格表统一 */}
                <div className="hidden md:block rounded-2xl border border-gray-100 overflow-hidden">
                  <div
                    className="grid bg-gray-50 text-xs text-gray-500 font-semibold px-4 py-3 gap-x-3"
                    style={{ gridTemplateColumns: desktopGridTemplate }}
                  >
                    <div>仓库</div>
                    <div>规格</div>
                    {columnVisibility.hasThickness && <div>厚度</div>}
                    {showDesktopWeightColumn && <div>理论重量</div>}
                    {columnVisibility.hasMaterial && <div>材质</div>}
                    {columnVisibility.hasPack && <div>支/件</div>}
                    <div className="text-right">含税价</div>
                    <div className="text-right">不含税</div>
                    <div className="text-right">收藏</div>
                  </div>

                  <div className="divide-y divide-gray-100">
                    {visibleRows.length > 0 ? (
                      visibleRows.map((row, i) => {
                        const record = toRecord(row) || {};
                        const thickness = readDisplayValue(record.thickness);
                        const spec = String(record.spec ?? "");
                        const displaySpec = renderPriceSpecWithThickness({
                          productType: selectedCode,
                          spec,
                          thickness,
                          fallback: "-",
                        });
                        const weightText = allowWeightDisplay ? getWeightBadgeText(record) : null;
                        const warehouseName = readString(record.warehouseName) || "-";
                        const material = readDisplayValue(record.material);
                        const pack = readDisplayValue(record.pack);
                        const fav = !!record.is_favorite;
                        const tax = (record.priceTax as number | null | undefined) ?? null;
                        const net = (record.priceNet as number | null | undefined) ?? null;

                        return (
                          <div
                            key={`${record.key || record.spec || "row"}-${i}`}
                            className="grid px-4 py-3 text-sm hover:bg-blue-50/40 transition cursor-pointer gap-x-3"
                            style={{ gridTemplateColumns: desktopGridTemplate }}
                            onClick={() => goDetail(row)}
                            title="点击进入详情页"
                          >
                            <div className="font-semibold text-gray-900 truncate">
                              {warehouseName}
                            </div>
                            <div>
                              <span className="inline-flex items-center bg-gray-100 text-gray-800 px-2 py-1 rounded-full text-xs font-bold">
                                {displaySpec}
                              </span>
                              {!showDesktopWeightColumn && weightText ? (
                                <span className="ml-2 inline-flex items-center rounded-full border border-emerald-100 bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-700">
                                  {weightText}
                                </span>
                              ) : null}
                            </div>
                            {columnVisibility.hasThickness && (
                              <div>
                                <span className="inline-flex items-center bg-gray-100 text-gray-800 px-2 py-1 rounded-full text-xs font-bold">
                                  {thickness || "-"}
                                </span>
                              </div>
                            )}
                            {showDesktopWeightColumn && (
                              <div>
                                {weightText ? (
                                  <span className="inline-flex items-center rounded-full border border-emerald-100 bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-700">
                                    {weightText}
                                  </span>
                                ) : (
                                  <span className="text-gray-300">—</span>
                                )}
                              </div>
                            )}
                            {columnVisibility.hasMaterial && (
                              <div className="font-semibold text-gray-700 truncate">
                                {material || "-"}
                              </div>
                            )}
                            {columnVisibility.hasPack && (
                              <div className="font-semibold text-sky-700 truncate">
                                {pack || "-"}
                              </div>
                            )}
                            <div className="text-right font-extrabold text-red-600 tabular-nums">
                              {tax != null ? `¥${fmtPricePlain(tax)}` : "—"}
                            </div>
                            <div className="text-right text-xs text-gray-600 tabular-nums">
                              {isLogin ? (net != null ? fmtPricePlain(net) : "—") : "登录"}
                            </div>
                            <div className="text-right">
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
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="px-4 py-10 text-center text-sm text-gray-500">
                        暂无该品种的实时报价记录
                      </div>
                    )}
                  </div>
                </div>

                {total > 0 && (
                  <div className="hidden md:flex items-center justify-center gap-3 pt-4">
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
                )}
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
