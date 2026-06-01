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
  BadgeCheck,
  ClipboardList,
  Truck,
  Factory,
  FileText,
  Lock,
  ArrowUpDown,
  ChevronRight,
  Ruler,
  Wrench,
  Clock,
  CheckCircle2,
} from "lucide-react";

// --- 引入详情页标准的行为监测 Hooks ---
import useViewTimeTracker from "@/hooks/useViewTimeTracker";
import useProductClick from "@/hooks/useProductClick";

import TypingTagline from "@/components/TypingTagline";
import SectionTitle from "@/components/SectionTitle";
import PurchaseGraph from "@/components/home/PurchaseGraph";
import {
  BASE_PRICE_PRODUCTS,
  getProductBrowseCategories,
  getProductBrowseCategory,
} from "@/lib/productCatalog";

// ✅ 新右侧栏：价格涨跌 + 指数（通用组件）
import PriceDeltaPanel, { type PriceDeltaGroup } from "@/components/market/PriceDeltaPanel";
import type { SxtIndexData } from "@/components/market/SxtIndexPanel";
import { formatDateInShanghai } from "@/lib/date";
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
type NewsItem = { id: number | null; title: string; date: string | null; desc: string };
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

const PRODUCT_PREVIEW_IMAGES: Record<string, string> = {
  strip_hot: "/products/image/1769519965110_6oy82wduog7.webp",
  strip_galvanized: "/products/image/1769519159788_omys0ogerxo.webp",
  square_rect_pipe: "/uploads/1768001873819_89576674c4a0b47c2ae62f75a2903a6e.JPG",
  galvanized_square_rect_pipe: "/uploads/1768002187535_70fe06520f892318b9c613ba5b20467d.JPG",
  pipe_gi: "/uploads/1768002231886_cc95dd3a08e025991ffa0db4c1fc48bf.JPG",
  c_steel: "/products/image/1768726001061_1jw7wua14dq.webp",
  z_steel: "/products/image/1768726001061_1jw7wua14dq.webp",
};

const PRODUCT_PREVIEW_FALLBACK_IMAGE = "/products/image/1769519965110_6oy82wduog7.webp";

