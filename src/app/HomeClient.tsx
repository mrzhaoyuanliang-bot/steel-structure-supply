// src/app/HomeClient.tsx
"use client";

import type { ComponentType } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import dynamic from "next/dynamic";
import {
  ArrowRight,
  ShieldCheck,
  Truck,
  FileCheck2,
  Factory,
  Lock,
  ArrowUpDown,
  ChevronRight,

  // ✅ 新增：你这段需要的图标
  Layers,
  Ruler,
  Wrench,
  MapPin,
  Clock,
  CheckCircle2,
} from "lucide-react";

// --- 引入详情页标准的行为监测 Hooks ---
import useViewTimeTracker from "@/hooks/useViewTimeTracker";
import useProductClick from "@/hooks/useProductClick";

import TypingTagline from "@/components/TypingTagline";
import SectionTitle from "@/components/SectionTitle";
import {
  BASE_PRICE_PRODUCTS,
  PRODUCT_CATALOG,
  getProductBrowseCategories,
  getProductBrowseCategory,
  getProductCategory,
} from "@/lib/productCatalog";

// ✅ 新右侧栏：价格涨跌 + 指数（通用组件）
import PriceDeltaPanel, { type PriceDeltaGroup } from "@/components/market/PriceDeltaPanel";
import SxtIndexPanel, { type SxtIndexData } from "@/components/market/SxtIndexPanel";
import { formatDateInShanghai } from "@/lib/date";

/* ============================================================
🧠 动态路径解析与类型定义
============================================================ */
const resolveUrl = (u?: string | null) => {
  let s = (u || "").trim();
  if (!s) return "";

  s = s.replace(/^public\//, "/");
  s = s.replace(/^\/public\//, "/");

  if (s.startsWith("http://") || s.startsWith("https://")) return s;
  return s.startsWith("/") ? s : `/${s}`;
};

type BannerRow = { image_url: string; title?: string; link_url?: string };
type NewsItem = { id: number | null; title: string; date: string | null; desc: string };
type BasePriceProduct = { code?: string; label?: string };
type HeroCategoryPill = { key: string; label: string };
type SiteSettings = {
  company_name?: string | null;
  site_name?: string | null;
  banner_title?: string | null;
  banner_subtitle?: string | null;
  bannerTitle?: string | null;
  bannerSubtitle?: string | null;
  slogan?: string | null;
};
type ProjectItem = {
  id?: number | string | null;
  code?: string | null;
  name?: string | null;
  summary?: string | null;
  href?: string | null;
  mainImageUrl?: string | null;
};

type HomeBootstrapResponse = {
  ok?: boolean;
  priceRows?: HomePriceRow[];
  projects?: ProjectItem[];
};

type PublishedProductLite = {
  id?: number | null;
  name?: string | null;
  productType?: string | null;
};

function buildProductsPageHref(productType?: string | null) {
  const code = String(productType || "").trim();
  if (!code) return "/products";

  const catalogItem = PRODUCT_CATALOG.find((item) => String(item.code || "").trim() === code);
  const category = catalogItem
    ? getProductBrowseCategory({ code: catalogItem.code, category: catalogItem.category })
    : null;

  const params = new URLSearchParams();
  if (category) params.set("category", category);
  params.set("type", code);

  return `/products?${params.toString()}`;
}

/**
 * ✅ 首页快照行（兼容两套字段）：
 * - 新统一：spec / priceTax / priceNet / updatedAt / key
 * - 旧版本：spec / taxPrice / netPrice / updatedAt / (key/k)
 */
export type HomePriceRow = {
  productId: number;
  productName: string;
  productType?: string | null;

  // ✅ 关键：后端统一快照的真实 key（用于精准收藏）
  key?: string | null;
  k?: string | null;
  favoriteKey?: string | null;
  favorite_key?: string | null;

  // 统一字段
  spec?: string;
  priceTax?: number;
  priceNet?: number | null;

  // 旧字段（兼容）
  taxPrice?: number;
  netPrice?: number | null;

  factory?: string | null;
  updatedAt?: string | null;
  href: string;

  width?: number | string | null;
  thickness?: number | string | null;
  material?: string | null;
};

function pickProductIdFromHref(href?: string | null): number {
  const s = (href || "").trim();
  if (!s) return 0;

  let m = s.match(/\/products\/p-(\d+)/i);
  if (m?.[1]) return Number(m[1]) || 0;

  m = s.match(/\/products\/(\d+)(\b|\/|\?)/i);
  if (m?.[1]) return Number(m[1]) || 0;

  return 0;
}

function parseSpecFallback(spec?: string | null): {
  thickness: string | null;
  width: string | null;
  material: string | null;
} {
  const s0 = String(spec || "").trim();
  if (!s0 || s0 === "—") return { thickness: null, width: null, material: null };

  const s = s0.replace(/[xX＊*]/g, "×");

  // ✅ 带钢常见写法：145×1.2、145*1.2、145x1.2（宽×厚）
  const m = s.match(/(\d+(?:\.\d+)?)\s*×\s*(\d+(?:\.\d+)?)/);
  const width = m?.[1] ? m[1] : null;
  const thickness = m?.[2] ? m[2] : null;

  const mat = s.match(/\b(Q\d{3}[A-Z]?)\b/i);
  const material = mat?.[1] ? mat[1].toUpperCase() : null;

  return { thickness, width, material };
}

/** ✅ 只展示，不计算：不 round，不 toFixed。 */
function formatPriceDisplay(v: unknown): string {
  if (v === null || v === undefined) return "--";
  if (typeof v === "string") {
    const s = v.trim();
    return s || "--";
  }
  const n = Number(v);
  if (!Number.isFinite(n)) return "--";
  if (Math.abs(n - Math.round(n)) < 1e-9) return String(Math.round(n));
  return String(n);
}

/* ============================================================
✅ 登录态（server: /api/auth/me）
============================================================ */
function useIsLoggedIn() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    let alive = true;

    const check = async () => {
      try {
        const r = await fetch("/api/auth/me", {
          credentials: "include",
          cache: "no-store",
        });
        if (r.status === 401) {
          if (!alive) return;
          setIsLoggedIn(false);
          setAuthReady(true);
          return;
        }
        const d = (await r.json().catch(() => null)) as { loggedIn?: boolean } | null;
        if (!alive) return;
        setIsLoggedIn(Boolean(d?.loggedIn));
      } catch {
        if (!alive) return;
        setIsLoggedIn(false);
      } finally {
        if (!alive) return;
        setAuthReady(true);
      }
    };

    check();

    const onVis = () => {
      if (document.visibilityState === "visible") check();
    };

    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", onVis);

    return () => {
      alive = false;
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  return { isLoggedIn, authReady };
}

function getCurrentPathWithQuery() {
  if (typeof window === "undefined") return "/";
  return `${window.location.pathname}${window.location.search || ""}${window.location.hash || ""}`;
}

/* ============================================================
骨架屏与组件懒加载
============================================================ */
const AboutSkeleton = () => (
  <motion.div
    className="relative w-full h-[300px] flex items-center justify-center bg-gradient-to-r from-gray-100 via-gray-200 to-gray-100 animate-pulse rounded-2xl overflow-hidden shadow-inner"
    initial={{ opacity: 0 }}
    animate={{ opacity: 1 }}
    transition={{ duration: 0.5 }}
  >
    <motion.div
      className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent"
      animate={{ x: ["-100%", "100%"] }}
      transition={{ repeat: Infinity, duration: 2.8, ease: "easeInOut" }}
    />
    <motion.h3
      className="text-3xl md:text-4xl font-bold text-gray-400 tracking-widest select-none"
      initial={{ opacity: 0.3, scale: 0.98 }}
      animate={{ opacity: [0.3, 0.6, 0.3], scale: [0.98, 1.02, 0.98] }}
      transition={{ repeat: Infinity, duration: 2.8, ease: "easeInOut" }}
    >
      钢信通
    </motion.h3>
  </motion.div>
);

const AboutLazy = dynamic(() => import("@/components/About"), {
  loading: () => (
    <div className="flex flex-col items-center justify-center w-full">
      <AboutSkeleton />
      <p className="mt-3 text-gray-400 text-sm animate-pulse select-none">
        正在加载公司简介模块，请稍候...
      </p>
    </div>
  ),
});

function NewsSectionLazy() {
  const [news, setNews] = useState<NewsItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !loaded) {
          fetch("/api/public/news?limit=6", { cache: "no-store" })
            .then((res) => res.json())
            .then((data) => {
              const rows = Array.isArray(data?.data) ? data.data : [];
              const mapped: NewsItem[] = rows.map((raw) => {
                const item = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
                return {
                  id: typeof item.id === "number" ? item.id : null,
                  title: String(item.title || "未命名新闻"),
                  date: item.createdAt
                    ? String(item.createdAt)
                    : item.date
                      ? String(item.date)
                      : null,
                  desc: String(item.description || item.content || ""),
                };
              });
              setNews(mapped);
            })
            .catch(() => setNews([]))
            .finally(() => setLoaded(true));
        }
      },
      { rootMargin: "480px 0px 480px 0px", threshold: 0.01 }
    );

    io.observe(el);
    return () => io.disconnect();
  }, [loaded]);

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      transition={{ duration: 1.0 }}
      viewport={{ once: true }}
    >
      <SectionTitle title="钢铁资讯 · 最新动态" />
      <section className="gxt-container py-14 grid md:grid-cols-3 gap-6">
        {!loaded ? (
          Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="h-[190px] rounded-2xl bg-gradient-to-r from-gray-100 via-gray-200 to-gray-100 animate-pulse"
            />
          ))
        ) : news.length > 0 ? (
          news.slice(0, 3).map((item, idx) => (
            <Link
              key={idx}
              href={item?.id ? `/news/${item.id}` : "/news"}
              className="group rounded-2xl border border-gray-200 bg-white p-5 shadow-sm hover:shadow-md transition"
            >
              <div className="text-xs text-gray-500">
                {item.date ? formatDateInShanghai(item.date) : "—"}
              </div>
              <h3 className="mt-2 text-base font-extrabold text-gray-900 group-hover:text-blue-700 transition line-clamp-2">
                {item.title}
              </h3>
              <p className="mt-2 text-sm text-gray-600 leading-relaxed line-clamp-3">
                {item.desc || "暂无摘要"}
              </p>
              <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-blue-700 group-hover:underline">
                阅读更多 <ArrowRight size={14} />
              </span>
            </Link>
          ))
        ) : (
          <p className="text-center text-gray-500 col-span-3">暂无最新资讯</p>
        )}
      </section>
    </motion.div>
  );
}

