// src/app/HomeClient.tsx
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import dynamic from "next/dynamic";
import {
  ArrowRight,
  ClipboardList,
  Factory,
  Lock,
  ArrowUpDown,
  ChevronRight,
  Search,
  Truck,
  Wrench,
  CheckCircle2,
} from "lucide-react";

// --- 引入详情页标准的行为监测 Hooks ---
import useViewTimeTracker from "@/hooks/useViewTimeTracker";
import useProductClick from "@/hooks/useProductClick";

import HeroDataCabin from "@/components/home/HeroDataCabin";
import {
  BASE_PRICE_PRODUCTS,
  getProductBrowseCategories,
  getCategoryEnglishLabel,
} from "@/lib/productCatalog";
import { getProjectDisplay } from "@/data/projectDisplayData";

// ✅ 新右侧栏：价格涨跌 + 指数（通用组件）
import type { PriceDeltaGroup } from "@/components/market/PriceDeltaPanel";
import type { SxtIndexData } from "@/components/market/SxtIndexPanel";
import { renderPriceSpecWithThickness } from "@/lib/priceSpecDisplay";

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

type ProductGalleryItem = ProjectItem & {
  productType?: string | null;
  material?: string | null;
};

type HomeBootstrapResponse = {
  ok?: boolean;
  priceRows?: HomePriceRow[];
  projects?: ProjectItem[];
  productGallery?: ProductGalleryItem[];
};

type HomeSnapshotTabResponse = {
  ok?: boolean;
  priceRows?: HomePriceRow[];
};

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
  mainImageUrl?: string | null;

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
function useIsLoggedIn(enabled = true) {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    if (!enabled) return;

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
  }, [enabled]);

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
      GXT Steel Hub
    </motion.h3>
  </motion.div>
);

const AboutLazy = dynamic(() => import("@/components/About"), {
  loading: () => (
    <div className="flex flex-col items-center justify-center w-full">
      <AboutSkeleton />
      <p className="mt-3 text-gray-400 text-sm animate-pulse select-none">
        Loading company profile...
      </p>
    </div>
  ),
});