const DOCUMENT_PREVIEW_SLIDES = [
  {
    title: "钢材报价单",
    tag: "报价确认",
    badge: "含税 / 不含税",
    image: "/home-doc-previews/quote-list-redacted.png",
    note: "收藏清单可生成客户报价单",
  },
  {
    title: "钢材销售合同",
    tag: "签订合同",
    badge: "对公结算",
    image: "/home-doc-previews/contract-redacted.png",
    note: "报价确认后进入合同流程",
  },
];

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
  const [homeDataLoading, setHomeDataLoading] = useState(
    (priceRows?.length || 0) === 0 && (projects?.length || 0) === 0
  );
  const [snapshotTabLoading, setSnapshotTabLoading] = useState<string | null>(null);
  const [quotePreviewIndex, setQuotePreviewIndex] = useState(0);
  const [documentPreviewIndex, setDocumentPreviewIndex] = useState(0);
  const fetchedSnapshotTypesRef = useRef(new Set<string>());
  const hasInitialHomeData = (priceRows?.length || 0) > 0 || (projects?.length || 0) > 0;

  // ✅ 默认选中第一个主营品类（已去掉“全部”）
  const [snapshotTab, setSnapshotTab] = useState<SnapshotTab>(
    SNAPSHOT_TABS[0] || { key: "", label: "主营" }
  );

  // ✅ 左侧快照：只留一个“升/降序”按钮（默认降序）
  const [snapshotDir, setSnapshotDir] = useState<"asc" | "desc">("desc");

  const { isLoggedIn, authReady } = useIsLoggedIn();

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

  useEffect(() => {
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

  const snapshotUpdatedText = useMemo(() => {
    const rows = snapshotTab?.key ? filteredSnapshotRows : resolvedPriceRows || [];
    const times = rows
      .map((r) => (r.updatedAt ? new Date(r.updatedAt).getTime() : 0))
      .filter((t) => t > 0);

    if (!times.length) return "— 更新";

    const t = Math.max(...times);
    const d = new Date(t);
    return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, "0")}/${String(
      d.getDate()
    ).padStart(2, "0")} 更新`;
  }, [filteredSnapshotRows, resolvedPriceRows, snapshotTab]);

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
  const marketMoveCount = activePriceGroups.reduce(
    (sum, group) => sum + (group.items?.length || 0),
    0
  );
  const purchaseDecisionTitle = hasTodayPriceMoves
    ? "今天建议先核价再锁单"
    : hasPriceWatchBasket
      ? "今天适合按需询价"
      : "先查看主营报价";
  const purchaseDecisionDesc = hasTodayPriceMoves
    ? "仓库价有变，先核规格与可发量。"
    : hasPriceWatchBasket
      ? "报价稳定，先确认规格与可发量。"
      : "先按主营报价沟通采购需求。";
  const decisionMetrics = [
    {
      label: "报价状态",
      value: hasTodayPriceMoves ? "有异动" : hasPriceWatchBasket ? "稳定" : "待接入",
    },
    { label: "库存确认", value: "需复核" },
    { label: "成交建议", value: hasTodayPriceMoves ? "先核价" : "按需锁价" },
  ];
  const decisionSignals = [
    {
      title: hasPriceWatchBasket ? "主报价可参考" : "主报价优先",
      desc: "左侧报价表为当前主营报价入口。",
    },
    {
      title: hasTodayPriceMoves ? `${marketMoveCount} 个仓库价有变化` : "仓库报价无明显异动",
      desc: hasTodayPriceMoves ? "成交前建议逐项核对。" : "今天可按常规询价节奏推进。",
    },
    {
      title: "成交前确认库存",
      desc: "大批量或指定仓库，以客服实时确认为准。",
    },
  ];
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
  const snapshotRowsLoading =
    homeDataLoading || (!!snapshotTab?.key && snapshotTabLoading === snapshotTab.key);

  const quotePreviewSlides = useMemo(() => {
    const slides: Array<{
      productType: string;
      productName: string;
      href: string;
      image: string;
      spec: string;
      material: string;
      tax: unknown;
      net: unknown;
      warehouse: string;
    }> = [];
    const seenTypes = new Set<string>();

    for (const item of resolvedPriceRows || []) {
      if (!item) continue;
      const productType = String(item.productType || "").trim();
      if (!productType || seenTypes.has(productType)) continue;

      const { tax, net, spec } = normalizeRow(item);
      if (tax === null || tax === undefined || formatPriceDisplay(tax) === "--") continue;

      const fb = parseSpecFallback(spec);
      const width = item.width != null ? String(item.width) : fb.width;
      const thickness = item.thickness != null ? String(item.thickness) : fb.thickness;
      const material = item.material != null ? String(item.material) : fb.material;
      const specForDisplay = renderSpecPretty(width, thickness, spec);
      const specPretty = renderPriceSpecWithThickness({
        productType,
        spec: specForDisplay,
        thickness,
      });

      seenTypes.add(productType);
      slides.push({
        productType,
        productName: item.productName || "钢材现货",
        href: item.href || `/prices?code=${encodeURIComponent(productType)}`,
        image:
          resolveUrl(item.mainImageUrl) ||
          PRODUCT_PREVIEW_IMAGES[productType] ||
          PRODUCT_PREVIEW_FALLBACK_IMAGE,
        spec: specPretty || spec || "多规格可选",
        material: material ? String(material).toUpperCase() : "Q235/Q355",
        tax,
        net,
        warehouse: item.factory || "大邱庄",
      });

      if (slides.length >= 3) break;
    }

    if (slides.length) return slides;

    return [
      {
        productType: "strip_hot",
        productName: "热轧带钢",
        href: "/prices?code=strip_hot",
        image: PRODUCT_PREVIEW_FALLBACK_IMAGE,
        spec: "多规格可选",
        material: "Q195/Q235",
        tax: null,
        net: null,
        warehouse: "大邱庄",
      },
    ];
  }, [resolvedPriceRows]);

  const quotePreview = quotePreviewSlides[quotePreviewIndex % quotePreviewSlides.length];
  const documentPreview =
    DOCUMENT_PREVIEW_SLIDES[documentPreviewIndex % DOCUMENT_PREVIEW_SLIDES.length];

  useEffect(() => {
    if (quotePreviewSlides.length <= 1) return;
    const timer = window.setInterval(() => {
      setQuotePreviewIndex((current) => (current + 1) % quotePreviewSlides.length);
    }, 4200);
    return () => window.clearInterval(timer);
  }, [quotePreviewSlides.length]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setDocumentPreviewIndex((current) => (current + 1) % DOCUMENT_PREVIEW_SLIDES.length);
    }, 4600);
    return () => window.clearInterval(timer);
  }, []);

  // ✅ “查看更多”跳转：跟随当前 tab
  const moreHref = useMemo(() => {
    if (!snapshotTab?.key) return "/prices";
    return `/prices?code=${encodeURIComponent(snapshotTab.key)}`;
  }, [snapshotTab]);

  return (
    <main className="min-h-screen bg-white overflow-hidden">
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

            {/* ✅ 右侧业务星图：只放真实可点击页面，兼顾首页内链 */}
            <div className="relative hidden h-[320px] w-full max-w-[620px] justify-self-end lg:block lg:mt-[38px] xl:mt-[44px]">
              <PurchaseGraph
                variant="desktop"
                className="absolute right-0 top-0 w-[min(560px,46vw)]"
              />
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
                {/* 1) 手机端产品星链 */}
                <div className="rounded-2xl border border-gray-200 bg-white p-4 sm:col-span-2 lg:col-span-1">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-gray-50 border border-gray-200">
                      <Ruler className="w-4 h-4 text-gray-600" />
                    </span>
                    <div className="text-sm font-extrabold text-gray-900">① 产品菜单</div>
                  </div>

                  <div className="mt-3">
                    <PurchaseGraph variant="mobile" />
                  </div>

                  <div className="mt-3 text-xs text-gray-500">
                    一级目录连接产品大类，二级节点进入具体产品筛选。
                  </div>
                </div>

                {/* 2) 收藏夹星链 */}
                <div className="rounded-2xl border border-gray-200 bg-white p-4">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-gray-50 border border-gray-200">
                      <Ruler className="w-4 h-4 text-gray-600" />
                    </span>
                    <div className="text-sm font-extrabold text-gray-900">② 收藏报价</div>
                  </div>

                  <div className="mt-3">
                    <PurchaseGraph variant="favorites" />
                  </div>

                  <div className="mt-3 text-xs text-gray-500">
                    收藏夹、复制报价、下载报价单、报价清单需登录后使用。
                  </div>
                </div>

                {/* 3) 产品详情页报价预览 */}
                <div className="rounded-2xl border border-gray-200 bg-white p-4">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-gray-50 border border-gray-200">
                      <FileText className="w-4 h-4 text-gray-600" />
                    </span>
                    <div className="text-sm font-extrabold text-gray-900">③ 生成报价</div>
                  </div>

                  <div className="mt-3 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-[0_18px_45px_rgba(15,23,42,0.08)]">
                    <div className="grid min-h-[300px] md:grid-cols-[1.08fr_0.92fr]">
                      <div className="relative min-h-[230px] overflow-hidden bg-slate-900">
                        <Image
                          src={quotePreview.image}
                          alt={quotePreview.productName}
                          fill
                          className="object-cover"
                          sizes="(max-width: 768px) 100vw, 50vw"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/0 to-black/10" />
                        <span className="absolute left-3 top-3 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-extrabold text-white shadow-lg">
                          {quotePreview.material}
                        </span>
                        <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between gap-3">
                          <div className="min-w-0">
                            <div className="truncate text-2xl font-black text-white drop-shadow">
                              {quotePreview.productName}
                            </div>
                            <div className="mt-1 text-xs font-bold text-white/75">
                              {quotePreview.spec}
                            </div>
                          </div>
                          <span className="shrink-0 rounded-full bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-700 shadow">
                            现货
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-col justify-between bg-gradient-to-b from-white to-gray-50 p-5">
                        <div>
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-xs font-black text-gray-400">产品详情页预览</div>
                              <div className="mt-2 inline-flex rounded-md border border-orange-100 bg-orange-50 px-2 py-1 text-[11px] font-black text-orange-600">
                                REAL-TIME
                              </div>
                            </div>
                            <div className="rounded-full border border-emerald-100 bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-700">
                              今日报价
                            </div>
                          </div>

                          <div className="mt-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-[0_12px_30px_rgba(15,23,42,0.06)]">
                            <div className="text-xs font-bold text-gray-500">今日指导价</div>
                            <div className="mt-2 flex items-end gap-1.5 whitespace-nowrap">
                              <span className="shrink-0 text-base font-black text-red-600">¥</span>
                              <span className="min-w-0 text-[34px] font-black leading-none tracking-tight text-red-600 tabular-nums sm:text-[36px]">
                                {formatPriceDisplay(quotePreview.tax)}
                              </span>
                              <span className="shrink-0 pb-1 text-xs font-bold text-gray-500">
                                元/吨
                              </span>
                            </div>
                            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3 text-xs font-bold text-gray-600">
                              <span>
                                型号：
                                <b className="ml-1 text-gray-950">{quotePreview.spec}</b>
                              </span>
                              <span className="rounded-full bg-red-50 px-2 py-1 text-red-600">
                                含13%专票
                              </span>
                            </div>
                          </div>

                          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                            <div className="rounded-xl border border-gray-100 bg-white px-3 py-2.5 shadow-sm">
                              <div className="font-bold text-gray-400">材质牌号</div>
                              <div className="mt-1 font-extrabold text-gray-950">
                                {quotePreview.material}
                              </div>
                            </div>
                            <div className="rounded-xl border border-gray-100 bg-white px-3 py-2.5 shadow-sm">
                              <div className="font-bold text-gray-400">仓库/产地</div>
                              <div className="mt-1 font-extrabold text-gray-950">
                                {quotePreview.warehouse}
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="mt-4 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-1.5">
                            {quotePreviewSlides.map((slide, index) => (
                              <button
                                key={`${slide.productType}-${index}`}
                                type="button"
                                onClick={() => setQuotePreviewIndex(index)}
                                aria-label={`切换到${slide.productName}`}
                                className={`h-1.5 rounded-full transition-all ${
                                  index === quotePreviewIndex % quotePreviewSlides.length
                                    ? "w-5 bg-gray-950"
                                    : "w-1.5 bg-gray-300"
                                }`}
                              />
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => router.push(quotePreview.href)}
                            className="inline-flex items-center gap-1 rounded-full bg-orange-500 px-4 py-2 text-xs font-extrabold text-white shadow-lg shadow-orange-500/20 hover:bg-orange-600"
                          >
                            查看详情
                            <ChevronRight className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 text-xs text-gray-500">
                    当前卡片映射首页实时报价行，价格更新后同步变化。
                  </div>
                </div>

                {/* 4) 报价单与合同文件预览 */}
                <div className="rounded-2xl border border-gray-200 bg-white p-4">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-gray-50 border border-gray-200">
                      <ClipboardList className="w-4 h-4 text-gray-600" />
                    </span>
                    <div className="text-sm font-extrabold text-gray-900">④ 签订合同</div>
                  </div>

                  <div className="mt-3 overflow-hidden rounded-2xl border border-gray-200 bg-[linear-gradient(135deg,#f8fafc_0%,#ffffff_48%,#eef2f7_100%)] p-4 shadow-[0_18px_45px_rgba(15,23,42,0.08)]">
                    <div className="grid min-h-[300px] md:grid-cols-[1fr_0.76fr] gap-4">
                      <div className="relative min-h-[300px] overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-[0_20px_50px_rgba(15,23,42,0.12)]">
                        <Image
                          src={documentPreview.image}
                          alt={documentPreview.title}
                          fill
                          className="object-contain p-3"
                          sizes="(max-width: 768px) 100vw, 50vw"
                        />
                        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-white via-white/92 to-transparent px-4 py-3">
                          <span className="text-xs font-black tracking-wide text-gray-500">
                            {documentPreview.title}
                          </span>
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-red-100 bg-red-50 px-3 py-1 text-xs font-black text-red-600 shadow-sm">
                            <BadgeCheck className="h-3.5 w-3.5" />
                            {documentPreview.badge}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-col justify-between rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
                        <div>
                          <div className="inline-flex rounded-full border border-gray-200 bg-gray-50 px-3 py-1 text-xs font-extrabold text-gray-500">
                            收藏清单 → 报价单 → 合同
                          </div>
                          <div className="mt-4 text-2xl font-black leading-tight text-gray-950">
                            报价确认后，进入合同与发货流程
                          </div>
                          <div className="mt-3 text-sm leading-6 text-gray-500">
                            {documentPreview.note}
                          </div>

                          <div className="mt-5 space-y-3 text-sm font-bold text-gray-700">
                            <div className="flex items-center gap-2 rounded-xl bg-yellow-50 px-3 py-2">
                              <FileText className="h-4 w-4 text-yellow-300" />
                              报价单可用于客户沟通
                            </div>
                            <div className="flex items-center gap-2 rounded-xl bg-sky-50 px-3 py-2">
                              <Clock className="h-4 w-4 text-sky-300" />
                              确认后当天可排车发货
                            </div>
                            <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2">
                              <Truck className="h-4 w-4 text-emerald-300" />
                              支持自提或物流配送
                            </div>
                          </div>
                        </div>

                        <div className="mt-4 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-1.5">
                            {DOCUMENT_PREVIEW_SLIDES.map((slide, index) => (
                              <button
                                key={slide.title}
                                type="button"
                                onClick={() => setDocumentPreviewIndex(index)}
                                aria-label={`切换到${slide.title}`}
                                className={`h-1.5 rounded-full transition-all ${
                                  index === documentPreviewIndex % DOCUMENT_PREVIEW_SLIDES.length
                                    ? "w-5 bg-gray-950"
                                    : "w-1.5 bg-gray-300"
                                }`}
                              />
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => router.push("/favorites")}
                            className="inline-flex items-center gap-1 rounded-full bg-gray-950 px-3 py-2 text-xs font-extrabold text-white hover:bg-gray-800"
                          >
                            查看收藏
                            <ChevronRight className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 text-xs text-gray-500">
                    收藏清单可生成报价单，确认后再进入合同与发货。
                  </div>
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
                  {snapshotRowsLoading && snapshotRowsView.length === 0 ? (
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
                          <th className="py-3 px-4">材质</th>
                          <th className="py-3 px-4">含税</th>
                          <th className="py-3 px-4">不含税</th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-gray-100">
                        {snapshotRowsView.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="py-16 text-gray-400">
                              {snapshotRowsLoading ? "加载中..." : "暂无报价"}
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
                                className="cursor-pointer hover:bg-yellow-50 transition"
                              >
                                <td className="py-3 px-4 text-gray-900 font-semibold">
                                  {specPretty || "—"}
                                </td>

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
            <aside className="flex flex-col rounded-2xl border border-gray-200 bg-white shadow-sm lg:h-[680px] lg:overflow-hidden">
              <div className="flex flex-1 flex-col p-4 sm:p-5 lg:min-h-0">
                <div className="rounded-2xl border border-gray-100 bg-gray-950 p-5 text-white shadow-sm">
                  <div className="inline-flex rounded-full bg-yellow-400/10 px-3 py-1 text-xs font-extrabold text-yellow-300">
                    今日采购建议
                  </div>
                  <div className="mt-4 text-[22px] font-black leading-snug sm:text-2xl">
                    {purchaseDecisionTitle}
                  </div>
                  <div
                    className="mt-3 truncate text-sm font-medium leading-6 text-gray-300"
                    title={purchaseDecisionDesc}
                  >
                    {purchaseDecisionDesc}
                  </div>
                  <div className="mt-4 border-t border-white/10 pt-3 text-xs font-semibold text-gray-500">
                    数据时间
                    <span className="ml-2 tabular-nums text-gray-300">{finalPriceUpdatedAt}</span>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-3">
                  {decisionMetrics.map((item) => (
                    <div
                      key={item.label}
                      className="rounded-2xl border border-gray-100 bg-gray-50 px-3 py-3"
                    >
                      <div className="text-[11px] font-bold text-gray-400">{item.label}</div>
                      <div className="mt-2 truncate text-base font-extrabold text-gray-950">
                        {item.value}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-5 min-h-0 flex-1 overflow-y-auto pr-1">
                  <div className="mb-3 text-sm font-extrabold text-gray-950">采购信号</div>
                  <div className="space-y-3">
                    {decisionSignals.map((item) => (
                      <div
                        key={item.title}
                        className="flex gap-3 rounded-2xl border border-gray-100 bg-white px-4 py-3"
                      >
                        <span className="mt-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-extrabold text-gray-900">{item.title}</div>
                          <div className="mt-1 text-xs leading-5 text-gray-500">{item.desc}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-4 grid shrink-0 grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => router.push(moreHref)}
                    className="inline-flex items-center justify-center rounded-full bg-gray-950 px-4 py-3 text-sm font-extrabold text-white transition hover:bg-gray-800"
                  >
                    查看报价
                  </button>
                  <button
                    type="button"
                    onClick={() => router.push("/contact")}
                    className="inline-flex items-center justify-center rounded-full border border-gray-200 bg-white px-4 py-3 text-sm font-extrabold text-gray-900 transition hover:bg-gray-50"
                  >
                    确认库存
                  </button>
                </div>
              </div>
            </aside>
          </div>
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
    </main>
  );
}