/* ============================================================
行情快照 Tabs 定义
✅ 已去掉“全部”
============================================================ */
type SnapshotTab = { key: string; label: string };
const SNAPSHOT_TABS: SnapshotTab[] = (
  Array.isArray(BASE_PRICE_PRODUCTS) ? BASE_PRICE_PRODUCTS : []
).map((p) => {
  const item = p as BasePriceProduct;
  return {
    key: String(item.code || "").trim(),
    label: String(item.label || "").trim(),
  };
});

/* ============================================================
右侧栏 API 映射
============================================================ */
type RightSidebarState = {
  priceUpdatedAt?: string;
  priceGroups?: PriceDeltaGroup[];
  indexData?: SxtIndexData;
  note?: string;
};

function getShanghaiDateParts(date: Date) {
  const parts = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const pick = (type: string) => parts.find((part) => part.type === type)?.value || "";
  return {
    year: pick("year"),
    month: pick("month"),
    day: pick("day"),
    hour: pick("hour"),
    minute: pick("minute"),
  };
}

function formatTimeCN(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";

  const current = getShanghaiDateParts(new Date());
  const target = getShanghaiDateParts(d);
  const time = `${target.hour}:${target.minute}`;
  const sameDay =
    current.year === target.year && current.month === target.month && current.day === target.day;

  if (sameDay) return `今天 ${time}`;
  return `${target.year}/${target.month}/${target.day} ${time}`;
}

function safeNum(v: unknown, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function filterUpdatedPriceGroups(groups?: PriceDeltaGroup[]): PriceDeltaGroup[] {
  return (groups || [])
    .map((group) => ({
      ...group,
      items: (group.items || [])
        .filter((item) => Number(item.delta) !== 0)
        .sort((a, b) => Math.abs(Number(b.delta) || 0) - Math.abs(Number(a.delta) || 0)),
    }))
    .filter((group) => group.items.length > 0);
}

function buildMarketInsights(indexData?: SxtIndexData, priceGroups?: PriceDeltaGroup[]): string[] {
  const activeGroups = filterUpdatedPriceGroups(priceGroups);
  const movers = activeGroups
    .flatMap((group) =>
      (group.items || []).map((item) => ({
        productName: group.productName,
        warehouse: item.warehouse,
        delta: Number(item.delta) || 0,
      }))
    )
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));

  const lines: string[] = [];
  const pct = Number(indexData?.changePct || 0);

  if (!movers.length) {
    lines.push("今天暂无新的仓库报价更新，右侧不再重复显示 0 涨跌，当前先以左侧主报价表为准。");
  } else {
    const topMover = movers[0];
    const topProducts = Array.from(new Set(movers.slice(0, 3).map((item) => item.productName)));
    lines.push(
      `今天共有 ${activeGroups.length} 个品种出现报价更新，异动主要集中在 ${topProducts.join("、")}。`
    );
    lines.push(
      `${topMover.productName}${topMover.warehouse} ${topMover.delta > 0 ? "上调" : "下调"} ${Math.abs(topMover.delta)} 元/吨，是当前最明显的仓库变动。`
    );
  }

  if (indexData) {
    if (pct > 0.2) {
      lines.push(
        `钢信通指数日内上涨 ${pct.toFixed(1)}%，市场情绪偏强，但仍要继续核对真实成交跟进。`
      );
    } else if (pct < -0.2) {
      lines.push(
        `钢信通指数日内回落 ${Math.abs(pct).toFixed(1)}%，短线偏谨慎，建议优先盯住实际有更新的仓库。`
      );
    } else {
      lines.push("钢信通指数整体波动不大，当前更像局部仓库调整，而不是全面行情切换。");
    }
  }

  return lines;
}

/* ============================================================
✅ 行情快照：左侧表格排序（默认按宽→厚）
============================================================ */
function toWidthNum(v: unknown): number | null {
  const n = Number(String(v ?? "").trim());
  if (!Number.isFinite(n)) return null;
  return Math.trunc(n);
}
function toThickNum(v: unknown): number | null {
  const n = Number(String(v ?? "").trim());
  if (!Number.isFinite(n)) return null;
  return n;
}

// ✅ 用于判断多段规格最后一段是否已经是厚度（避免重复拼）
function sameNum(a: unknown, b: unknown) {
  const na = Number(String(a ?? "").trim());
  const nb = Number(String(b ?? "").trim());
  if (!Number.isFinite(na) || !Number.isFinite(nb)) return false;
  return Math.abs(na - nb) < 1e-9;
}

// ✅ 规格展示：与厚度列拆分，避免重复显示厚度
function renderSpecPretty(width?: string | null, thickness?: string | null, fallbackSpec?: string) {
  const raw = (fallbackSpec || "—").replace(/[xX＊*]/g, "×");
  const parts = raw
    .split("×")
    .map((s) => s.trim())
    .filter(Boolean);
  const w = String(width ?? "").trim();
  const t = String(thickness ?? "").trim();

  if (t && parts.length >= 2) {
    const last = parts[parts.length - 1];
    if (sameNum(last, t)) return parts.slice(0, -1).join("×");
  }

  if (w && !raw) return w;
  return raw;
}

function normalizeRightSidebarNote(note?: string): string | undefined {
  const text = String(note || "").trim();
  if (!text) return undefined;
  // 屏蔽技术错误文案，避免把底层异常直接展示到首页卡片中
  if (/pool is closed|prisma|sql|mysql|database|timeout|econn/i.test(text)) {
    return undefined;
  }
  return text;
}