/* ============================================================
行情快照 Tabs 定义
✅ 已去掉“全部”
============================================================ */
type SnapshotTab = { key: string; label: string };
const SNAPSHOT_TABS: SnapshotTab[] = (
  Array.isArray(BASE_PRICE_PRODUCTS) ? BASE_PRICE_PRODUCTS : []
).map((p) => {
  return {
    key: String(p.code || "").trim(),
    label: String(p.label || "").trim(),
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

  if (sameDay) return `Today ${time}`;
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
    "rounded-xl bg-[#445566] border border-white/24 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08),0_10px_24px_rgba(0,0,0,0.18)] hover:bg-[#526477] active:scale-[0.98] transition-all",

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

const PURCHASE_STEPS = [
  {
    title: "Browse & Select",
    desc: "Browse our catalog and filter by size, thickness, and grade.",
    icon: Search,
    href: "/products",
    action: "View Products",
  },
  {
    title: "Get a Quote",
    desc: "Send your product specifications and quantity for a tailored quotation.",
    icon: ClipboardList,
    href: "/contact",
    action: "Request Quote",
  },
  {
    title: "Confirm & Order",
    desc: "Our team confirms availability, shipping, and delivery timeline.",
    icon: Factory,
    href: "/contact",
    action: "Contact Us",
  },
  {
    title: "Delivery Coordination",
    desc: "Packing, documentation, and delivery requirements are confirmed per inquiry.",
    icon: Truck,
    href: "/contact",
    action: "Learn More",
  },
];

/* ============================================================
首页主组件
============================================================ */
const EXPORT_INQUIRY_ONLY = true;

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
  productGallery?: ProductGalleryItem[];
}) {
  const router = useRouter();
  const [resolvedPriceRows, setResolvedPriceRows] = useState<HomePriceRow[]>(priceRows);
  const [resolvedProjects, setResolvedProjects] = useState<ProjectItem[]>(projects);
  const [homeDataLoading, setHomeDataLoading] = useState(
    (priceRows?.length || 0) === 0 && (projects?.length || 0) === 0
  );
  const [snapshotTabLoading, setSnapshotTabLoading] = useState<string | null>(null);
  const fetchedSnapshotTypesRef = useRef(new Set<string>());
  const hasInitialHomeData = (priceRows?.length || 0) > 0 || (projects?.length || 0) > 0;

  // ✅ 默认选中第一个主营品类（已去掉“全部”）
  const [snapshotTab, setSnapshotTab] = useState<SnapshotTab>(
    SNAPSHOT_TABS[0] || { key: "", label: "Products" }
  );

  // ✅ 左侧快照：只留一个“升/降序”按钮（默认降序）
  const [snapshotDir, setSnapshotDir] = useState<"asc" | "desc">("desc");

  const [shouldResolvePriceAuth, setShouldResolvePriceAuth] = useState(false);
  const { isLoggedIn, authReady } = useIsLoggedIn(shouldResolvePriceAuth);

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
    if (EXPORT_INQUIRY_ONLY) {
      setResolvedPriceRows([]);
      setHomeDataLoading(false);
      return;
    }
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
    if (EXPORT_INQUIRY_ONLY) return;
    const scheduleIdle =
      typeof window !== "undefined" && "requestIdleCallback" in window
        ? window.requestIdleCallback
        : null;

    if (scheduleIdle) {
      const id = scheduleIdle(() => setShouldResolvePriceAuth(true), { timeout: 1800 });
      return () => window.cancelIdleCallback?.(id);
    }

    const timer = window.setTimeout(() => setShouldResolvePriceAuth(true), 1200);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (EXPORT_INQUIRY_ONLY) return;
    let alive = true;

    fetch("/api/market/right-sidebar", { cache: "no-store" })
      .then((res) => res.json())
      .then((dataRaw) => {
        const data =
          dataRaw && typeof dataRaw === "object" ? (dataRaw as Record<string, unknown>) : null;
        if (!alive) return;

        if (!data?.ok) {
          setRightState({
            note: typeof data?.error === "string" ? data.error : "Market data API error",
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
              title: "Steel Index (Base=1000)",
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
        setRightState({ note: "Failed to load market data" });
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
    spec: string = "Standard Spec",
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

  // Homepage foreign trade: hardcoded English hero, not Chinese DB settings
  const bannerTitle: string = "Steel Structure & Steel Supply Solutions";
  const bannerSubtitle: string =
    "Steel products, fabrication support, and specification-based quotations for export-oriented inquiries.";

  // ✅ H1 规则：统一 5 层级；长标题轻微收敛
  const h1Class = useMemo(() => {
    const len = (bannerTitle || "").length;
    if (len >= 20) {
      return "text-[30px] sm:text-[34px] md:text-[36px] lg:text-[40px] font-bold leading-[1.2]";
    }
    return "text-[32px] sm:text-[36px] md:text-[40px] font-bold leading-[1.2]";
  }, [bannerTitle]);

  const DEFAULT_HERO = "/images/hero-clean-steel-factory.webp";
  const FALLBACK_HERO = "/images/hero-industrial-bg.webp";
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

  useEffect(() => {
    if (EXPORT_INQUIRY_ONLY) return;
    const code = String(snapshotTab?.key || "").trim();
    if (!code || homeDataLoading) return;
    if (fetchedSnapshotTypesRef.current.has(code)) return;

    const hasRowsForCurrentTab = (resolvedPriceRows || []).some((row) => {
      if ((row?.productType || "") !== code) return false;
      const tax = row.priceTax ?? row.taxPrice ?? null;
      return tax !== null && tax !== undefined && formatPriceDisplay(tax) !== "--";
    });
    if (hasRowsForCurrentTab) return;

    let alive = true;
    fetchedSnapshotTypesRef.current.add(code);
    setSnapshotTabLoading(code);

    fetch(`/api/home/snapshot-tab?code=${encodeURIComponent(code)}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((raw: HomeSnapshotTabResponse | null) => {
        if (!alive || !raw?.ok || !Array.isArray(raw.priceRows)) return;
        setResolvedPriceRows((prev) => {
          const next = [...prev];
          const seen = new Set(
            next.map((row) =>
              String(
                row.key ||
                  row.k ||
                  row.favoriteKey ||
                  row.favorite_key ||
                  `${row.productType || ""}|${row.spec || ""}|${row.thickness || ""}|${
                    row.material || ""
                  }`
              )
            )
          );

          for (const row of raw.priceRows || []) {
            const rowKey = String(
              row.key ||
                row.k ||
                row.favoriteKey ||
                row.favorite_key ||
                `${row.productType || ""}|${row.spec || ""}|${row.thickness || ""}|${
                  row.material || ""
                }`
            );
            if (!rowKey || seen.has(rowKey)) continue;
            seen.add(rowKey);
            next.push(row);
          }

          return next;
        });
      })
      .catch(() => {})
      .finally(() => {
        if (!alive) return;
        setSnapshotTabLoading(null);
      });

    return () => {
      alive = false;
    };
  }, [homeDataLoading, resolvedPriceRows, snapshotTab]);

  // ✅ 左侧快照：默认按「宽→厚→价」排序，支持升/降
  const snapshotRowsForRender = useMemo(() => {
    const base = (snapshotTab?.key ? filteredSnapshotRows : resolvedPriceRows || []).slice(0);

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
  }, [filteredSnapshotRows, resolvedPriceRows, snapshotDir, snapshotTab]);

  const latestSnapshotUpdatedAt = useMemo(() => {
    const rows = snapshotTab?.key ? filteredSnapshotRows : resolvedPriceRows || [];
    const times = rows
      .map((r) => (r.updatedAt ? new Date(r.updatedAt).getTime() : 0))
      .filter((t) => t > 0);

    if (!times.length) return null;

    return new Date(Math.max(...times));
  }, [filteredSnapshotRows, resolvedPriceRows, snapshotTab]);

  const snapshotUpdatedText = useMemo(() => {
    if (!latestSnapshotUpdatedAt) return "Updated: —";
    const parts = getShanghaiDateParts(latestSnapshotUpdatedAt);
    return `Updated: ${parts.year}/${parts.month}/${parts.day}`;
  }, [latestSnapshotUpdatedAt]);

  const finalPriceUpdatedAt = rightState.priceUpdatedAt || "—";
  const finalPriceGroups = useMemo(
    () => (rightState.priceGroups?.length ? rightState.priceGroups : []),
    [rightState.priceGroups]
  );
  const activePriceGroups = useMemo(
    () => filterUpdatedPriceGroups(finalPriceGroups),
    [finalPriceGroups]
  );
  const hasPriceWatchBasket = finalPriceGroups.length > 0;
  const hasTodayPriceMoves = activePriceGroups.length > 0;
  const marketMoveCount = activePriceGroups.reduce(
    (sum, group) => sum + (group.items?.length || 0),
    0
  );
  const purchaseDecisionTitle = hasTodayPriceMoves
    ? "Market Update: Verify Before Ordering"
    : hasPriceWatchBasket
      ? "Prices Available — Inquire Now"
      : "Browse Our Product Range";
  const purchaseDecisionDesc = hasTodayPriceMoves
    ? "Price changes detected — please confirm specs and availability."
    : hasPriceWatchBasket
      ? "Prices stable — ready for your inquiry."
      : "Check our main product categories to start.";
  const decisionMetrics = [
    {
      label: "Pricing",
      value: hasTodayPriceMoves ? "Updated" : hasPriceWatchBasket ? "Stable" : "Available",
    },
    { label: "Stock Status", value: "On Request" },
    { label: "Recommendation", value: hasTodayPriceMoves ? "Verify First" : "Inquiry Ready" },
  ];
  const decisionSignals = [
    {
      title: hasPriceWatchBasket ? "Current Prices Available" : "Check Our Products",
      desc: "Browse our latest steel product prices and specifications.",
    },
    {
      title: hasTodayPriceMoves
        ? `${marketMoveCount} items updated today`
        : "Prices are stable today",
      desc: hasTodayPriceMoves
        ? "Review latest prices before ordering."
        : "Prices stable — proceed with your inquiry anytime.",
    },
    {
      title: "Delivery Terms on Request",
      desc: "Confirm packing, documentation, and destination details with your inquiry.",
    },
  ];
  const heroPills = useMemo<HeroCategoryPill[]>(
    () =>
      getProductBrowseCategories()
        .filter((entry) => entry.group !== "全部")
        .map((entry) => ({
          key: entry.group,
          label: getCategoryEnglishLabel(entry.group),
        })),
    []
  );

  // ✅ 关键：首页快照固定展示 10 条
  const SNAPSHOT_LIMIT = 10;
  const snapshotRowsView = useMemo(() => {
    const arr = Array.isArray(snapshotRowsForRender) ? snapshotRowsForRender : [];
    return arr.slice(0, SNAPSHOT_LIMIT);
  }, [snapshotRowsForRender]);
  const snapshotRowsLoading =
    homeDataLoading || (!!snapshotTab?.key && snapshotTabLoading === snapshotTab.key);

  // ✅ “查看更多”跳转：跟随当前 tab
  const moreHref = useMemo(() => {
    if (!snapshotTab?.key) return "/prices";
    return `/prices?code=${encodeURIComponent(snapshotTab.key)}`;
  }, [snapshotTab]);

  return (
    <main className="min-h-screen bg-white overflow-hidden">
      {/* ========================= 1) Hero Section ========================= */}
      <section className="relative w-full min-h-[500px] md:h-[72vh] lg:h-[76vh] overflow-hidden bg-slate-950">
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
              if (heroSrc !== DEFAULT_HERO) {
                setHeroSrc(DEFAULT_HERO);
                return;
              }
              setHeroSrc(FALLBACK_HERO);
            }}
          />
        </div>

        <div className="absolute inset-0 bg-black/10" />
        <div className="absolute inset-0 bg-gradient-to-b from-black/0 via-black/10 to-black/25" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.04)_0%,rgba(0,0,0,0.16)_55%,rgba(0,0,0,0.30)_100%)]" />

        <div className="relative z-10 gxt-container min-h-[500px] md:h-full flex flex-col justify-center py-4 md:py-6 lg:-translate-y-5">
          <div className="flex justify-center md:justify-start">
            <div className="inline-flex items-center gap-2 rounded-full bg-black/30 border border-white/20 px-3 py-1.5 sm:px-4 sm:py-2 text-[11px] sm:text-[12px] text-white/95 backdrop-blur-md w-fit">
              <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Steel Supply · Fabrication · Quote on Request
            </div>
          </div>

          <div className="mt-4 grid items-start gap-8 md:mt-5 xl:grid-cols-[minmax(0,1fr)_560px] xl:items-end">
            <div className="max-w-[740px] flex flex-col items-center md:items-start text-center md:text-left">
              <h1 className={`${h1Class} text-white drop-shadow-[0_4px_10px_rgba(0,0,0,0.55)]`}>
                {bannerTitle}
              </h1>

              {bannerSubtitle ? (
                <p className="mt-3 max-w-[46rem] text-[16px] font-medium leading-7 text-white/85 sm:text-[18px]">
                  {bannerSubtitle}
                </p>
              ) : null}

              <div className="mt-6 grid grid-cols-2 gap-3 w-full max-w-[420px] sm:flex sm:w-auto sm:max-w-none sm:flex-row sm:gap-4">
                <Link
                  href="/products"
                  prefetch={false}
                  className={`flex w-full items-center justify-center gap-2 px-4 py-3 text-sm sm:text-base ${UI.PrimaryBtn}`}
                >
                  Our Products <ArrowRight size={16} className="hidden sm:block" />
                </Link>
                <Link
                  href="/contact"
                  prefetch={false}
                  className={`flex w-full items-center justify-center gap-2 whitespace-nowrap px-4 py-3 text-sm sm:text-base ${UI.SecondaryBtn}`}
                >
                  Get a Quote <ArrowRight size={16} className="hidden sm:block" />
                </Link>
              </div>

              <div className="mt-6 w-full">
                <div className="flex md:hidden justify-center flex-wrap gap-2">
                  {heroPills.map((p) => (
                    <button
                      key={p.key}
                      onClick={() => router.push(`/products?category=${encodeURIComponent(p.key)}`)}
                      className={`min-h-11 shrink-0 px-3 py-1.5 ${UI.Pill} ${UI.PillText}`}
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
                      className={`min-h-11 shrink-0 px-3 py-1.5 ${UI.Pill} ${UI.PillText}`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* ✅ 右侧数据舱：空间充足时展示，保留真实页面入口 */}
            <div className="relative hidden h-[320px] w-full min-w-0 max-w-[560px] justify-self-end xl:block xl:mt-[26px]">
              <HeroDataCabin className="absolute right-0 top-0 w-full" />
            </div>
          </div>
        </div>
      </section>

      {/* ========================= ✅ How to Order ========================= */}
      <section className={`bg-white ${UI.SectionY}`}>
        <div className="gxt-container">
          <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-yellow-200 bg-yellow-50 px-3 py-1 text-xs font-extrabold text-yellow-700">
                How to Order
              </div>
              <h2 className="mt-3 text-2xl font-extrabold tracking-normal text-gray-950 md:text-3xl">
                4 Simple Steps to Get Your Steel
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-gray-500 md:text-base">
                From product selection to quotation and delivery coordination.
              </p>
            </div>
            <div className="hidden rounded-full border border-gray-200 bg-white px-4 py-2 text-xs font-bold text-gray-500 shadow-sm md:block">
              Browse → Inquire → Confirm → Ship
            </div>
          </div>

          <div className="mt-8 grid gap-5 lg:grid-cols-[1.35fr_0.65fr]">
            <div className="grid gap-3 sm:grid-cols-2">
              {PURCHASE_STEPS.map((step, index) => {
                const Icon = step.icon;
                return (
                  <Link
                    key={step.title}
                    href={step.href}
                    prefetch={false}
                    className="group rounded-2xl border border-gray-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-yellow-200 hover:shadow-md"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gray-950 text-yellow-300 shadow-[0_16px_32px_rgba(15,23,42,0.16)]">
                        <Icon className="h-5 w-5" />
                      </span>
                      <span className="rounded-full bg-gray-50 px-2.5 py-1 text-xs font-black text-gray-400">
                        0{index + 1}
                      </span>
                    </div>
                    <h3 className="mt-5 text-base font-extrabold text-gray-950">{step.title}</h3>
                    <p className="mt-2 min-h-[42px] text-sm leading-6 text-gray-500">{step.desc}</p>
                    <span className="mt-4 inline-flex items-center gap-1 text-sm font-extrabold text-gray-950 group-hover:text-yellow-600">
                      {step.action}
                      <ChevronRight className="h-4 w-4" />
                    </span>
                  </Link>
                );
              })}
            </div>

            <aside className="flex h-full flex-col rounded-2xl border border-gray-200 bg-[linear-gradient(135deg,#0f172a,#111827_54%,#1f2937)] p-5 text-white shadow-[0_22px_60px_rgba(15,23,42,0.22)]">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-yellow-200">Quotation & Ordering</div>
                  <h3 className="mt-1 text-xl font-black">Fast & Reliable Service</h3>
                </div>
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/10 text-yellow-200">
                  <ClipboardList className="h-5 w-5" />
                </span>
              </div>

              <div className="mt-5 space-y-3 text-sm text-white/78">
                <div className="flex gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                  <span>Professional quotations with detailed specifications.</span>
                </div>
                <div className="flex gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                  <span>Packing and documentation requirements confirmed with each quotation.</span>
                </div>
                <div className="flex gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                  <span>Material grade, dimensions, and quantity reviewed before pricing.</span>
                </div>
                <div className="flex gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                  <span>Lead time and delivery terms confirmed before order placement.</span>
                </div>
              </div>

              <div className="mt-auto grid grid-cols-2 gap-3 pt-5">
                <Link
                  href="/products"
                  prefetch={false}
                  className="inline-flex items-center justify-center rounded-full bg-yellow-400 px-4 py-3 text-sm font-extrabold text-gray-950 transition hover:bg-yellow-300"
                >
                  Browse Products
                </Link>
                <Link
                  href="/contact"
                  prefetch={false}
                  className="inline-flex items-center justify-center rounded-full border border-white/18 bg-white/8 px-4 py-3 text-sm font-extrabold text-white transition hover:bg-white/14"
                >
                  Contact Us
                </Link>
              </div>
            </aside>
          </div>
        </div>
      </section>

      {/* Legacy domestic price snapshot remains in code but is not rendered by this export site. */}
      {!EXPORT_INQUIRY_ONLY ? (
        <section id="price-snapshot" className="bg-gray-50 py-14">
          <div className="gxt-container">
            <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full border border-yellow-200 bg-yellow-50 px-3 py-1 text-xs font-extrabold text-yellow-700">
                  Product Pricing
                </div>
                <h2 className="mt-3 text-2xl font-extrabold tracking-normal text-gray-950 md:text-3xl">
                  Steel Product Prices
                </h2>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-gray-500 md:text-base">
                  Real-time prices for our main product lines — specs, grades, and quotes available.
                </p>
              </div>
              <div className="rounded-full border border-gray-200 bg-white px-4 py-2 text-xs font-bold text-gray-500 shadow-sm">
                {snapshotUpdatedText}
              </div>
            </div>

            <div className="mt-8 grid gap-5 lg:grid-cols-[1.35fr_0.65fr] lg:items-stretch">
              {/* ===================== 左侧：快照 ===================== */}
              <div className="flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm lg:h-[680px]">
                <div className="shrink-0 border-b border-gray-100 bg-white px-4 py-4 sm:px-5">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-1 px-1">
                      {(SNAPSHOT_TABS.length
                        ? SNAPSHOT_TABS
                        : [{ key: "", label: "Products" }]
                      ).map((t) => (
                        <button
                          key={t.key || "main"}
                          onClick={() => setSnapshotTab(t)}
                          className={`shrink-0 px-3 py-1.5 rounded-full border text-[12px] sm:text-sm font-semibold transition ${
                            snapshotTab.key === t.key
                              ? "bg-gray-950 text-yellow-300 border-gray-950 shadow-sm"
                              : "bg-gray-50 text-gray-800 border-gray-200 hover:border-yellow-200 hover:bg-yellow-50"
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2">
                      <button
                        onClick={() => setSnapshotDir((d) => (d === "asc" ? "desc" : "asc"))}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full border text-[12px] sm:text-sm font-semibold bg-gray-950 text-white border-gray-950 hover:bg-gray-800 transition"
                        title="Sort by: width → thickness → price"
                      >
                        <ArrowUpDown size={16} />
                        {snapshotDir === "asc" ? "Asc" : "Desc"}
                      </button>

                      <div className="whitespace-nowrap text-xs font-bold text-gray-400">
                        {snapshotUpdatedText}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex-1 min-h-0">
                  {/* Mobile list */}
                  <div className="block md:hidden">
                    {snapshotRowsLoading && snapshotRowsView.length === 0 ? (
                      <div className="space-y-3 bg-gray-50/70 p-3">
                        {Array.from({ length: 4 }).map((_, i) => (
                          <div
                            key={`snapshot-skeleton-${i}`}
                            className="h-[122px] rounded-2xl border border-gray-100 bg-gradient-to-r from-gray-100 via-gray-200 to-gray-100 animate-pulse"
                          />
                        ))}
                      </div>
                    ) : snapshotRowsView.length === 0 ? (
                      <div className="py-16 text-center text-gray-400">No data available</div>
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

                          const specForFavoriteKey = renderSpecPretty(width, thickness, spec);
                          const specPretty = renderPriceSpecWithThickness({
                            productType: item.productType || snapshotTab?.key,
                            spec: specForFavoriteKey,
                            thickness,
                          });

                          // ✅ 修复：首页收藏 key 必须可靠（兼容不同字段名 + 强制兜底）
                          const keyValue = String(
                            item.key || item.k || item.favoriteKey || item.favorite_key || ""
                          ).trim();

                          const favoriteKey =
                            keyValue ||
                            [
                              String(item.productType || ""),
                              String(specForFavoriteKey || spec || ""),
                              String(thickness || ""),
                              String(material || ""),
                            ]
                              .map((x) => String(x || "").trim())
                              .filter(Boolean)
                              .join("|");

                          return (
                            <div
                              key={`${item.productType || "row"}-${derivedId || idx}-${idx}-${favoriteKey || "nokey"}-m`}
                              className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm transition active:scale-[0.99]"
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
                                    <span className="inline-flex items-center bg-gray-950 text-yellow-300 px-2.5 py-1 rounded-full text-xs font-bold">
                                      {specPretty || "—"}
                                    </span>
                                    <span className="inline-flex items-center bg-gray-50 text-gray-700 px-2.5 py-1 rounded-full text-xs font-bold border border-gray-200">
                                      {material ? String(material).toUpperCase() : "—"}
                                    </span>
                                  </div>
                                </div>

                                <div className="text-right shrink-0">
                                  <div className="text-[11px] text-gray-500">Price</div>
                                  <div className="text-lg font-extrabold text-red-600 tabular-nums">
                                    {formatPriceDisplay(tax)}
                                  </div>
                                  <div className="mt-1 text-[11px] text-gray-600 tabular-nums">
                                    Ex-tax:
                                    {!authReady ? (
                                      <span className="text-gray-400">—</span>
                                    ) : isLoggedIn ? (
                                      net === null || net === undefined ? (
                                        <span className="text-gray-400">—</span>
                                      ) : (
                                        formatPriceDisplay(net)
                                      )
                                    ) : (
                                      "Login"
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="mt-3 flex items-center gap-1 text-sm font-extrabold text-gray-950">
                                View Details <ChevronRight size={16} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Desktop table */}
                  <div className="hidden md:flex flex-col h-full min-h-0">
                    <div className="overflow-y-auto flex-1 min-h-0 bg-white">
                      <table className="min-w-full text-sm text-center">
                        <thead className="sticky top-0 z-10 border-b border-gray-200 bg-gray-950 text-yellow-200">
                          <tr>
                            <th className="py-3 px-4 font-extrabold">Spec</th>
                            <th className="py-3 px-4 font-extrabold">Grade</th>
                            <th className="py-3 px-4 font-extrabold">Price (inc.)</th>
                            <th className="py-3 px-4 font-extrabold">Price (ex.)</th>
                          </tr>
                        </thead>

                        <tbody className="divide-y divide-gray-100">
                          {snapshotRowsView.length === 0 ? (
                            <tr>
                              <td colSpan={4} className="py-16 text-gray-400">
                                {snapshotRowsLoading ? "Loading..." : "No data available"}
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

                              const specForFavoriteKey = renderSpecPretty(width, thickness, spec);
                              const specPretty = renderPriceSpecWithThickness({
                                productType: item.productType || snapshotTab?.key,
                                spec: specForFavoriteKey,
                                thickness,
                              });

                              // ✅ 修复：首页收藏 key 必须可靠（兼容不同字段名 + 强制兜底）
                              const keyValue = String(
                                item.key || item.k || item.favoriteKey || item.favorite_key || ""
                              ).trim();

                              const favoriteKey =
                                keyValue ||
                                [
                                  String(item.productType || ""),
                                  String(specForFavoriteKey || spec || ""),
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
                                  className="cursor-pointer transition hover:bg-yellow-50/80"
                                >
                                  <td className="py-3 px-4 text-gray-900 font-semibold">
                                    {specPretty || "—"}
                                  </td>

                                  <td className="py-3 px-4 text-gray-600">
                                    {material ? String(material).toUpperCase() : "—"}
                                  </td>

                                  <td className="py-3 px-4 text-red-600 font-bold">
                                    ¥{formatPriceDisplay(tax)}/t
                                  </td>

                                  <td className="py-3 px-4 text-gray-600">
                                    {!authReady ? (
                                      <span className="text-gray-400">—</span>
                                    ) : isLoggedIn ? (
                                      net === null || net === undefined ? (
                                        <span className="text-gray-400">—</span>
                                      ) : (
                                        `¥${formatPriceDisplay(net)}/t`
                                      )
                                    ) : (
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          goLoginWithNext(getCurrentPathWithQuery());
                                        }}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] bg-gray-950 border border-gray-950 text-yellow-200 hover:bg-gray-800"
                                      >
                                        <Lock size={12} />
                                        Login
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
                <div className="shrink-0 flex items-center justify-between gap-3 border-t border-gray-100 bg-white px-4 py-3 sm:px-5">
                  <div className="text-xs font-bold text-gray-400">
                    Showing top {SNAPSHOT_LIMIT} entries
                  </div>
                  <div className="flex items-center gap-4">
                    <button
                      onClick={() => router.push(moreHref)}
                      className="inline-flex items-center gap-1 rounded-full bg-gray-950 px-3 py-1.5 text-sm font-extrabold text-white transition hover:bg-gray-800"
                      title="View all prices"
                    >
                      View All <ChevronRight size={16} />
                    </button>
                  </div>
                </div>
              </div>

              {/* ===================== Right sidebar: Market ===================== */}
              <aside className="flex flex-col rounded-2xl border border-gray-900 bg-[linear-gradient(135deg,#0f172a,#111827_58%,#1f2937)] text-white shadow-[0_22px_60px_rgba(15,23,42,0.18)] lg:h-[680px] lg:overflow-hidden">
                <div className="flex flex-1 flex-col p-4 sm:p-5 lg:min-h-0">
                  <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-5 shadow-sm">
                    <div className="inline-flex rounded-full border border-yellow-300/25 bg-yellow-300/10 px-3 py-1 text-xs font-extrabold text-yellow-200">
                      Market Insight
                    </div>
                    <div className="mt-4 text-[22px] font-black leading-snug text-white sm:text-2xl">
                      {purchaseDecisionTitle}
                    </div>
                    <div
                      className="mt-3 truncate text-sm font-medium leading-6 text-white/62"
                      title={purchaseDecisionDesc}
                    >
                      {purchaseDecisionDesc}
                    </div>
                    <div className="mt-4 border-t border-white/10 pt-3 text-xs font-semibold text-white/42">
                      Updated
                      <span className="ml-2 tabular-nums text-yellow-100">
                        {finalPriceUpdatedAt}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-3">
                    {decisionMetrics.map((item) => (
                      <div
                        key={item.label}
                        className="rounded-2xl border border-white/10 bg-white/[0.06] px-3 py-3"
                      >
                        <div className="text-[11px] font-bold text-white/40">{item.label}</div>
                        <div className="mt-2 truncate text-base font-extrabold text-white">
                          {item.value}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-5 min-h-0 flex-1 overflow-y-auto pr-1">
                    <div className="mb-3 text-sm font-extrabold text-white">Market Signals</div>
                    <div className="space-y-3">
                      {decisionSignals.map((item) => (
                        <div
                          key={item.title}
                          className="flex gap-3 rounded-2xl border border-white/10 bg-white/[0.055] px-4 py-3"
                        >
                          <span className="mt-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-300/10 text-emerald-300">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          </span>
                          <div className="min-w-0">
                            <div className="text-sm font-extrabold text-white">{item.title}</div>
                            <div className="mt-1 text-xs leading-5 text-white/55">{item.desc}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="mt-4 grid shrink-0 grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => router.push(moreHref)}
                      className="inline-flex items-center justify-center rounded-full bg-yellow-400 px-4 py-3 text-sm font-extrabold text-gray-950 transition hover:bg-yellow-300"
                    >
                      View Prices
                    </button>
                    <button
                      type="button"
                      onClick={() => router.push("/contact")}
                      className="inline-flex items-center justify-center rounded-full border border-white/18 bg-white/8 px-4 py-3 text-sm font-extrabold text-white transition hover:bg-white/14"
                    >
                      Contact Us
                    </button>
                  </div>
                </div>
              </aside>
            </div>
          </div>
        </section>
      ) : null}

      {/* ========================= 3) Featured Projects ========================= */}
      <section className="bg-white py-14" data-scroll-top-avoid>
        <div className="gxt-container">
          <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-yellow-200 bg-yellow-50 px-3 py-1 text-xs font-extrabold text-yellow-700">
                Fabrication & Projects
              </div>
              <h2 className="mt-3 text-2xl font-extrabold tracking-normal text-gray-950 md:text-3xl">
                Featured Projects
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-gray-500 md:text-base">
                Real project cases showcasing our fabrication capabilities — custom orders welcome.
              </p>
            </div>
            <Link
              href="/projects"
              prefetch={false}
              className="inline-flex w-fit items-center gap-1 rounded-full border border-gray-200 bg-white px-4 py-2 text-sm font-extrabold text-gray-950 shadow-sm transition hover:border-yellow-200 hover:bg-yellow-50"
            >
              View All Projects
              <ChevronRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-2">
            {homeDataLoading && (resolvedProjects || []).length === 0
              ? Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={`project-skeleton-${i}`}
                    className="h-[320px] animate-pulse rounded-2xl border border-gray-200 bg-gradient-to-r from-gray-100 via-gray-200 to-gray-100"
                  />
                ))
              : (resolvedProjects || []).slice(0, 4).map((project) => {
                  if (!project) return null;
                  const projectDisplay = getProjectDisplay(project.code || "");
                  const projectTitle = projectDisplay?.title ?? "Custom Steel Fabrication Project";
                  const projectSummary =
                    projectDisplay?.summary ??
                    "Custom steel fabrication based on customer drawings and specifications.";
                  return (
                    <article
                      key={project.id || project.code}
                      className="group overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                    >
                      <div className="relative aspect-[16/9] overflow-hidden bg-gray-950">
                        {project.mainImageUrl ? (
                          <>
                            <Image
                              src={project.mainImageUrl}
                              alt={projectTitle}
                              fill
                              className="object-cover transition-transform duration-500 group-hover:scale-105"
                              loading="lazy"
                              sizes="(max-width: 1024px) 100vw, 50vw"
                            />
                          </>
                        ) : (
                          <div className="absolute inset-0 flex items-center justify-center">
                            <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-white/10 text-yellow-300 shadow-lg backdrop-blur-sm">
                              <Wrench className="h-10 w-10" />
                            </div>
                          </div>
                        )}

                        <div className="absolute top-4 left-4">
                          <span className="rounded-full border border-yellow-300/25 bg-yellow-300/15 px-3 py-1 text-xs font-extrabold text-yellow-100 shadow-md backdrop-blur">
                            Custom Fabrication
                          </span>
                        </div>
                      </div>

                      <div className="p-5 sm:p-6">
                        <h3 className="mb-3 text-lg font-extrabold text-gray-950 transition group-hover:text-gray-800">
                          {projectTitle}
                        </h3>

                        <p className="mb-5 line-clamp-2 text-sm leading-6 text-gray-500">
                          {projectSummary}
                        </p>

                        <div className="flex items-center justify-between">
                          <Link
                            href={
                              project.href ||
                              `/projects/${encodeURIComponent(String(project.code || ""))}`
                            }
                            prefetch={false}
                            className="inline-flex min-h-11 items-center gap-1 rounded-full bg-gray-950 px-3 py-1.5 text-sm font-extrabold text-white transition hover:bg-gray-800"
                          >
                            Learn More
                            <ChevronRight className="h-4 w-4" />
                          </Link>

                          <div className="flex items-center gap-1 rounded-full bg-yellow-50 px-2.5 py-1 text-xs font-bold text-yellow-700">
                            <CheckCircle2 className="h-3 w-3" />
                            <span>Customizable</span>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
          </div>
        </div>
      </section>

      {/* ========================= 4) About Us ========================= */}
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
    </main>
  );
}