/* ============================================================
苹果级：本页统一视觉 Token
============================================================ */
const UI = {
  // Typography（5 层级）
  H1: "text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.08]",
  Subhead: "text-base sm:text-lg text-white/90 leading-relaxed",
  SectionTitle: "text-xl md:text-2xl font-extrabold text-gray-900",
  Body: "text-sm md:text-base text-gray-600 leading-relaxed",
  Meta: "text-xs text-gray-500",

  // Buttons（2 种）
  PrimaryBtn:
    "rounded-xl bg-yellow-400 hover:bg-yellow-300 text-black font-bold shadow-lg active:scale-[0.98] transition-all",
  SecondaryBtn:
    "rounded-xl bg-white/10 border border-white/30 text-white hover:bg-white/20 backdrop-blur-md active:scale-[0.98] transition-all",

  // Cards
  Card: "rounded-2xl border border-gray-200 bg-white shadow-sm hover:shadow-md transition",
  CardPad: "p-5",
  CardPadSm: "p-4",

  // Pills
  Pill: "rounded-full bg-black/20 border border-white/20 text-white/90 hover:bg-black/30 transition backdrop-blur-sm",
  PillText: "text-[12px] sm:text-sm font-semibold",

  // Section spacing
  SectionY: "py-14",
};

/* ============================================================
首页主组件
============================================================ */
export default function HomeClient({
  settings,
  banners = [],
  priceRows = [],
  projects = [],
}: {
  settings: SiteSettings;
  banners?: BannerRow[];
  priceRows?: HomePriceRow[];
  projects?: ProjectItem[];
}) {
  const router = useRouter();
  const [resolvedPriceRows, setResolvedPriceRows] = useState<HomePriceRow[]>(priceRows);
  const [resolvedProjects, setResolvedProjects] = useState<ProjectItem[]>(projects);
  const [publishedProductTags, setPublishedProductTags] = useState<
    Array<{ label: string; type: string }>
  >([]);
  const [homeDataLoading, setHomeDataLoading] = useState(
    (priceRows?.length || 0) === 0 && (projects?.length || 0) === 0
  );
  const hasInitialHomeData = (priceRows?.length || 0) > 0 || (projects?.length || 0) > 0;

  // ✅ 默认选中第一个主营品类（已去掉“全部”）
  const [snapshotTab, setSnapshotTab] = useState<SnapshotTab>(
    SNAPSHOT_TABS[0] || { key: "", label: "主营" }
  );

  // ✅ 左侧快照：只留一个“升/降序”按钮（默认降序）
  const [snapshotDir, setSnapshotDir] = useState<"asc" | "desc">("desc");

  const { isLoggedIn, authReady } = useIsLoggedIn();

  const catalogOrderMap = useMemo(() => {
    return new Map(BASE_PRICE_PRODUCTS.map((item, index) => [item.code, index]));
  }, []);

  useViewTimeTracker(0);
  const { trackProductClick } = useProductClick();

  const [rightState, setRightState] = useState<RightSidebarState>({});

  useEffect(() => {
    setResolvedPriceRows(Array.isArray(priceRows) ? priceRows : []);
  }, [priceRows]);

  useEffect(() => {
    setResolvedProjects(Array.isArray(projects) ? projects : []);
  }, [projects]);

  useEffect(() => {
    if (hasInitialHomeData) {
      setHomeDataLoading(false);
      return;
    }

    let alive = true;
    setHomeDataLoading(true);

    fetch("/api/home/bootstrap", { cache: "no-store" })
      .then((res) => res.json())
      .then((raw: unknown) => {
        const data =
          raw && typeof raw === "object"
            ? (raw as HomeBootstrapResponse)
            : ({} as HomeBootstrapResponse);
        if (!alive || !data?.ok) return;

        setResolvedPriceRows(Array.isArray(data.priceRows) ? data.priceRows : []);
        setResolvedProjects(Array.isArray(data.projects) ? data.projects : []);
      })
      .catch(() => {})
      .finally(() => {
        if (!alive) return;
        setHomeDataLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [hasInitialHomeData]);

  useEffect(() => {
    let alive = true;

    async function loadPublishedProductTags() {
      try {
        const labelMap = new Map(
          PRODUCT_CATALOG.map((p) => [String(p.code || "").trim(), String(p.label || "").trim()])
        );
        const dedup = new Map<string, { label: string; type: string }>();
        let pageNo = 1;
        let totalPages = 1;

        while (pageNo <= totalPages) {
          const res = await fetch(`/api/products?page=${pageNo}&pageSize=100`, {
            cache: "no-store",
          });
          const data = (await res.json().catch(() => ({}))) as {
            ok?: boolean;
            items?: PublishedProductLite[];
            totalPages?: number;
          };
          if (!res.ok || !data?.ok || !Array.isArray(data.items)) break;

          totalPages = Math.max(1, Number(data.totalPages || 1));

          for (const raw of data.items) {
            const type = String(raw?.productType || "").trim();
            if (!type || dedup.has(type)) continue;
            const label = labelMap.get(type) || String(raw?.name || type).trim() || type;
            dedup.set(type, { label, type });
          }

          pageNo += 1;
        }

        if (!alive) return;

        const categoryRank = (code: string) => {
          if (BASE_PRICE_PRODUCTS.some((item) => item.code === code)) return 0;
          const category = getProductCategory(code);
          if (category === "管材") return 1;
          if (category === "型钢") return 2;
          return 9;
        };

        const next = Array.from(dedup.values())
          .sort((a, b) => {
            const rankDiff = categoryRank(a.type) - categoryRank(b.type);
            if (rankDiff !== 0) return rankDiff;

            const orderA = catalogOrderMap.get(a.type) ?? Number.MAX_SAFE_INTEGER;
            const orderB = catalogOrderMap.get(b.type) ?? Number.MAX_SAFE_INTEGER;
            if (orderA !== orderB) return orderA - orderB;

            return a.label.localeCompare(b.label, "zh-CN");
          })
          .slice(0, 12);

        setPublishedProductTags(next);
      } catch {
        if (!alive) return;
        setPublishedProductTags([]);
      }
    }

    loadPublishedProductTags();
    return () => {
      alive = false;
    };
  }, [catalogOrderMap]);

  useEffect(() => {
    let alive = true;

    fetch("/api/market/right-sidebar", { cache: "no-store" })
      .then((res) => res.json())
      .then((dataRaw) => {
        const data =
          dataRaw && typeof dataRaw === "object" ? (dataRaw as Record<string, unknown>) : null;
        if (!alive) return;

        if (!data?.ok) {
          setRightState({
            note: typeof data?.error === "string" ? data.error : "右侧栏接口返回异常",
          });
          return;
        }

        // ✅ 右侧涨跌：兼容多种字段名（delta/priceChange/today-prev），并自动补 percent/trend
        const rawMoves = Array.isArray(data?.moves) ? data.moves : [];
        const priceGroups: PriceDeltaGroup[] = rawMoves
          .map((rawGroup) => {
            const g =
              rawGroup && typeof rawGroup === "object" ? (rawGroup as Record<string, unknown>) : {};
            const productName = String(g.productName || g.productType || "").trim();

            const rawItems = Array.isArray(g.warehouses)
              ? g.warehouses
              : Array.isArray(g.items)
                ? g.items
                : [];

            const items = rawItems
              .map((rawItem) => {
                const it =
                  rawItem && typeof rawItem === "object"
                    ? (rawItem as Record<string, unknown>)
                    : {};
                const warehouse = String(it.warehouseName || it.warehouse || "").trim();

                const today = safeNum(
                  it.todayPrice ?? it.marketPrice ?? it.today ?? it.priceToday,
                  0
                );
                const prev = safeNum(it.prevPrice ?? it.basePrice ?? it.prev ?? it.pricePrev, 0);

                const deltaRaw =
                  it.delta ??
                  it.priceChange ??
                  it.change ??
                  (Number.isFinite(today) && Number.isFinite(prev) ? today - prev : 0);

                const delta = safeNum(deltaRaw, 0);

                const changePercentRaw =
                  it.changePercent ?? it.pct ?? (prev ? (delta / prev) * 100 : 0);

                const changePercent = safeNum(changePercentRaw, 0);

                const trendRaw = typeof it.trend === "string" ? it.trend : "";
                const trend: "up" | "down" | "flat" =
                  trendRaw === "up" || trendRaw === "down" || trendRaw === "flat"
                    ? trendRaw
                    : delta > 0
                      ? "up"
                      : delta < 0
                        ? "down"
                        : "flat";

                return {
                  warehouse,
                  delta,
                  marketPrice: today,
                  basePrice: prev,
                  changePercent,
                  trend,
                };
              })
              .filter((x) => x.warehouse);

            return {
              productName: productName || "—",
              items,
            };
          })
          .filter((g) => g.items.length);

        const idxRaw =
          data?.index && typeof data.index === "object"
            ? (data.index as Record<string, unknown>)
            : null;
        const indexData: SxtIndexData | undefined = idxRaw
          ? {
              title: "钢信通指数（基准=1000）",
              startDate: String(idxRaw.baseDay || idxRaw.baseDate || "—"),
              value: safeNum(idxRaw.point, 1000),
              changePct: safeNum(idxRaw.today, 0),
              series7d: (Array.isArray(idxRaw.series7d) ? idxRaw.series7d : [])
                .map((point) => {
                  const row =
                    point && typeof point === "object" ? (point as Record<string, unknown>) : {};
                  return {
                    label: String(row.label || ""),
                    value: safeNum(row.value, 0),
                  };
                })
                .filter((point) => point.label && point.value > 0),
              subIndexes: (Array.isArray(idxRaw.components) ? idxRaw.components : []).map((c) => {
                const comp = c && typeof c === "object" ? (c as Record<string, unknown>) : {};
                return {
                  name: String(comp.productName || ""),
                  pct: safeNum(comp.pct, 0),
                };
              }),
              sourceText: "",
            }
          : undefined;

        setRightState({
          priceUpdatedAt: formatTimeCN(data?.asOf ? String(data.asOf) : null),
          priceGroups,
          indexData,
          note: typeof data?.note === "string" ? data.note : undefined,
        });
      })
      .catch(() => {
        if (!alive) return;
        setRightState({ note: "右侧栏接口请求失败" });
      });

    return () => {
      alive = false;
    };
  }, []);

  const goLoginWithNext = (nextPath?: string) => {
    const next = nextPath || getCurrentPathWithQuery();
    router.push(`/login?next=${encodeURIComponent(next)}`);
  };

  const handleTrackAndGo = (
    id: number,
    name: string,
    href: string,
    spec: string = "标准规格",
    source: string
  ) => {
    const pid = Number(id) || pickProductIdFromHref(href) || 0;

    trackProductClick({
      productId: pid,
      productName: name,
      spec: spec,
      sourcePage: source,
    });

    router.push(href);
  };

  const bannerTitle: string =
    settings?.banner_title ||
    settings?.bannerTitle ||
    settings?.company_name ||
    settings?.site_name ||
    "天津市钢信通商贸有限公司";
  const bannerSubtitle: string = settings?.banner_subtitle || settings?.bannerSubtitle || "";

  // ✅ H1 规则：统一 5 层级；长标题轻微收敛
  const h1Class = useMemo(() => {
    const len = (bannerTitle || "").length;
    if (len >= 20) {
      return "text-[30px] sm:text-[34px] md:text-[36px] lg:text-[40px] font-bold leading-[1.2]";
    }
    return "text-[32px] sm:text-[36px] md:text-[40px] font-bold leading-[1.2]";
  }, [bannerTitle]);

  const DEFAULT_HERO = "/images/hero-industrial-bg.webp";
  const HERO_BLUR = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";

  const heroCandidate = useMemo(() => {
    const fromDb = resolveUrl(banners?.[0]?.image_url);
    return fromDb || DEFAULT_HERO;
  }, [banners]);

  const [heroSrc, setHeroSrc] = useState<string>(heroCandidate);

  useEffect(() => {
    setHeroSrc(heroCandidate);
  }, [heroCandidate]);

  /** ✅ 统一字段兼容：把税价/不含税价读成“展示用字段” */
  const normalizeRow = (r: HomePriceRow) => {
    const tax = r.priceTax ?? r.taxPrice ?? null;
    const net = r.priceNet ?? r.netPrice ?? null;
    const spec = r.spec || "—";
    return { tax, net, spec };
  };

  const filteredSnapshotRows = useMemo(() => {
    const rows = (resolvedPriceRows || []).filter((r) => {
      if (!r) return false;
      const { tax } = normalizeRow(r);
      return tax !== null && tax !== undefined && formatPriceDisplay(tax) !== "--";
    });

    // ✅ 已去掉“全部”：始终按当前 tab 过滤；如果 key 为空则退回不过滤
    if (!snapshotTab?.key) return rows;
    return rows.filter((r) => (r.productType || "") === snapshotTab.key);
  }, [resolvedPriceRows, snapshotTab]);

  // ✅ 左侧快照：默认按「宽→厚→价」排序，支持升/降
  const snapshotRowsForRender = useMemo(() => {
    const base = (
      filteredSnapshotRows.length ? filteredSnapshotRows : resolvedPriceRows || []
    ).slice(0);

    const dir = snapshotDir === "desc" ? -1 : 1;

    base.sort((a, b) => {
      const { tax: taxA, spec: specA } = normalizeRow(a);
      const { tax: taxB, spec: specB } = normalizeRow(b);

      const fbA = parseSpecFallback(specA);
      const fbB = parseSpecFallback(specB);

      const wA = a.width != null ? String(a.width) : fbA.width;
      const tA = a.thickness != null ? String(a.thickness) : fbA.thickness;

      const wB = b.width != null ? String(b.width) : fbB.width;
      const tB = b.thickness != null ? String(b.thickness) : fbB.thickness;

      const wnA = toWidthNum(wA);
      const wnB = toWidthNum(wB);

      if (wnA !== null || wnB !== null) {
        const aa = wnA ?? 9e15;
        const bb = wnB ?? 9e15;
        if (aa !== bb) return (aa - bb) * dir;
      }

      const tnA = toThickNum(tA);
      const tnB = toThickNum(tB);
      if (tnA !== null || tnB !== null) {
        const aa = tnA ?? 9e15;
        const bb = tnB ?? 9e15;
        if (aa !== bb) return (aa - bb) * dir;
      }

      const pa = Number(taxA);
      const pb = Number(taxB);
      const aa = Number.isFinite(pa) ? pa : 9e15;
      const bb = Number.isFinite(pb) ? pb : 9e15;
      if (aa !== bb) return (aa - bb) * dir;

      return 0;
    });

    // ✅ 固定显示 10 条（手机/桌面都生效）
    return base.slice(0, 10);
  }, [filteredSnapshotRows, resolvedPriceRows, snapshotDir]);

  const snapshotUpdatedText = useMemo(() => {
    const rows = filteredSnapshotRows.length ? filteredSnapshotRows : resolvedPriceRows || [];
    const times = rows
      .map((r) => (r.updatedAt ? new Date(r.updatedAt).getTime() : 0))
      .filter((t) => t > 0);

    if (!times.length) return "— 更新";

    const t = Math.max(...times);
    const d = new Date(t);
    return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, "0")}/${String(
      d.getDate()
    ).padStart(2, "0")} 更新`;
  }, [filteredSnapshotRows, resolvedPriceRows]);

  // ✅ 桌面端：让“左快照”和“右侧栏”同高（左右底部对齐）
  const DESKTOP_MARKET_PANEL_H = 680;

  const finalPriceUpdatedAt = rightState.priceUpdatedAt || "—";
  const rightSidebarNote = useMemo(
    () => normalizeRightSidebarNote(rightState.note),
    [rightState.note]
  );
  const finalPriceGroups = useMemo(
    () => (rightState.priceGroups?.length ? rightState.priceGroups : []),
    [rightState.priceGroups]
  );
  const finalIndexData = rightState.indexData;
  const activePriceGroups = useMemo(
    () => filterUpdatedPriceGroups(finalPriceGroups),
    [finalPriceGroups]
  );
  const hasPriceWatchBasket = finalPriceGroups.length > 0;
  const hasTodayPriceMoves = activePriceGroups.length > 0;
  const isLatestSnapshotMode =
    !hasTodayPriceMoves && Boolean(rightSidebarNote?.includes("今日无更新"));
  const marketMoveCount = activePriceGroups.reduce(
    (sum, group) => sum + (group.items?.length || 0),
    0
  );
  const marketLatestRows = useMemo(
    () =>
      finalPriceGroups
        .map((group) => {
          const item = (group.items || []).find((entry) => Number(entry.marketPrice) > 0);
          if (!item) return null;
          return {
            productName: group.productName,
            warehouse: item.warehouse,
            marketPrice: item.marketPrice,
            trend: item.trend || "flat",
            delta: Number(item.delta) || 0,
          };
        })
        .filter(
          (
            item
          ): item is {
            productName: string;
            warehouse: string;
            marketPrice: number;
            trend: "up" | "down" | "flat";
            delta: number;
          } => !!item
        )
        .slice(0, 4),
    [finalPriceGroups]
  );
  const marketStatusLabel = hasTodayPriceMoves ? "有异动" : hasPriceWatchBasket ? "稳定" : "待接入";
  const marketStatusClass = hasTodayPriceMoves
    ? "border-rose-200 bg-rose-50 text-rose-700"
    : hasPriceWatchBasket
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : "border-gray-200 bg-gray-50 text-gray-600";
  const marketStatusTitle = hasTodayPriceMoves
    ? "今日仓库报价有异动"
    : hasPriceWatchBasket
      ? "暂无仓库报价异动"
      : "暂无仓库报价监控数据";
  const marketStatusDescription = hasTodayPriceMoves
    ? "右侧优先展示今天确实发生变化的仓库报价，下单前继续核实时库存。"
    : isLatestSnapshotMode
      ? "展示最近一次有效快照；今天无新报价不等于价格失效。"
      : hasPriceWatchBasket
        ? "监控品种已有最近快照，今天没有出现涨跌变化。"
        : "暂未读取到仓库快照数据，先以左侧主报价表为准。";
  const marketActionHint = hasTodayPriceMoves
    ? "判断：优先跟进异动仓库，锁单前确认最新报价。"
    : hasPriceWatchBasket
      ? "判断：按左侧主营报价询价，成交前二次确认库存与仓库价。"
      : "判断：当前先看主报价表，仓库监控恢复后再给出异动提示。";
  const marketInsights = useMemo(
    () => buildMarketInsights(finalIndexData, finalPriceGroups),
    [finalIndexData, finalPriceGroups]
  );

  const heroPills = useMemo<HeroCategoryPill[]>(
    () =>
      getProductBrowseCategories()
        .filter((entry) => entry.group !== "全部")
        .map((entry) => ({ key: entry.group, label: entry.group })),
    []
  );

  // ✅ 关键：首页快照固定展示 10 条
  const SNAPSHOT_LIMIT = 10;
  const snapshotRowsView = useMemo(() => {
    const arr = Array.isArray(snapshotRowsForRender) ? snapshotRowsForRender : [];
    return arr.slice(0, SNAPSHOT_LIMIT);
  }, [snapshotRowsForRender]);

  // ✅ “查看更多”跳转：跟随当前 tab
  const moreHref = useMemo(() => {
    if (!snapshotTab?.key) return "/prices";
    return `/prices?code=${encodeURIComponent(snapshotTab.key)}`;
  }, [snapshotTab]);

  return (
    <motion.main
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.9, ease: "easeOut" }}
      className="min-h-screen bg-white overflow-hidden"
    >
      {/* ========================= 1) Hero 首屏 ========================= */}
      <section className="relative w-full h-[72vh] md:h-[78vh] lg:h-[84vh] overflow-hidden bg-slate-950">
        <div className="absolute inset-0">
          <Image
            src={heroSrc}
            alt="hero background"
            fill
            priority
            sizes="100vw"
            quality={70}
            placeholder="blur"
            blurDataURL={HERO_BLUR}
            className="object-cover object-center"
            onError={() => {
              if (heroSrc !== DEFAULT_HERO) setHeroSrc(DEFAULT_HERO);
            }}
          />
        </div>

        <div className="absolute inset-0 bg-black/10" />
        <div className="absolute inset-0 bg-gradient-to-b from-black/0 via-black/10 to-black/25" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.04)_0%,rgba(0,0,0,0.16)_55%,rgba(0,0,0,0.30)_100%)]" />

        <div className="relative z-10 gxt-container h-full flex flex-col justify-center py-4 md:py-6">
          <div className="flex justify-center md:justify-start">
            <div className="inline-flex items-center gap-2 rounded-full bg-black/30 border border-white/20 px-3 py-1.5 sm:px-4 sm:py-2 text-[11px] sm:text-[12px] text-white/95 backdrop-blur-md w-fit">
              <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              今日已更新 · 对公结算 · 支持专票
            </div>
          </div>

          <div className="mt-5 md:mt-6 grid lg:grid-cols-[1.35fr_0.65fr] gap-8 items-start lg:items-end">
            <div className="max-w-[740px] flex flex-col items-center md:items-start text-center md:text-left">
              <h1 className={`${h1Class} text-white drop-shadow-[0_4px_10px_rgba(0,0,0,0.55)]`}>
                {bannerTitle}
              </h1>

              {bannerSubtitle ? (
                <div className="mt-3 max-w-[46rem]">
                  <p className="sm:hidden text-[16px] text-white/85 font-medium">
                    {bannerSubtitle}
                  </p>
                  <div className="hidden sm:block">
                    <TypingTagline
                      phrases={[bannerSubtitle]}
                      typingSpeed={86}
                      pause={1400}
                      className="text-[18px] text-white/85 font-medium justify-center md:justify-start"
                    />
                  </div>
                </div>
              ) : null}

              <div className="mt-6 grid grid-cols-2 gap-3 w-full max-w-[420px] sm:flex sm:w-auto sm:max-w-none sm:flex-row sm:gap-4">
                <Link href="/prices" className="w-full">
                  <button
                    className={`w-full px-4 py-3 ${UI.PrimaryBtn} text-sm sm:text-base flex items-center justify-center gap-2`}
                  >
                    立即查价 <ArrowRight size={16} className="hidden sm:block" />
                  </button>
                </Link>
                <Link href="/products" className="w-full">
                  <button
                    className={`w-full px-4 py-3 ${UI.SecondaryBtn} text-sm sm:text-base flex items-center justify-center gap-2 whitespace-nowrap`}
                  >
                    浏览产品 <ArrowRight size={16} className="hidden sm:block" />
                  </button>
                </Link>
              </div>

              <div className="mt-6 w-full">
                <div className="flex md:hidden justify-center flex-wrap gap-2">
                  {heroPills.map((p) => (
                    <button
                      key={p.key}
                      onClick={() => router.push(`/products?category=${encodeURIComponent(p.key)}`)}
                      className={`shrink-0 px-3 py-1.5 ${UI.Pill} ${UI.PillText}`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <div className="hidden md:flex flex-wrap gap-2">
                  {heroPills.map((p) => (
                    <button
                      key={p.key}
                      onClick={() => router.push(`/products?category=${encodeURIComponent(p.key)}`)}
                      className={`shrink-0 px-3 py-1.5 ${UI.Pill} ${UI.PillText}`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* ✅ 右侧 4 个信任卡片 */}
            <div className="hidden lg:grid grid-cols-2 gap-4 justify-self-end w-full max-w-[560px] auto-rows-fr lg:mt-[56px] xl:mt-[64px]">
              <HeroCapCard icon={FileCheck2} title="对公结算" desc="支持对公付款与专票流程" />
              <HeroCapCard icon={Truck} title="快速发货" desc="合同确认后可安排当天装车" />
              <HeroCapCard icon={ShieldCheck} title="库存保障" desc="下单前一对一核库存与交期" />
              <HeroCapCard icon={Factory} title="工厂直供" desc="主流规格长期稳定供货" />
            </div>
          </div>
        </div>
      </section>

      {/* ========================= ✅ 我们长期在做什么 ========================= */}
      <section className={`bg-white ${UI.SectionY}`}>
        <div className="gxt-container">
          <div className={`${UI.Card} overflow-hidden`}>
            <div className="px-4 sm:px-5 py-4 bg-gray-50 border-b border-gray-200">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-white border border-gray-200">
                      <Factory className="w-4 h-4 text-gray-600" />
                    </span>
                    <h3 className="text-base sm:text-lg font-extrabold text-gray-900">
                      4步完成询价采购
                    </h3>
                  </div>
                  <p className="mt-1 text-[13px] sm:text-sm text-gray-500 whitespace-nowrap">
                    收藏规格→查看更新→沟通库存→签约发货
                  </p>
                </div>

                <span className="shrink-0 inline-flex items-center rounded-full border border-gray-200 bg-white px-3 py-1 text-[12px] font-semibold text-gray-700">
                  4步流程
                </span>
              </div>
            </div>

            <div className="px-4 sm:px-5 py-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* 1) 收藏品种规格 */}
                <div className="rounded-2xl border border-gray-200 bg-white p-4">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-gray-50 border border-gray-200">
                      <Layers className="w-4 h-4 text-gray-600" />
                    </span>
                    <div className="text-sm font-extrabold text-gray-900">① 收藏品种</div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    {(publishedProductTags.length
                      ? publishedProductTags
                      : [
                          { label: "热轧带钢", type: "strip_hot" },
                          { label: "镀锌带钢", type: "strip_galvanized" },
                          { label: "镀锌卷板", type: "coil_galvanized" },
                          { label: "彩涂卷", type: "coil_color" },
                          { label: "C/Z 型钢", type: "c_steel" },
                        ]
                    ).map((x) => (
                      <button
                        key={`${x.type}-${x.label}`}
                        type="button"
                        onClick={() => router.push(buildProductsPageHref(x.type))}
                        className="inline-flex items-center rounded-full border border-gray-200 bg-gray-50 px-3 py-1 text-[12px] font-semibold text-gray-700 hover:bg-gray-100 transition"
                      >
                        {x.label}
                      </button>
                    ))}
                  </div>

                  <div className="mt-3 text-xs text-gray-500">先收藏，后续一键回看。</div>
                </div>

                {/* 2) 价格更新后查看收藏 */}
                <div className="rounded-2xl border border-gray-200 bg-white p-4">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-gray-50 border border-gray-200">
                      <Ruler className="w-4 h-4 text-gray-600" />
                    </span>
                    <div className="text-sm font-extrabold text-gray-900">② 价格更新</div>
                  </div>

                  <div className="mt-3 space-y-2 text-sm">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-gray-600">收藏夹</span>
                      <span className="font-semibold text-gray-900">实时看涨跌</span>
                    </div>
                    <div className="h-px bg-gray-100" />
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-gray-600">含税/不含税</span>
                      <span className="font-semibold text-gray-900">快速核对报价</span>
                    </div>
                    <div className="h-px bg-gray-100" />
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-gray-600">价格变化</span>
                      <span className="font-semibold text-gray-900">及时沟通锁价</span>
                    </div>
                  </div>

                  <div className="mt-3 text-xs text-gray-500">收藏夹可实时查看价格变化与更新。</div>
                </div>

                {/* 3) 下单前确认库存 */}
                <div className="rounded-2xl border border-gray-200 bg-white p-4">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-gray-50 border border-gray-200">
                      <Wrench className="w-4 h-4 text-gray-600" />
                    </span>
                    <div className="text-sm font-extrabold text-gray-900">③ 生成报价</div>
                  </div>

                  <ul className="mt-3 space-y-2 text-sm">
                    {[
                      "确认规格和数量后快速出报价",
                      "含税/不含税价格可对照查看",
                      "报价确认后再进入下单流程",
                    ].map((x) => (
                      <li key={x} className="flex items-start gap-2">
                        <span className="mt-0.5 inline-flex items-center justify-center w-5 h-5 rounded-full bg-gray-50 border border-gray-200">
                          <CheckCircle2 className="w-3.5 h-3.5 text-gray-700" />
                        </span>
                        <span className="text-gray-700 font-semibold">{x}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-3 text-xs text-gray-500">规格数量确认后，报价更快更准确。</div>
                </div>

                {/* 4) 签订合同与发货 */}
                <div className="rounded-2xl border border-gray-200 bg-white p-4">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-gray-50 border border-gray-200">
                      <MapPin className="w-4 h-4 text-gray-600" />
                    </span>
                    <div className="text-sm font-extrabold text-gray-900">④ 签订合同</div>
                  </div>

                  <div className="mt-3 space-y-2 text-sm">
                    <div className="flex items-center gap-2 text-gray-700 font-semibold">
                      <Truck className="w-4 h-4 text-gray-500" />
                      确认合同后当天可排车发货
                    </div>
                    <div className="flex items-center gap-2 text-gray-700 font-semibold">
                      <Clock className="w-4 h-4 text-gray-500" />
                      支持对公结算与专票流程
                    </div>
                    <div className="flex items-center gap-2 text-gray-700 font-semibold">
                      <MapPin className="w-4 h-4 text-gray-500" />
                      支持自提或物流配送安排
                    </div>
                  </div>

                  <div className="mt-3 text-xs text-gray-500">合同确认后快速推进发货交付。</div>
                </div>
              </div>

              <div className="mt-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="text-xs text-gray-500">
                  流程建议：先收藏规格、再看更新、下单前确认库存、签订合同后发货。
                </div>

                <div className="flex items-center gap-2">
                  <Link
                    href="/favorites"
                    className="inline-flex items-center gap-2 rounded-full bg-gray-900 text-white px-4 py-2 text-[12px] sm:text-sm font-semibold hover:bg-gray-800 transition"
                  >
                    查看收藏
                    <ChevronRight className="w-4 h-4" />
                  </Link>
                  <Link
                    href="/contact"
                    className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-white text-gray-800 px-4 py-2 text-[12px] sm:text-sm font-semibold hover:bg-gray-50 transition"
                  >
                    联系客服
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ========================= 2) 行情快照（核心） ========================= */}
      <section id="price-snapshot" className={`bg-white ${UI.SectionY}`}>
        <div className="gxt-container">
          <SectionTitle title="行情快照 · 主营报价" />

          <div className="grid lg:grid-cols-[1.35fr_0.65fr] gap-6 mt-6 items-start lg:items-stretch">
            {/* ===================== 左侧：快照 ===================== */}
            <div className={`${UI.Card} overflow-hidden flex flex-col lg:h-[680px]`}>
              <div className="px-4 sm:px-5 py-4 bg-gray-50 border-b border-gray-200 shrink-0">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-1 px-1">
                    {(SNAPSHOT_TABS.length ? SNAPSHOT_TABS : [{ key: "", label: "主营" }]).map(
                      (t) => (
                        <button
                          key={t.key || "main"}
                          onClick={() => setSnapshotTab(t)}
                          className={`shrink-0 px-3 py-1.5 rounded-full border text-[12px] sm:text-sm font-semibold transition ${
                            snapshotTab.key === t.key
                              ? "bg-gray-900 text-white border-gray-900"
                              : "bg-white text-gray-800 border-gray-200 hover:bg-yellow-50"
                          }`}
                        >
                          {t.label}
                        </button>
                      )
                    )}
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-2">
                    <button
                      onClick={() => setSnapshotDir((d) => (d === "asc" ? "desc" : "asc"))}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full border text-[12px] sm:text-sm font-semibold bg-white text-gray-800 border-gray-200 hover:bg-gray-50 transition"
                      title="按规格排序：宽度→厚度→价格（升/降切换）"
                    >
                      <ArrowUpDown size={16} />
                      {snapshotDir === "asc" ? "升序" : "降序"}
                    </button>

                    <div className={`whitespace-nowrap ${UI.Meta}`}>{snapshotUpdatedText}</div>
                  </div>
                </div>
              </div>

              <div className="flex-1 min-h-0">
                {/* Mobile list */}
                <div className="block md:hidden">
                  {homeDataLoading && snapshotRowsView.length === 0 ? (
                    <div className="p-3 space-y-3">
                      {Array.from({ length: 4 }).map((_, i) => (
                        <div
                          key={`snapshot-skeleton-${i}`}
                          className="h-[122px] rounded-2xl border border-gray-100 bg-gradient-to-r from-gray-100 via-gray-200 to-gray-100 animate-pulse"
                        />
                      ))}
                    </div>
                  ) : snapshotRowsView.length === 0 ? (
                    <div className="py-16 text-center text-gray-400">暂无报价</div>
                  ) : (
                    <div className="p-3 space-y-3">
                      {snapshotRowsView.map((item, idx) => {
                        const derivedId =
                          Number(item.productId) || pickProductIdFromHref(item.href) || 0;
                        const { tax, net, spec } = normalizeRow(item);

                        const fb = parseSpecFallback(spec);
                        const width = item.width != null ? String(item.width) : fb.width;
                        const material =
                          item.material != null ? String(item.material) : fb.material;
                        const thickness =
                          item.thickness != null ? String(item.thickness) : fb.thickness;

                        const specPretty = renderSpecPretty(width, thickness, spec);

                        // ✅ 修复：首页收藏 key 必须可靠（兼容不同字段名 + 强制兜底）
                        const keyValue = String(
                          item.key || item.k || item.favoriteKey || item.favorite_key || ""
                        ).trim();

                        const favoriteKey =
                          keyValue ||
                          [
                            String(item.productType || ""),
                            String(specPretty || spec || ""),
                            String(thickness || ""),
                            String(material || ""),
                          ]
                            .map((x) => String(x || "").trim())
                            .filter(Boolean)
                            .join("|");

                        return (
                          <div
                            key={`${item.productType || "row"}-${derivedId || idx}-${idx}-${favoriteKey || "nokey"}-m`}
                            className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm active:scale-[0.99] transition"
                            onClick={() =>
                              handleTrackAndGo(
                                derivedId,
                                item.productName,
                                item.href,
                                specPretty,
                                "home_snapshot_list"
                              )
                            }
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="text-sm font-extrabold text-gray-900 truncate">
                                  {item.productName || "—"}
                                </div>
                                <div className="mt-2 flex flex-wrap gap-2">
                                  <span className="inline-flex items-center bg-gray-100 text-gray-800 px-2.5 py-1 rounded-full text-xs font-bold">
                                    {specPretty || "—"}
                                  </span>
                                  <span className="inline-flex items-center bg-gray-100 text-gray-800 px-2.5 py-1 rounded-full text-xs font-bold">
                                    厚 {thickness || "—"}
                                  </span>
                                  <span className="inline-flex items-center bg-slate-50 text-gray-700 px-2.5 py-1 rounded-full text-xs font-bold border border-gray-100">
                                    {material ? String(material).toUpperCase() : "—"}
                                  </span>
                                </div>
                              </div>

                              <div className="text-right shrink-0">
                                <div className="text-[11px] text-gray-500">含税</div>
                                <div className="text-lg font-extrabold text-red-600 tabular-nums">
                                  {formatPriceDisplay(tax)}
                                </div>
                                <div className="mt-1 text-[11px] text-gray-600 tabular-nums">
                                  不含税：
                                  {!authReady ? (
                                    <span className="text-gray-400">—</span>
                                  ) : isLoggedIn ? (
                                    net === null || net === undefined ? (
                                      <span className="text-gray-400">—</span>
                                    ) : (
                                      formatPriceDisplay(net)
                                    )
                                  ) : (
                                    "登录"
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="mt-3 flex items-center gap-1 text-sm font-semibold text-blue-700">
                              查看详情 <ChevronRight size={16} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Desktop table */}
                <div className="hidden md:flex flex-col h-full min-h-0">
                  <div
                    className="overflow-y-auto flex-1 min-h-0"
                    style={{ height: DESKTOP_MARKET_PANEL_H }}
                  >
                    <table className="min-w-full text-sm text-center">
                      <thead className="bg-white text-gray-700 sticky top-0 z-10 border-b">
                        <tr>
                          <th className="py-3 px-4">规格</th>
                          <th className="py-3 px-4">厚度</th>
                          <th className="py-3 px-4">材质</th>
                          <th className="py-3 px-4">含税</th>
                          <th className="py-3 px-4">不含税</th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-gray-100">
                        {snapshotRowsView.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-16 text-gray-400">
                              {homeDataLoading ? "加载中..." : "暂无报价"}
                            </td>
                          </tr>
                        ) : (
                          snapshotRowsView.map((item, idx) => {
                            const derivedId =
                              Number(item.productId) || pickProductIdFromHref(item.href) || 0;
                            const { tax, net, spec } = normalizeRow(item);

                            const fb = parseSpecFallback(spec);
                            const width = item.width != null ? String(item.width) : fb.width;
                            const material =
                              item.material != null ? String(item.material) : fb.material;
                            const thickness =
                              item.thickness != null ? String(item.thickness) : fb.thickness;

                            const specPretty = renderSpecPretty(width, thickness, spec);

                            // ✅ 修复：首页收藏 key 必须可靠（兼容不同字段名 + 强制兜底）
                            const keyValue = String(
                              item.key || item.k || item.favoriteKey || item.favorite_key || ""
                            ).trim();

                            const favoriteKey =
                              keyValue ||
                              [
                                String(item.productType || ""),
                                String(specPretty || spec || ""),
                                String(thickness || ""),
                                String(material || ""),
                              ]
                                .map((x) => String(x || "").trim())
                                .filter(Boolean)
                                .join("|");

                            return (
                              <tr
                                key={`${item.productType || "row"}-${derivedId || idx}-${idx}-${favoriteKey || "nokey"}`}
                                onClick={() =>
                                  handleTrackAndGo(
                                    derivedId,
                                    item.productName,
                                    item.href,
                                    specPretty,
                                    "home_snapshot_table"
                                  )
                                }
                                className="cursor-pointer hover:bg-yellow-50 transition"
                              >
                                <td className="py-3 px-4 text-gray-900 font-semibold">
                                  {specPretty || "—"}
                                </td>

                                <td className="py-3 px-4 text-gray-600">{thickness || "—"}</td>

                                <td className="py-3 px-4 text-gray-600">
                                  {material ? String(material).toUpperCase() : "—"}
                                </td>

                                <td className="py-3 px-4 text-red-600 font-bold">
                                  {formatPriceDisplay(tax)} 元/吨
                                </td>

                                <td className="py-3 px-4 text-gray-600">
                                  {!authReady ? (
                                    <span className="text-gray-400">—</span>
                                  ) : isLoggedIn ? (
                                    net === null || net === undefined ? (
                                      <span className="text-gray-400">—</span>
                                    ) : (
                                      `${formatPriceDisplay(net)} 元/吨`
                                    )
                                  ) : (
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        goLoginWithNext(getCurrentPathWithQuery());
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] bg-gray-50 border border-gray-200 text-gray-600 hover:bg-gray-100 hover:text-gray-900"
                                    >
                                      <Lock size={12} />
                                      登录查看
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* ✅ 底部：固定 10 条 + “查看更多” */}
              <div className="px-4 sm:px-5 py-3 border-t bg-white shrink-0 flex items-center justify-between gap-3">
                <div className={`${UI.Meta}`}>仅展示前 {SNAPSHOT_LIMIT} 条</div>
                <div className="flex items-center gap-4">
                  <button
                    onClick={() => router.push(moreHref)}
                    className="inline-flex items-center gap-1 text-sm font-extrabold text-gray-900 hover:underline"
                    title="查看更多报价"
                  >
                    查看更多 <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            </div>

            {/* ===================== 右侧：市场判断 ===================== */}
            <aside className="flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm lg:h-[680px]">
              <div className="bg-gray-950 px-4 py-4 text-white sm:px-5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <div className="h-5 w-1 rounded-full bg-yellow-400" />
                      <div className="text-sm font-extrabold">行情判断</div>
                    </div>
                    <div className="mt-1 text-xs text-gray-300">
                      报价可用性、今日异动和成交提醒集中展示
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-3 py-1 text-xs font-extrabold ${marketStatusClass}`}
                  >
                    {marketStatusLabel}
                  </span>
                </div>
              </div>

              <div className="flex flex-1 flex-col p-4 sm:p-5">
                <div className="rounded-2xl border border-amber-100 bg-amber-50/70 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-amber-700">今日状态</div>
                      <div className="mt-2 text-lg font-extrabold text-gray-950">
                        {marketStatusTitle}
                      </div>
                    </div>
                    <div className="text-right text-xs text-amber-700">
                      <div className="font-bold">最近快照</div>
                      <div className="mt-1 tabular-nums">{finalPriceUpdatedAt}</div>
                    </div>
                  </div>
                  <p className="mt-3 text-sm leading-6 text-amber-800">{marketStatusDescription}</p>
                  {!hasTodayPriceMoves && rightSidebarNote ? (
                    <div className="mt-3 rounded-xl border border-amber-200 bg-white/70 px-3 py-2 text-xs font-semibold text-amber-700">
                      {rightSidebarNote}
                    </div>
                  ) : null}
                </div>

                <div className="mt-4 grid grid-cols-3 gap-3">
                  {[
                    { label: "监控品种", value: hasPriceWatchBasket ? finalPriceGroups.length : 0 },
                    { label: "今日异动", value: marketMoveCount },
                    {
                      label: "价格指数",
                      value: finalIndexData ? Math.round(finalIndexData.value) : "—",
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-2xl border border-gray-100 bg-gray-50 px-3 py-3"
                    >
                      <div className="text-[11px] font-bold text-gray-400">{item.label}</div>
                      <div className="mt-2 truncate text-xl font-extrabold text-gray-950 tabular-nums">
                        {item.value}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-5 min-h-0 flex-1 overflow-auto">
                  {hasTodayPriceMoves ? (
                    <div>
                      <div className="mb-3 text-sm font-extrabold text-gray-950">今日异动仓库</div>
                      <PriceDeltaPanel groups={activePriceGroups} maxPerProduct={3} />
                    </div>
                  ) : (
                    <div>
                      <div className="mb-3 text-sm font-extrabold text-gray-950">最近有效快照</div>
                      {marketLatestRows.length ? (
                        <div className="space-y-2">
                          {marketLatestRows.map((row) => (
                            <div
                              key={`${row.productName}-${row.warehouse}`}
                              className="flex items-center justify-between gap-3 rounded-xl border border-gray-100 bg-white px-3 py-3"
                            >
                              <div className="min-w-0">
                                <div className="truncate text-sm font-extrabold text-gray-800">
                                  {row.productName}
                                </div>
                                <div className="mt-1 truncate text-xs text-gray-400">
                                  {row.warehouse || "主仓"}
                                </div>
                              </div>
                              <div className="text-right">
                                <div className="text-sm font-extrabold text-red-600 tabular-nums">
                                  {formatPriceDisplay(row.marketPrice)}
                                </div>
                                <div className="mt-1 text-[11px] font-bold text-gray-400">
                                  元/吨
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 px-4 py-8 text-center text-sm text-gray-400">
                          暂无可展示的仓库快照
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="mt-5 rounded-2xl bg-yellow-50 px-4 py-3 text-sm font-semibold leading-6 text-amber-800">
                  {marketActionHint}
                </div>
              </div>
            </aside>
          </div>

          {finalIndexData ? (
            <section className="mt-5 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
              <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_420px]">
                <div className="p-5 sm:p-6">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <div className="h-5 w-1 rounded-full bg-yellow-400" />
                        <div className="text-sm font-extrabold text-gray-950">市场研判</div>
                      </div>
                      <div className="mt-2 text-sm leading-6 text-gray-500">
                        把今日仓库报价、主营报价和指数走势汇总成一个采购判断。
                      </div>
                    </div>
                    <span
                      className={`inline-flex w-fit items-center rounded-full border px-3 py-1 text-xs font-extrabold ${marketStatusClass}`}
                    >
                      {marketStatusLabel}
                    </span>
                  </div>

                  <div className="mt-5 rounded-2xl bg-gray-950 px-4 py-4 text-white">
                    <div className="text-xs font-bold text-yellow-300">今日结论</div>
                    <div className="mt-2 text-lg font-extrabold">{marketStatusTitle}</div>
                    <div className="mt-2 text-sm leading-6 text-gray-300">{marketActionHint}</div>
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    {marketInsights.slice(0, 2).map((line, index) => (
                      <div
                        key={`market-insight-${index}`}
                        className="rounded-2xl border border-gray-100 bg-gray-50 px-4 py-3 text-sm leading-6 text-gray-700"
                      >
                        <span className="mr-2 inline-block h-2 w-2 rounded-full bg-yellow-400 align-middle" />
                        {line}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="border-t border-gray-100 bg-gray-50/70 p-5 sm:p-6 lg:border-l lg:border-t-0">
                  <SxtIndexPanel data={finalIndexData} compact />
                </div>
              </div>
            </section>
          ) : null}
        </div>
      </section>

      {/* ========================= 3) 热门项目 · 加工与定制 ========================= */}
      <section className="mb-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-5 lg:px-6">
          <SectionTitle title="热门项目 · 加工与定制" />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mt-8">
            {homeDataLoading && (resolvedProjects || []).length === 0
              ? Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={`project-skeleton-${i}`}
                    className="h-[320px] rounded-3xl border border-slate-200 bg-gradient-to-r from-gray-100 via-gray-200 to-gray-100 animate-pulse"
                  />
                ))
              : (resolvedProjects || []).slice(0, 4).map((project) => {
                  if (!project) return null;
                  return (
                    <div
                      key={project.id || project.code}
                      className="group rounded-3xl border border-slate-200 bg-white shadow-sm hover:shadow-md transition overflow-hidden"
                    >
                      <div className="relative aspect-[16/9] bg-slate-50 overflow-hidden">
                        {project.mainImageUrl ? (
                          <>
                            <Image
                              src={project.mainImageUrl}
                              alt={project.name || "项目图片"}
                              fill
                              className="object-cover group-hover:scale-105 transition-transform duration-300"
                              loading="lazy"
                              sizes="(max-width: 1024px) 100vw, 50vw"
                            />
                            <div className="absolute inset-0 bg-gradient-to-tr from-black/25 via-transparent to-transparent" />
                          </>
                        ) : (
                          <div className="absolute inset-0 flex items-center justify-center">
                            <div className="w-20 h-20 bg-white/90 rounded-2xl flex items-center justify-center shadow-lg backdrop-blur-sm">
                              <Wrench className="w-10 h-10 text-blue-600" />
                            </div>
                          </div>
                        )}

                        <div className="absolute top-4 left-4">
                          <span className="bg-blue-600 text-white text-xs font-bold px-3 py-1 rounded-full shadow-md">
                            加工定制
                          </span>
                        </div>
                      </div>

                      <div className="p-5 sm:p-6">
                        <h3 className="text-lg font-semibold text-slate-900 group-hover:text-slate-700 transition mb-3">
                          {project.name || "加工项目"}
                        </h3>

                        <p className="text-sm text-slate-600 line-clamp-2 mb-4">
                          {project.summary || "专业定制加工服务"}
                        </p>

                        <div className="flex items-center justify-between">
                          <Link
                            href={
                              project.href ||
                              `/projects/${encodeURIComponent(String(project.code || ""))}`
                            }
                            className="text-sm text-slate-700 hover:text-blue-600 transition-colors font-medium inline-flex items-center gap-1"
                          >
                            了解详情
                            <ChevronRight className="w-4 h-4" />
                          </Link>

                          <div className="flex items-center gap-1 text-xs text-slate-400">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>可定制</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
          </div>
        </div>
      </section>

      {/* ========================= 4) 新闻 ========================= */}
      <NewsSectionLazy />

      {/* ========================= 5) 关于我们 ========================= */}
      <div className="pb-16">
        <AboutLazy />
      </div>

      <style jsx>{`
        .no-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .no-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
      `}</style>
    </motion.main>
  );
}

function HeroCapCard({
  icon: Icon,
  title,
  desc,
}: {
  icon: ComponentType<{ size?: number; className?: string }>;
  title: string;
  desc: string;
}) {
  return (
    <div className="h-full min-h-[84px] rounded-2xl bg-black/20 border border-white/20 backdrop-blur-md px-4 py-4 text-left">
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center text-white shrink-0">
          <Icon size={18} />
        </div>
        <div className="min-w-0 w-full">
          <div className="text-base font-extrabold text-white truncate drop-shadow-sm">{title}</div>
          <div className="text-sm text-white/80 mt-1 truncate">{desc}</div>
        </div>
      </div>
    </div>
  );
}
