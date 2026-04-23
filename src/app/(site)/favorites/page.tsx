"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileText,
  FolderOpen,
  Heart,
  Lock,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { resolveProductCode } from "@/lib/productCatalog";
import { splitUnifiedKey } from "@/lib/pricing/unifiedSnapshot";
import { connectWebSocket } from "@/lib/socket";
import {
  createDefaultPermissionMap,
  type UserFeatureKey,
} from "@/lib/user-feature-permission-keys";
import { isMeterOnlySteelType, isPipeType, isProfileType } from "@/lib/weightCalc";
import { buildSteelHashRangeCandidates } from "@/lib/specParser";
import { applyChineseFont } from "@/utils/jspdf-chinese-font";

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
  weight?: number | null;
  weightPerMeter?: number | null;
  weightPerPiece?: number | null;
  pieceLengthM?: number | null;
};

type RowInputDraft = {
  tons: string;
  meters: string;
  pieces: string;
};

type WeightFallback = {
  weightPerMeter: number | null;
  weightPerPiece: number | null;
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
  weight: number | null;
  weightPerMeter: number | null;
  weightPerPiece: number | null;
  pieceLengthM: number | null;
};

type FavoriteListSummary = {
  id: number;
  name: string;
  createdAt: string;
  updatedAt: string;
  itemCount: number;
};

const FAVORITES_QUOTE_COMPANY_NAME = "天津市钢信通商贸有限公司";
const FAVORITES_QUOTE_CONTACT_PERSON = "王娜";
const FAVORITES_QUOTE_CONTACT_PHONE = "15620702717";
const FAVORITES_QUOTE_VALIDITY = "报价当日有效";
const FAVORITES_QUOTE_VALIDITY_STAMP_SRC = "/quote-validity-stamp.png";

async function loadImageAsDataUrl(src: string) {
  const response = await fetch(src);
  if (!response.ok) {
    throw new Error("报价章图片加载失败");
  }
  const blob = await response.blob();

  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("报价章图片读取失败"));
    reader.readAsDataURL(blob);
  });
}

function normalizeDraftMap(value: unknown): Record<string, RowInputDraft> {
  if (!value || typeof value !== "object") return {};

  const entries = Object.entries(value as Record<string, unknown>).map(([key, item]) => {
    const record = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
    return [
      String(key),
      {
        tons: String(record.tons ?? ""),
        meters: String(record.meters ?? ""),
        pieces: String(record.pieces ?? ""),
      },
    ] as const;
  });

  return Object.fromEntries(entries);
}

function formatMoney(v?: number | null) {
  if (v === null || v === undefined) return "";
  const n = Number(v);
  if (!Number.isFinite(n)) return "";
  return n.toLocaleString("zh-CN");
}

function toPositiveNumberOrNull(v?: number | string | null) {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}

function formatWeight(v?: number | null) {
  if (v === null || v === undefined) return "";
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return "";
  return n.toLocaleString("zh-CN", { minimumFractionDigits: 0, maximumFractionDigits: 3 });
}

function formatPieceWeight(v?: number | null) {
  if (v === null || v === undefined) return "";
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return "";
  return n.toLocaleString("zh-CN", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
}

function formatDateTime(value: Date) {
  const pad = (num: number) => String(num).padStart(2, "0");
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())} ${pad(value.getHours())}:${pad(value.getMinutes())}`;
}

function normalizeDisplayText(v?: string | number | null) {
  const text = String(v ?? "").trim();
  if (!text) return "";
  const lower = text.toLowerCase();
  if (lower === "-" || lower === "—" || lower === "null" || lower === "undefined") return "";
  return text;
}

function buildWechatSpecText(spec?: string | null, thickness?: string | null) {
  const specText = normalizeDisplayText(spec);
  const thicknessText = normalizeDisplayText(thickness);

  if (!specText) return "";
  if (!thicknessText) return specText;
  if (specText.includes(thicknessText)) return specText;
  return `${specText}*${thicknessText}`;
}

function parseTonValue(v?: string) {
  const n = Number(String(v ?? "").trim());
  if (!Number.isFinite(n) || n <= 0) return 0;
  return n;
}

function parsePositiveNumber(v?: string) {
  const n = Number(String(v ?? "").trim());
  if (!Number.isFinite(n) || n <= 0) return 0;
  return n;
}

function parseRowThickness(v?: string | null) {
  const text = String(v ?? "").trim();
  if (!text) return null;
  const m = text.match(/[0-9]+(?:\.[0-9]+)?/);
  if (!m) return null;
  const n = Number(m[0]);
  return Number.isFinite(n) && n > 0 ? n : null;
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

function buildProfileSpecCandidates(specRaw: string): string[] {
  const s = String(specRaw || "").trim();
  if (!s) return [];
  if (s.includes("#")) return buildSteelHashRangeCandidates(s);
  const out = [s];
  const addStar = s.match(/^([0-9]+(?:\.[0-9]+)?#)([^*].+)$/);
  if (addStar) out.push(`${addStar[1]}*${addStar[2]}`);
  out.push(s.replace(/#\*/g, "#"));
  return Array.from(new Set(out.filter(Boolean)));
}

function resolveRowProductType(productType?: string | null, productName?: string | null) {
  return (
    resolveProductCode(productType) ||
    resolveProductCode(productName) ||
    String(productType || "").trim()
  );
}

function isRoundSteelRow(productType?: string | null, productName?: string | null) {
  const resolvedType = resolveRowProductType(productType, productName);
  return resolvedType === "round_steel" || resolvedType === "round_gi_steel";
}

function resolveWeightMode(row: {
  productType?: string | null;
  productName?: string | null;
  weight?: number | null;
  weightPerMeter: number | null;
  weightPerPiece: number | null;
  pieceLengthM?: number | null;
}) {
  const productType = String(row.productType || "").trim();
  const productName = String(row.productName || "")
    .trim()
    .toLowerCase();
  const pipePieceLength =
    row.pieceLengthM != null &&
    Number.isFinite(Number(row.pieceLengthM)) &&
    Number(row.pieceLengthM) > 0
      ? Number(row.pieceLengthM)
      : 6;

  const isMeterBased =
    productType === "c_steel" ||
    productType === "z_steel" ||
    isMeterOnlySteelType(productType) ||
    productName.includes("带钢") ||
    productName.includes("卷") ||
    productName.includes("彩涂") ||
    productName.includes("板");

  const isPieceBased =
    !isMeterBased &&
    (isPipeType(productType) ||
      (isProfileType(productType) && productType !== "c_steel" && productType !== "z_steel") ||
      productName.includes("管") ||
      productName.includes("角钢") ||
      productName.includes("槽钢") ||
      productName.includes("h型钢") ||
      productName.includes("工字钢"));

  const fallbackWeight =
    row.weight != null && Number.isFinite(Number(row.weight)) ? Number(row.weight) : null;

  if (isMeterBased) {
    return {
      meter:
        row.weightPerMeter != null
          ? row.weightPerMeter
          : row.weightPerPiece != null
            ? row.weightPerPiece
            : fallbackWeight,
      piece: null,
      secondaryInputType: "meter" as const,
    };
  }

  if (isPieceBased) {
    const derivedPieceWeight =
      row.weightPerPiece != null
        ? row.weightPerPiece
        : isPipeType(productType) && row.weightPerMeter != null
          ? row.weightPerMeter * pipePieceLength
          : row.weightPerMeter != null
            ? row.weightPerMeter
            : fallbackWeight;

    return {
      meter: null,
      piece: derivedPieceWeight,
      secondaryInputType: "piece" as const,
    };
  }

  if (row.weightPerMeter != null) {
    return { meter: row.weightPerMeter, piece: null, secondaryInputType: "meter" as const };
  }

  if (row.weightPerPiece != null) {
    return { meter: null, piece: row.weightPerPiece, secondaryInputType: "piece" as const };
  }

  if (fallbackWeight != null) {
    return { meter: fallbackWeight, piece: null, secondaryInputType: "meter" as const };
  }

  return { meter: null, piece: null, secondaryInputType: null };
}

function resolveRowQuoteMetrics(
  row: DisplayRow,
  draft: RowInputDraft,
  fallbackWeight?: WeightFallback
) {
  const rowProductType = resolveRowProductType(row.item.productType, row.productName);
  const resolvedWeight = resolveWeightMode({
    productType: rowProductType,
    productName: row.productName,
    weight: row.weight,
    weightPerMeter: fallbackWeight?.weightPerMeter ?? row.weightPerMeter,
    weightPerPiece: fallbackWeight?.weightPerPiece ?? row.weightPerPiece,
    pieceLengthM: row.pieceLengthM,
  });

  const tonValue = parseTonValue(draft.tons);
  const meterValue = parsePositiveNumber(draft.meters);
  const pieceValue = parsePositiveNumber(draft.pieces);

  const weightTons =
    tonValue > 0
      ? tonValue
      : meterValue > 0 && resolvedWeight.meter
        ? (meterValue * resolvedWeight.meter) / 1000
        : pieceValue > 0 && resolvedWeight.piece
          ? (pieceValue * resolvedWeight.piece) / 1000
          : 0;

  const quantityText =
    tonValue > 0
      ? `${formatWeight(tonValue)} 吨`
      : meterValue > 0
        ? `${formatWeight(meterValue)} 米`
        : pieceValue > 0
          ? `${formatWeight(pieceValue)} 支`
          : "";

  return {
    resolvedWeight,
    tonValue,
    meterValue,
    pieceValue,
    quantityText,
    weightTons,
    taxTotal: row.taxPrice != null && weightTons > 0 ? row.taxPrice * weightTons : null,
    netTotal: row.netPrice != null && weightTons > 0 ? row.netPrice * weightTons : null,
  };
}

function buildPurchaseListClipboardText(params: {
  exportedAt: string;
  rows: DisplayRow[];
  draftByKey: Record<string, RowInputDraft>;
  weightFallbackByKey: Record<string, WeightFallback>;
  totals: { count: number; weight: number; tax: number; net: number };
  hasSummary: boolean;
}) {
  const lines = ["天津市钢信通商贸有限公司", "报价单", `日期：${params.exportedAt}`, ""];

  params.rows.forEach((row) => {
    const draft = params.draftByKey[row.key] || { tons: "", meters: "", pieces: "" };
    const quoteMetrics = resolveRowQuoteMetrics(row, draft, params.weightFallbackByKey[row.key]);

    lines.push(`${row.index}. ${row.productName || "未命名产品"}`);
    if (normalizeDisplayText(row.warehouseName))
      lines.push(`仓库：${normalizeDisplayText(row.warehouseName)}`);
    const wechatSpecText = buildWechatSpecText(row.spec, row.thickness);
    if (wechatSpecText) lines.push(`规格：${wechatSpecText}`);
    if (quoteMetrics.resolvedWeight.piece != null) {
      lines.push(`支重：${formatPieceWeight(quoteMetrics.resolvedWeight.piece)} kg/支`);
    }
    if (normalizeDisplayText(row.material))
      lines.push(`材质：${normalizeDisplayText(row.material)}`);
    if (normalizeDisplayText(row.pack)) lines.push(`包装：${normalizeDisplayText(row.pack)}`);
    if (row.taxPrice != null) lines.push(`含税价：${formatMoney(row.taxPrice)} 元/吨`);
    if (row.netPrice != null) lines.push(`不含税价：${formatMoney(row.netPrice)} 元/吨`);
    if (quoteMetrics.quantityText) lines.push(`报价数量：${quoteMetrics.quantityText}`);
    if (quoteMetrics.weightTons > 0)
      lines.push(`折算吨重：${formatWeight(quoteMetrics.weightTons)} 吨`);
    if (quoteMetrics.taxTotal != null)
      lines.push(`含税金额：${formatMoney(quoteMetrics.taxTotal)} 元`);
    if (quoteMetrics.netTotal != null)
      lines.push(`不含税金额：${formatMoney(quoteMetrics.netTotal)} 元`);
    lines.push("");
  });

  lines.push("————————————");
  lines.push("汇总");
  lines.push(`总条目数：${params.rows.length}`);

  if (params.hasSummary) {
    lines.push(`总吨数：${formatWeight(params.totals.weight)} 吨`);
    lines.push(`含税总金额：${formatMoney(params.totals.tax)} 元`);
    lines.push(`不含税总金额：${formatMoney(params.totals.net)} 元`);
  }

  return lines.join("\n");
}

async function copyTextWithFallback(text: string) {
  if (
    typeof navigator !== "undefined" &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === "function"
  ) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fallback below
    }
  }

  if (typeof document === "undefined") return false;

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "true");
  textarea.style.position = "fixed";
  textarea.style.top = "0";
  textarea.style.left = "-9999px";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);

  const selection = document.getSelection();
  const originalRange = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;

  textarea.focus();
  textarea.select();
  textarea.setSelectionRange(0, textarea.value.length);

  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch {
    copied = false;
  }

  document.body.removeChild(textarea);

  if (selection) {
    selection.removeAllRanges();
    if (originalRange) selection.addRange(originalRange);
  }

  return copied;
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
                <div className="mt-1 text-[14px] leading-6 text-gray-600">
                  常用规格统一留存，不用重复筛选
                </div>
              </div>
              <div className="rounded-2xl bg-white px-4 py-3 sm:border sm:border-gray-200">
                <div className="text-[15px] font-bold text-gray-900">快速看价</div>
                <div className="mt-1 text-[14px] leading-6 text-gray-600">
                  含税价、不含税价一页查看
                </div>
              </div>
              <div className="rounded-2xl bg-white px-4 py-3 sm:border sm:border-gray-200">
                <div className="text-[15px] font-bold text-gray-900">继续询价</div>
                <div className="mt-1 text-[14px] leading-6 text-gray-600">
                  可直接进入详情页继续操作
                </div>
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
                <div className="mt-1 leading-6 text-gray-600">
                  仓库、规格、材质、价格统一展示，手机端阅读更清晰。
                </div>
              </div>
              <div className="rounded-2xl border border-gray-200 px-4 py-3 sm:px-5 sm:py-4">
                <div className="font-semibold text-gray-900">支持后续操作</div>
                <div className="mt-1 leading-6 text-gray-600">
                  可删除收藏，也可进入详情页继续查价和询单。
                </div>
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
  const searchParams = useSearchParams();
  const activeListId = Number(searchParams.get("listId") || 0) || null;
  const [favorites, setFavorites] = useState<FavoriteItem[]>([]);
  const [quoteByKey, setQuoteByKey] = useState<Record<string, QuoteByKey>>({});
  const [weightFallbackByKey, setWeightFallbackByKey] = useState<Record<string, WeightFallback>>(
    {}
  );
  const [draftByKey, setDraftByKey] = useState<Record<string, RowInputDraft>>({});
  const [loading, setLoading] = useState(true);
  const [needLogin, setNeedLogin] = useState(false);
  const [priceUpdated, setPriceUpdated] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [copying, setCopying] = useState(false);
  const [permissionMap, setPermissionMap] = useState(createDefaultPermissionMap);
  const [permissionLoaded, setPermissionLoaded] = useState(false);
  const [manualCopyText, setManualCopyText] = useState("");
  const [favoriteLists, setFavoriteLists] = useState<FavoriteListSummary[]>([]);
  const [currentList, setCurrentList] = useState<FavoriteListSummary | null>(null);
  const [listDialog, setListDialog] = useState<null | "save" | "create" | "open">(null);
  const [selectedSaveListId, setSelectedSaveListId] = useState<number | null>(null);
  const [saveListName, setSaveListName] = useState("");
  const [createListName, setCreateListName] = useState("");
  const [listActionLoading, setListActionLoading] = useState(false);
  const [deletingListId, setDeletingListId] = useState<number | null>(null);
  const draftHydratedRef = useRef(false);
  const draftSaveTimerRef = useRef<number | null>(null);

  const canManageQuoteLists = permissionMap.customer_quote_list === true;

  const fetchFavorites = useCallback(
    async (listId?: number | null) => {
      try {
        setLoading(true);
        setNeedLogin(false);

        const query = listId ? `?listId=${listId}` : "";
        const res = await fetch(`/api/favorites/list${query}`, { cache: "no-store" });
        if (res.status === 401) {
          setFavorites([]);
          setNeedLogin(true);
          setQuoteByKey({});
          setPermissionMap(createDefaultPermissionMap());
          setCurrentList(null);
          return;
        }

        if (res.status === 403) {
          toast.error("当前账号未开通客户报价清单");
          setCurrentList(null);
          router.replace("/favorites");
          return;
        }

        const json = await res.json().catch(() => ({}));
        const arr =
          (Array.isArray(json?.data) && json.data) ||
          (Array.isArray(json?.favorites) && json.favorites) ||
          (Array.isArray(json?.rows) && json.rows) ||
          [];

        setFavorites(json?.ok && Array.isArray(arr) ? (arr as FavoriteItem[]) : []);
        setCurrentList(
          json?.mode === "list" && json?.list ? (json.list as FavoriteListSummary) : null
        );
      } catch {
        setFavorites([]);
        setQuoteByKey({});
        setCurrentList(null);
      } finally {
        setLoading(false);
      }
    },
    [router]
  );

  const fetchFeaturePermissions = async () => {
    try {
      const res = await fetch("/api/auth/feature-permissions", { cache: "no-store" });
      if (res.status === 401) {
        setPermissionMap(createDefaultPermissionMap());
        setPermissionLoaded(true);
        return;
      }

      const json = await res.json().catch(() => ({}));
      setPermissionMap(
        json?.ok && json?.permissions && typeof json.permissions === "object"
          ? { ...createDefaultPermissionMap(), ...json.permissions }
          : createDefaultPermissionMap()
      );
    } catch {
      setPermissionMap(createDefaultPermissionMap());
    } finally {
      setPermissionLoaded(true);
    }
  };

  const fetchFavoriteLists = async () => {
    try {
      const res = await fetch("/api/favorite-lists", {
        cache: "no-store",
        credentials: "include",
      });

      if (res.status === 401) {
        setFavoriteLists([]);
        return;
      }

      if (res.status === 403) {
        setFavoriteLists([]);
        return;
      }

      const json = await res.json().catch(() => ({}));
      setFavoriteLists(
        json?.ok && Array.isArray(json?.lists) ? (json.lists as FavoriteListSummary[]) : []
      );
    } catch {
      setFavoriteLists([]);
    }
  };

  const fetchDrafts = useCallback(async (listId?: number | null) => {
    try {
      const query = listId ? `?listId=${listId}` : "";
      const res = await fetch(`/api/favorites/drafts${query}`, {
        cache: "no-store",
        credentials: "include",
      });

      if (res.status === 401) {
        setDraftByKey({});
        draftHydratedRef.current = true;
        return;
      }

      if (res.status === 403) {
        setDraftByKey({});
        draftHydratedRef.current = true;
        return;
      }

      const json = await res.json().catch(() => ({}));
      setDraftByKey(json?.ok ? normalizeDraftMap(json?.drafts) : {});
    } catch {
      setDraftByKey({});
    } finally {
      draftHydratedRef.current = true;
    }
  }, []);

  const persistDrafts = useCallback(
    async (drafts: Record<string, RowInputDraft>, listId?: number | null) => {
      try {
        await fetch("/api/favorites/drafts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            listId: listId ?? null,
            drafts,
          }),
        });
      } catch {
        // ignore autosave errors
      }
    },
    []
  );

  const assertFeatureAccess = async (featureKey: UserFeatureKey) => {
    try {
      const res = await fetch("/api/favorites/feature-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ featureKey }),
      });

      if (res.status === 401) {
        setNeedLogin(true);
        return false;
      }

      if (res.status === 403) {
        toast.error("当前账号未开通该功能");
        return false;
      }

      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false) {
        toast.error(json?.msg || "权限校验失败");
        return false;
      }

      return true;
    } catch {
      toast.error("权限校验失败，请稍后重试");
      return false;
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
        setDraftByKey((prev) => {
          const next = { ...prev };
          delete next[k];
          return next;
        });
        setQuoteByKey((prev) => {
          const next = { ...prev };
          delete next[k];
          return next;
        });
        setWeightFallbackByKey((prev) => {
          const next = { ...prev };
          delete next[k];
          return next;
        });
      }
    } catch {}
  };

  const openBaseFavorites = () => {
    setCurrentList(null);
    setListDialog(null);
    router.push("/favorites");
  };

  const openQuoteList = (listId: number) => {
    router.push(`/favorites?listId=${listId}`);
    setListDialog(null);
  };

  const handleCreateList = async () => {
    const name = createListName.trim();
    if (!name) {
      toast.error("请输入清单名称");
      return;
    }

    try {
      setListActionLoading(true);
      const res = await fetch("/api/favorite-lists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false || !json?.list?.id) {
        throw new Error(json?.msg || "创建清单失败");
      }

      toast.success("清单已创建");
      setCreateListName("");
      setListDialog(null);
      await fetchFavoriteLists();
      openQuoteList(Number(json.list.id));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "创建清单失败");
    } finally {
      setListActionLoading(false);
    }
  };

  const handleSaveList = async () => {
    if (!favorites.length) {
      toast.error("当前收藏为空，无法保存清单");
      return;
    }

    const payload: { listId?: number; name?: string } = {};
    if (selectedSaveListId) payload.listId = selectedSaveListId;
    if (saveListName.trim()) payload.name = saveListName.trim();

    if (!payload.listId && !payload.name) {
      toast.error("请选择已有清单或输入新清单名称");
      return;
    }

    try {
      setListActionLoading(true);
      const res = await fetch("/api/favorite-lists/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false || !json?.list?.id) {
        throw new Error(json?.msg || "保存清单失败");
      }

      toast.success("清单已保存");
      setSelectedSaveListId(null);
      setSaveListName("");
      setListDialog(null);
      await fetchFavoriteLists();
      openQuoteList(Number(json.list.id));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存清单失败");
    } finally {
      setListActionLoading(false);
    }
  };

  const handleDeleteList = async (listId: number, listName: string) => {
    if (deletingListId === listId) return;
    if (typeof window !== "undefined" && !window.confirm(`确认删除清单“${listName}”吗？`)) {
      return;
    }

    try {
      setDeletingListId(listId);
      const res = await fetch(`/api/favorite-lists/${listId}`, {
        method: "DELETE",
        credentials: "include",
      });
      const json = await res.json().catch(() => ({}));

      if (!res.ok || json?.ok === false) {
        throw new Error(json?.msg || "删除清单失败");
      }

      toast.success("清单已删除");
      await fetchFavoriteLists();

      if (currentList?.id === listId) {
        openBaseFavorites();
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "删除清单失败");
    } finally {
      setDeletingListId(null);
    }
  };

  useEffect(() => {
    draftHydratedRef.current = false;
    void fetchDrafts(activeListId);
  }, [activeListId, fetchDrafts]);

  useEffect(() => {
    if (!draftHydratedRef.current) return;

    if (draftSaveTimerRef.current) {
      window.clearTimeout(draftSaveTimerRef.current);
    }

    draftSaveTimerRef.current = window.setTimeout(() => {
      void persistDrafts(draftByKey, activeListId);
    }, 300);

    return () => {
      if (draftSaveTimerRef.current) {
        window.clearTimeout(draftSaveTimerRef.current);
        draftSaveTimerRef.current = null;
      }
    };
  }, [activeListId, draftByKey, persistDrafts]);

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
        weight: toPositiveNumberOrNull(q?.weight),
        weightPerMeter: toPositiveNumberOrNull(q?.weightPerMeter),
        weightPerPiece: toPositiveNumberOrNull(q?.weightPerPiece),
        pieceLengthM: toPositiveNumberOrNull(q?.pieceLengthM),
      };
    });
  }, [favorites, quoteByKey]);

  const totals = useMemo(() => {
    return rows.reduce(
      (acc, row) => {
        const draft = draftByKey[row.key] || { tons: "", meters: "", pieces: "" };
        const weightTons = resolveRowQuoteMetrics(
          row,
          draft,
          weightFallbackByKey[row.key]
        ).weightTons;

        if (weightTons <= 0) return acc;
        acc.count += 1;
        acc.weight += weightTons;
        if (row.taxPrice != null) acc.tax += row.taxPrice * weightTons;
        if (row.netPrice != null) acc.net += row.netPrice * weightTons;
        return acc;
      },
      { count: 0, weight: 0, tax: 0, net: 0 }
    );
  }, [rows, draftByKey, weightFallbackByKey]);

  const hasSummary = totals.weight > 0 && totals.count > 1;

  const exportFavoritesPdf = async () => {
    if (!rows.length || exporting) return;

    try {
      const allowed = await assertFeatureAccess("favorites.export_pdf");
      if (!allowed) return;

      setExporting(true);

      const doc = new jsPDF({ unit: "mm", format: "a4" });
      await applyChineseFont(doc);
      doc.setFont("ArialUnicodeMS", "normal");
      const validityStampDataUrl = await loadImageAsDataUrl(FAVORITES_QUOTE_VALIDITY_STAMP_SRC);

      const now = new Date();
      const exportedAt = formatDateTime(now);
      const quoteNo = `BJ${formatDateTime(now).replace(/[-: ]/g, "").slice(0, 12)}`;
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const topMargin = 12;
      const bottomMargin = 14;
      const sideMargin = 16;
      const contentWidth = pageWidth - sideMargin * 2;
      const cardPadding = 6;
      const labelColor = [102, 122, 152] as const;
      const textColor = [43, 61, 91] as const;
      const borderColor = [225, 232, 242] as const;
      const darkHead = [35, 45, 66] as const;
      const quoteTargetName = currentList?.name || "收藏报价清单";

      const ensureSpace = (currentY: number, requiredHeight: number) => {
        if (currentY + requiredHeight <= pageHeight - bottomMargin) return currentY;
        doc.addPage();
        doc.setFont("ArialUnicodeMS", "normal");
        return topMargin;
      };

      const drawSectionBox = (x: number, y: number, width: number, height: number) => {
        doc.setDrawColor(...borderColor);
        doc.setLineWidth(0.35);
        doc.rect(x, y, width, height, "S");
      };

      const drawInfoLine = (
        x: number,
        y: number,
        label: string,
        value: string,
        options?: {
          labelWidth?: number;
          valueWidth?: number;
          fontSize?: number;
        }
      ) => {
        const labelWidth = options?.labelWidth ?? 20;
        const valueWidth = options?.valueWidth ?? 52;
        const fontSize = options?.fontSize ?? 9.7;
        doc.setFontSize(fontSize);
        doc.setTextColor(...labelColor);
        doc.text(label, x, y);
        doc.setTextColor(...textColor);
        doc.text(doc.splitTextToSize(value, valueWidth), x + labelWidth, y);
      };

      const headerCardY = topMargin;
      const headerCardHeight = 18;

      doc.setTextColor(...textColor);
      doc.setFontSize(16.5);
      doc.text(FAVORITES_QUOTE_COMPANY_NAME, pageWidth / 2, headerCardY + 4.5, {
        align: "center",
      });
      doc.setFontSize(13.5);
      doc.setTextColor(30, 41, 59);
      doc.text("钢材报价清单", pageWidth / 2, headerCardY + 13.5, { align: "center" });
      doc.setFontSize(10);
      doc.setTextColor(95, 119, 155);
      doc.text(`报价单号：${quoteNo}`, pageWidth / 2, headerCardY + 18, { align: "center" });

      const dividerY = headerCardY + headerCardHeight + 5;
      doc.setDrawColor(226, 233, 243);
      doc.setLineWidth(0.45);
      doc.line(sideMargin, dividerY, pageWidth - sideMargin, dividerY);

      const infoCardY = dividerY + 4;
      const infoCardHeight = 24;
      drawSectionBox(sideMargin, infoCardY, contentWidth, infoCardHeight);

      const leftInfoX = sideMargin + cardPadding;
      const rightInfoX = sideMargin + contentWidth / 2 + 4;
      const infoStartY = infoCardY + 6.5;
      const infoRowHeight = 5.5;
      const leftValueWidth = 58;
      const rightValueWidth = 44;

      drawInfoLine(leftInfoX, infoStartY, "客户名称：", quoteTargetName, {
        valueWidth: leftValueWidth,
      });
      drawInfoLine(rightInfoX, infoStartY, "报价时间：", exportedAt, {
        valueWidth: rightValueWidth,
      });
      drawInfoLine(
        leftInfoX,
        infoStartY + infoRowHeight,
        "报价单位：",
        FAVORITES_QUOTE_COMPANY_NAME,
        {
          valueWidth: leftValueWidth,
        }
      );
      drawInfoLine(
        rightInfoX,
        infoStartY + infoRowHeight,
        "报价有效期：",
        FAVORITES_QUOTE_VALIDITY,
        {
          valueWidth: rightValueWidth,
        }
      );
      drawInfoLine(
        leftInfoX,
        infoStartY + infoRowHeight * 2,
        "交货方式：",
        "供方厂内自提/协商配送",
        {
          valueWidth: leftValueWidth,
        }
      );
      drawInfoLine(
        rightInfoX,
        infoStartY + infoRowHeight * 2,
        "税费口径：",
        "含税/不含税并列展示",
        {
          valueWidth: rightValueWidth,
        }
      );

      const body = rows.map((row) => {
        return [
          String(row.index),
          row.productName || "",
          buildWechatSpecText(row.spec, row.thickness),
          row.warehouseName || "",
          normalizeDisplayText(row.pack),
          row.taxPrice != null ? formatMoney(row.taxPrice) : "",
          row.netPrice != null ? formatMoney(row.netPrice) : "",
        ];
      });

      const measureColumnWidth = (
        texts: string[],
        min: number,
        max: number,
        fontSize: number,
        padding: number
      ) => {
        doc.setFont("ArialUnicodeMS", "normal");
        doc.setFontSize(fontSize);
        const maxTextWidth = texts.reduce((width, text) => {
          const normalized = String(text || "").replace(/\s+/g, "");
          return Math.max(width, doc.getTextWidth(normalized));
        }, 0);
        return Math.max(min, Math.min(max, maxTextWidth + padding * 2 + 3));
      };

      const weightedColumns = [
        { index: 1, min: 22, weight: 1.3 },
        { index: 2, min: 34, weight: 1.9 },
        { index: 3, min: 18, weight: 1.0 },
        { index: 4, min: 18, weight: 1.1 },
      ] as const;
      const fixedColumnStyles: Record<number, { cellWidth: number; halign: "center" | "right" }> = {
        0: { cellWidth: 10, halign: "center" },
        5: {
          cellWidth: measureColumnWidth(
            ["含税价", ...body.map((row) => String(row[5] || ""))],
            18,
            26,
            8.8,
            2.5
          ),
          halign: "right",
        },
        6: {
          cellWidth: measureColumnWidth(
            ["未税价", ...body.map((row) => String(row[6] || ""))],
            18,
            26,
            8.8,
            2.5
          ),
          halign: "right",
        },
      };
      const totalTableWidth = contentWidth;
      const fixedWidthTotal = Object.values(fixedColumnStyles).reduce(
        (sum, item) => sum + item.cellWidth,
        0
      );
      const availableFlexibleWidth = totalTableWidth - fixedWidthTotal;
      const flexibleScores = weightedColumns.map((column) => {
        const headLength = ["", "产品", "规格", "仓库", "包装"][column.index].length;
        const maxBodyLength = body.reduce((max, row) => {
          const value = String(row[column.index] || "").replace(/\s+/g, "");
          return Math.max(max, value.length);
        }, 0);
        const score = Math.max(headLength, maxBodyLength) * column.weight;
        return { ...column, score };
      });
      const scoreTotal = flexibleScores.reduce((sum, item) => sum + item.score, 0);
      const flexibleMinWidthTotal = flexibleScores.reduce((sum, column) => sum + column.min, 0);
      const flexibleExtraWidth = Math.max(0, availableFlexibleWidth - flexibleMinWidthTotal);
      const dynamicWidths = flexibleScores.map((column) => {
        const extraWidth = scoreTotal > 0 ? (flexibleExtraWidth * column.score) / scoreTotal : 0;
        return {
          index: column.index,
          cellWidth: column.min + extraWidth,
        };
      });
      const roundedDynamicWidths = dynamicWidths.map((column) => ({
        ...column,
        cellWidth: Number(column.cellWidth.toFixed(2)),
      }));
      const roundedWidthTotal = roundedDynamicWidths.reduce(
        (sum, column) => sum + column.cellWidth,
        0
      );
      const widthRemainder = Number((availableFlexibleWidth - roundedWidthTotal).toFixed(2));
      if (roundedDynamicWidths.length > 0 && Math.abs(widthRemainder) > 0) {
        roundedDynamicWidths[roundedDynamicWidths.length - 1].cellWidth = Number(
          (
            roundedDynamicWidths[roundedDynamicWidths.length - 1].cellWidth + widthRemainder
          ).toFixed(2)
        );
      }
      const dynamicColumnStyles = roundedDynamicWidths.reduce<
        Record<number, { cellWidth: number; halign: "center" }>
      >((acc, column) => {
        acc[column.index] = { cellWidth: column.cellWidth, halign: "center" };
        return acc;
      }, {});

      autoTable(doc, {
        startY: infoCardY + infoCardHeight + 4,
        head: [["序号", "产品", "规格", "仓库", "包装", "含税价", "未税价"]],
        body,
        theme: "grid",
        styles: {
          font: "ArialUnicodeMS",
          fontStyle: "normal",
          fontSize: 8.8,
          cellPadding: { top: 2.5, right: 2.2, bottom: 2.5, left: 2.2 },
          lineColor: [206, 214, 226],
          lineWidth: 0.15,
          textColor: [44, 62, 92],
          overflow: "linebreak",
          valign: "middle",
        },
        headStyles: {
          fillColor: [...darkHead],
          textColor: [255, 255, 255],
          font: "ArialUnicodeMS",
          fontStyle: "normal",
          fontSize: 8.4,
          cellPadding: 1.8,
          halign: "center",
          valign: "middle",
        },
        alternateRowStyles: {
          fillColor: [250, 252, 255],
        },
        bodyStyles: {
          fillColor: [255, 255, 255],
        },
        columnStyles: {
          ...dynamicColumnStyles,
          ...fixedColumnStyles,
        },
        margin: { left: sideMargin, right: sideMargin },
        tableWidth: contentWidth,
      });

      const finalY =
        (doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 112;
      let currentY = finalY + 12;

      const summaryTexts =
        totals.tax > 0 || totals.net > 0
          ? [
              `共 ${rows.length} 项`,
              `含税合计 ${formatMoney(totals.tax) || "0"} 元`,
              `不含税合计 ${formatMoney(totals.net) || "0"} 元`,
            ]
          : [`共 ${rows.length} 项`, "本次报价按单项价格执行", "金额按实际下单为准"];
      const summaryHeight = 16;
      const remarkLines = doc.splitTextToSize(
        [
          "1. 本报价单为本次交易报价依据，报价当日有效，最终以双方签订合同或确认订单信息为准。",
          "2. 数量、税率、交货方式如有调整，请以双方最终确认信息为准。",
          "3. 如需锁价、留货或指定交付，请另行确认书面约定。",
        ].join("\n"),
        contentWidth - cardPadding * 2
      );
      const remarksHeight = 8 + remarkLines.length * 4.4 + 4;
      const signatureHeight = 26;
      const tailBlockHeight = summaryHeight + remarksHeight + signatureHeight;

      if (currentY + tailBlockHeight > pageHeight - bottomMargin) {
        doc.addPage();
        doc.setFont("ArialUnicodeMS", "normal");
        currentY = topMargin;
      }

      currentY = ensureSpace(currentY, summaryHeight);
      drawSectionBox(sideMargin, currentY, contentWidth, summaryHeight);
      doc.setFont("ArialUnicodeMS", "normal");
      doc.setFontSize(10.5);
      doc.setTextColor(...labelColor);
      doc.text("报价小结：", sideMargin + cardPadding, currentY + 7);
      doc.setTextColor(...textColor);
      const firstSummaryX = sideMargin + cardPadding;
      const secondSummaryX = sideMargin + 52;
      const thirdSummaryX = sideMargin + 116;
      doc.text(summaryTexts[0] || "", firstSummaryX, currentY + 13);
      doc.text(summaryTexts[1] || "", secondSummaryX, currentY + 13);
      doc.text(summaryTexts[2] || "", thirdSummaryX, currentY + 13);

      currentY += summaryHeight;
      currentY = ensureSpace(currentY, remarksHeight);
      drawSectionBox(sideMargin, currentY, contentWidth, remarksHeight);
      doc.setFontSize(9.6);
      doc.setTextColor(...labelColor);
      doc.text("备注条款：", sideMargin + cardPadding, currentY + 7);
      doc.setTextColor(...textColor);
      doc.text(remarkLines, sideMargin + cardPadding, currentY + 12);

      currentY += remarksHeight;
      currentY = ensureSpace(currentY, signatureHeight);
      drawSectionBox(sideMargin, currentY, contentWidth, signatureHeight);

      const signatureLeftX = sideMargin + cardPadding;
      const signatureRightX = sideMargin + 106;
      const stampWidth = 36;
      const stampHeight = 36;
      const stampX = pageWidth - sideMargin - cardPadding - stampWidth;
      const stampY = currentY + 2.5;

      doc.setFontSize(9.2);
      doc.setTextColor(...textColor);
      doc.text(`报价单位：${FAVORITES_QUOTE_COMPANY_NAME}`, signatureLeftX, currentY + 8);
      doc.text(`客户名称：${quoteTargetName}`, signatureRightX, currentY + 8);

      doc.setFontSize(8.5);
      doc.text(`报价人：${FAVORITES_QUOTE_CONTACT_PERSON}`, signatureLeftX, currentY + 15);
      doc.text(`联系电话：${FAVORITES_QUOTE_CONTACT_PHONE}`, signatureLeftX, currentY + 21);
      doc.text(`报价有效期：${FAVORITES_QUOTE_VALIDITY}`, signatureRightX, currentY + 21);

      doc.addImage(validityStampDataUrl, "PNG", stampX, stampY, stampWidth, stampHeight);

      doc.save(`报价清单-${formatDateTime(now).replace(/[: ]/g, "-")}.pdf`);
    } catch (error) {
      console.error("导出报价清单失败:", error);
      window.alert("导出 PDF 失败，请稍后重试");
    } finally {
      setExporting(false);
    }
  };

  const handleCopyPurchaseList = async () => {
    if (!rows.length || copying) {
      if (!rows.length) toast.error("暂无可复制内容");
      return;
    }

    try {
      if (permissionMap["favorites.copy_wechat"] !== true) {
        toast.error("当前账号未开通该功能");
        return;
      }

      setCopying(true);
      const text = buildPurchaseListClipboardText({
        exportedAt: formatDateTime(new Date()),
        rows,
        draftByKey,
        weightFallbackByKey,
        totals,
        hasSummary,
      });
      const copied = await copyTextWithFallback(text);
      if (!copied) {
        setManualCopyText(text);
        throw new Error("copy_failed");
      }
      toast.success("微信版报价单已复制");
    } catch (error) {
      console.error("复制微信版报价单失败:", error);
      toast.error("系统复制失败，请在弹窗里长按手动复制");
    } finally {
      setCopying(false);
    }
  };

  useEffect(() => {
    void fetchFavorites(activeListId);
  }, [activeListId, fetchFavorites]);

  useEffect(() => {
    if (needLogin) {
      setPermissionMap(createDefaultPermissionMap());
      setPermissionLoaded(false);
      setFavoriteLists([]);
      return;
    }
    void fetchFeaturePermissions();
  }, [needLogin]);

  useEffect(() => {
    if (!permissionLoaded) return;

    if (!canManageQuoteLists) {
      setFavoriteLists([]);
      if (activeListId) {
        router.replace("/favorites");
      }
      return;
    }

    void fetchFavoriteLists();
  }, [activeListId, canManageQuoteLists, permissionLoaded, router]);

  useEffect(() => {
    if (needLogin) return;
    const keys = favorites.map((x) => String(x.key || "").trim()).filter(Boolean);
    fetchQuotesByKeys(keys);
  }, [favorites, needLogin]);

  useEffect(() => {
    if (needLogin || !rows.length) {
      setWeightFallbackByKey({});
      return;
    }

    const targets = rows.filter((row) => {
      const pt = resolveRowProductType(row.item.productType, row.productName);
      if (!pt || !row.spec) return false;
      if (isProfileType(pt)) return row.weightPerPiece == null && row.weightPerMeter == null;
      if (isPipeType(pt)) return row.weightPerPiece == null && row.weightPerMeter == null;
      if (isMeterOnlySteelType(pt)) return row.weightPerMeter == null;
      return false;
    });

    if (!targets.length) {
      setWeightFallbackByKey({});
      return;
    }

    let alive = true;
    const run = async () => {
      const entries = await Promise.all(
        targets.map(async (row) => {
          const pt = resolveRowProductType(row.item.productType, row.productName);
          const candidates = isProfileType(pt) ? buildProfileSpecCandidates(row.spec) : [row.spec];

          for (const candidate of candidates) {
            try {
              const thicknessParam = parseRowThickness(row.thickness);
              const query = new URLSearchParams({
                productType: pt,
                spec: candidate,
              });
              if (thicknessParam != null) query.set("thickness", String(thicknessParam));
              const res = await fetch(`/api/public/weight-by-spec?${query.toString()}`, {
                cache: "no-store",
                credentials: "include",
              });
              const json = await res.json().catch(() => null);
              const data = json?.ok ? json.data : null;
              const weightPerMeter = Number(data?.weightPerMeter);
              const weightPerPiece = Number(data?.weightPerPiece);
              const hitWeightPerMeter =
                Number.isFinite(weightPerMeter) && weightPerMeter > 0 ? weightPerMeter : null;
              const hitWeightPerPiece =
                Number.isFinite(weightPerPiece) && weightPerPiece > 0 ? weightPerPiece : null;
              if (hitWeightPerMeter != null || hitWeightPerPiece != null) {
                return [
                  row.key,
                  {
                    weightPerMeter: hitWeightPerMeter,
                    weightPerPiece: hitWeightPerPiece,
                  },
                ] as const;
              }
            } catch {}
          }

          return [row.key, { weightPerMeter: null, weightPerPiece: null }] as const;
        })
      );

      if (!alive) return;
      setWeightFallbackByKey(Object.fromEntries(entries));
    };

    void run();

    return () => {
      alive = false;
    };
  }, [rows, needLogin]);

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
  }, [fetchFavorites, needLogin]);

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
      <>
        <div className="flex min-h-[60vh] flex-col items-center justify-center text-gray-500">
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 120 }}
          >
            <Heart className="mb-3 h-12 w-12 animate-pulse fill-red-500 text-red-500" />
          </motion.div>
          <p className="mt-1 text-gray-600">
            {currentList ? "当前清单暂无商品" : "还没有收藏任何产品"}
          </p>
          {!currentList && canManageQuoteLists && (
            <Button
              variant="outline"
              onClick={() => setListDialog("open")}
              className="mt-4 h-9 rounded-full px-4 text-sm font-semibold"
            >
              <FolderOpen className="mr-1.5 h-4 w-4" />
              打开清单
            </Button>
          )}
          {currentList && (
            <Button
              variant="outline"
              onClick={openBaseFavorites}
              className="mt-4 h-9 rounded-full px-4 text-sm font-semibold"
            >
              返回我的收藏
            </Button>
          )}
        </div>

        {listDialog === "open" && (
          <div className="fixed inset-0 z-[65] flex items-end justify-center bg-black/40 p-4 sm:items-center">
            <div className="w-full max-w-xl rounded-3xl bg-white p-5 shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-lg font-bold text-gray-900">打开清单</div>
                  <div className="mt-1 text-sm text-gray-500">选择一个客户报价清单进入。</div>
                </div>
                <Button
                  variant="outline"
                  onClick={() => {
                    setListDialog(null);
                  }}
                  className="h-8 rounded-full px-3 text-xs font-semibold"
                >
                  关闭
                </Button>
              </div>

              <div className="mt-5 space-y-3">
                <button
                  onClick={openBaseFavorites}
                  className={`w-full rounded-2xl border px-4 py-3 text-left transition ${
                    !currentList
                      ? "border-gray-900 bg-gray-900 text-white"
                      : "border-gray-200 bg-white text-gray-900 hover:border-gray-300"
                  }`}
                >
                  <div className="text-sm font-semibold">我的收藏（临时池）</div>
                  <div
                    className={`mt-1 text-xs ${!currentList ? "text-gray-100" : "text-gray-500"}`}
                  >
                    默认收藏逻辑，不做任何改动。
                  </div>
                </button>

                {favoriteLists.length ? (
                  favoriteLists.map((list) => (
                    <div
                      key={list.id}
                      className={`w-full rounded-2xl border px-4 py-3 transition ${
                        currentList?.id === list.id
                          ? "border-gray-900 bg-gray-900 text-white"
                          : "border-gray-200 bg-white text-gray-900 hover:border-gray-300"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <button
                          onClick={() => openQuoteList(list.id)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="truncate text-sm font-semibold">{list.name}</div>
                            <div
                              className={`shrink-0 text-xs ${currentList?.id === list.id ? "text-gray-100" : "text-gray-500"}`}
                            >
                              {list.itemCount} 条
                            </div>
                          </div>
                          <div
                            className={`mt-1 text-xs ${currentList?.id === list.id ? "text-gray-100" : "text-gray-500"}`}
                          >
                            最近更新：{formatDateTime(new Date(list.updatedAt))}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteList(list.id, list.name)}
                          disabled={deletingListId === list.id}
                          className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition ${
                            currentList?.id === list.id
                              ? "border-white/20 bg-white/10 text-white hover:bg-white/20"
                              : "border-red-200 bg-red-50 text-red-600 hover:bg-red-100"
                          } disabled:cursor-not-allowed disabled:opacity-50`}
                          title="删除清单"
                          aria-label="删除清单"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 px-4 py-5 text-sm text-gray-400">
                    还没有客户清单，请先新建或保存一个清单。
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  const canCopyWechat = permissionMap["favorites.copy_wechat"] === true;
  const canExportPdf = permissionMap["favorites.export_pdf"] === true;
  const pageTitle = currentList ? "收藏清单" : "我的收藏";
  const pageSubtitle = currentList ? `此清单：${currentList.name}` : null;
  const pageDesc = currentList
    ? "当前清单使用收藏页相同界面，价格始终读取最新报价。"
    : "用列表查看当前收藏的仓库、规格和最新报价。";

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <div className="border-b border-gray-200 bg-white">
        <div className="gxt-container px-4 py-6 md:px-8">
          <div className="md:hidden">
            <div className="rounded-[28px] border border-gray-100 bg-gradient-to-b from-white to-gray-50/80 px-5 py-6 shadow-sm">
              <div className="text-center">
                <h1 className="text-[32px] font-extrabold tracking-tight text-gray-900">
                  {pageTitle}
                </h1>
                {pageSubtitle ? <p className="mt-2 text-sm text-gray-500">{pageSubtitle}</p> : null}
                {!currentList && (
                  <p className="mt-3 text-base leading-7 text-gray-500">{pageDesc}</p>
                )}
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                {canManageQuoteLists && !currentList && (
                  <Button
                    onClick={() => setListDialog("save")}
                    disabled={!rows.length}
                    className="h-11 rounded-2xl bg-gray-900 px-4 text-sm font-semibold text-white hover:bg-black disabled:cursor-not-allowed disabled:bg-gray-300"
                    aria-label="保存清单"
                    title="保存清单"
                  >
                    <Save className="mr-1.5 h-4 w-4" />
                    保存
                  </Button>
                )}
                {canManageQuoteLists && !currentList && (
                  <Button
                    onClick={() => setListDialog("create")}
                    className="h-11 rounded-2xl bg-gray-100 px-4 text-sm font-semibold text-gray-700 hover:bg-gray-200"
                    aria-label="新建清单"
                    title="新建清单"
                  >
                    <Plus className="mr-1.5 h-4 w-4" />
                    新建
                  </Button>
                )}
                {canManageQuoteLists && (
                  <Button
                    onClick={() => setListDialog("open")}
                    className="h-11 rounded-2xl bg-gray-100 px-4 text-sm font-semibold text-gray-700 hover:bg-gray-200"
                    aria-label="打开清单"
                    title="打开清单"
                  >
                    <FolderOpen className="mr-1.5 h-4 w-4" />
                    打开
                  </Button>
                )}
                {canManageQuoteLists && currentList && (
                  <Button
                    onClick={() =>
                      router.push(`/favorites/contracts/create?listId=${currentList.id}`)
                    }
                    disabled={!rows.length}
                    className="h-11 rounded-2xl bg-gray-100 px-4 text-sm font-semibold text-gray-700 hover:bg-gray-200 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-400"
                    aria-label="签合同"
                    title="签合同"
                  >
                    <FileText className="mr-1.5 h-4 w-4" />
                    签合同
                  </Button>
                )}
                {canCopyWechat && (
                  <Button
                    onClick={handleCopyPurchaseList}
                    disabled={copying || !rows.length}
                    className="h-11 rounded-2xl bg-gray-100 px-4 text-sm font-semibold text-gray-700 hover:bg-gray-200 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-400"
                    aria-label={copying ? "复制中" : "复制微信版"}
                    title={copying ? "复制中" : "复制微信版"}
                  >
                    <Copy className="mr-1.5 h-4 w-4" />
                    {copying ? "复制中" : "复制"}
                  </Button>
                )}
                {canExportPdf && (
                  <Button
                    onClick={exportFavoritesPdf}
                    disabled={exporting || !rows.length}
                    className="h-11 rounded-2xl bg-gray-100 px-4 text-sm font-semibold text-gray-700 hover:bg-gray-200 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-400"
                    aria-label={exporting ? "正在导出" : "报价单"}
                    title={exporting ? "正在导出" : "报价单"}
                  >
                    <Download className="mr-1.5 h-4 w-4" />
                    {exporting ? "导出中" : "报价单"}
                  </Button>
                )}
                {currentList && (
                  <Button
                    variant="outline"
                    onClick={openBaseFavorites}
                    className="h-11 rounded-2xl px-4 text-sm font-semibold text-gray-700"
                    aria-label="返回我的收藏"
                    title="返回我的收藏"
                  >
                    <ChevronLeft className="mr-1.5 h-4 w-4" />
                    返回
                  </Button>
                )}
              </div>

              <div className="mt-5 flex justify-center">
                <div className="inline-flex h-11 items-center rounded-full bg-gray-100 px-5 text-base font-semibold text-gray-700">
                  共 <span className="mx-1 font-extrabold text-gray-900">{favorites.length}</span>{" "}
                  条
                </div>
              </div>
            </div>
          </div>

          <div className="hidden md:flex md:flex-row md:items-end md:justify-between">
            <div className="text-left">
              <h1 className="text-3xl font-extrabold text-gray-900">{pageTitle}</h1>
              {pageSubtitle ? <p className="mt-2 text-sm text-gray-500">{pageSubtitle}</p> : null}
              {!currentList && <p className="mt-2 text-sm text-gray-500">{pageDesc}</p>}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              {canManageQuoteLists && !currentList && (
                <Button
                  onClick={() => setListDialog("save")}
                  disabled={!rows.length}
                  className="h-8 rounded-full bg-gray-900 px-2.5 text-[12px] font-semibold text-white hover:bg-black disabled:cursor-not-allowed disabled:bg-gray-300 sm:px-3.5"
                  aria-label="保存清单"
                  title="保存清单"
                >
                  <Save className="h-3 w-3 sm:mr-1.5" />
                  <span className="hidden sm:inline">保存清单</span>
                </Button>
              )}
              {canManageQuoteLists && !currentList && (
                <Button
                  onClick={() => setListDialog("create")}
                  className="h-8 rounded-full bg-gray-100 px-2.5 text-[12px] font-semibold text-gray-700 hover:bg-gray-200 sm:px-3.5"
                  aria-label="新建清单"
                  title="新建清单"
                >
                  <Plus className="h-3 w-3 sm:mr-1.5" />
                  <span className="hidden sm:inline">新建清单</span>
                </Button>
              )}
              {canManageQuoteLists && (
                <Button
                  onClick={() => setListDialog("open")}
                  className="h-8 rounded-full bg-gray-100 px-2.5 text-[12px] font-semibold text-gray-700 hover:bg-gray-200 sm:px-3.5"
                  aria-label="打开清单"
                  title="打开清单"
                >
                  <FolderOpen className="h-3 w-3 sm:mr-1.5" />
                  <span className="hidden sm:inline">打开清单</span>
                </Button>
              )}
              {canManageQuoteLists && currentList && (
                <Button
                  onClick={() =>
                    router.push(`/favorites/contracts/create?listId=${currentList.id}`)
                  }
                  disabled={!rows.length}
                  className="h-8 rounded-full bg-gray-100 px-2.5 text-[12px] font-semibold text-gray-700 hover:bg-gray-200 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-400 sm:px-3.5"
                  aria-label="签合同"
                  title="签合同"
                >
                  <FileText className="h-3 w-3 sm:mr-1.5" />
                  <span className="hidden sm:inline">签合同</span>
                </Button>
              )}
              {canCopyWechat && (
                <Button
                  onClick={handleCopyPurchaseList}
                  disabled={copying || !rows.length}
                  className="h-8 rounded-full bg-gray-100 px-2.5 text-[12px] font-semibold text-gray-700 hover:bg-gray-200 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-400 sm:px-3.5"
                  aria-label={copying ? "复制中" : "复制微信版"}
                  title={copying ? "复制中" : "复制微信版"}
                >
                  <Copy className="h-3 w-3 sm:mr-1.5" />
                  <span className="hidden sm:inline">{copying ? "复制中..." : "复制微信版"}</span>
                </Button>
              )}
              {canExportPdf && (
                <Button
                  onClick={exportFavoritesPdf}
                  disabled={exporting || !rows.length}
                  className="h-8 rounded-full bg-gray-100 px-2.5 text-[12px] font-semibold text-gray-700 hover:bg-gray-200 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-400 sm:px-3.5"
                  aria-label={exporting ? "正在导出" : "报价单"}
                  title={exporting ? "正在导出" : "报价单"}
                >
                  <Download className="h-3 w-3 sm:mr-1.5" />
                  <span className="hidden sm:inline">{exporting ? "正在导出..." : "报价单"}</span>
                </Button>
              )}
              {currentList && (
                <Button
                  variant="outline"
                  onClick={openBaseFavorites}
                  className="h-8 rounded-full px-2.5 text-[12px] font-semibold text-gray-700 sm:px-3.5"
                  aria-label="返回我的收藏"
                  title="返回我的收藏"
                >
                  <ChevronLeft className="h-3 w-3 sm:mr-1.5" />
                  <span className="hidden sm:inline">返回我的收藏</span>
                </Button>
              )}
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
                const rowProductType = resolveRowProductType(row.item.productType, row.productName);
                const fallbackWeight = weightFallbackByKey[row.key];
                const resolvedWeight = resolveWeightMode({
                  productType: rowProductType,
                  productName: row.productName,
                  weight: row.weight,
                  weightPerMeter: fallbackWeight?.weightPerMeter ?? row.weightPerMeter,
                  weightPerPiece: fallbackWeight?.weightPerPiece ?? row.weightPerPiece,
                  pieceLengthM: row.pieceLengthM,
                });
                const draft = draftByKey[row.key] || { tons: "", meters: "", pieces: "" };
                const tonValue = parseTonValue(draft.tons);
                const meterValue = parsePositiveNumber(draft.meters);
                const pieceValue = parsePositiveNumber(draft.pieces);
                const hasMeterInput = meterValue > 0;
                const hasPieceInput = pieceValue > 0;
                const hasTonInput = tonValue > 0;
                const showMeterInput =
                  resolvedWeight.secondaryInputType === "meter" &&
                  !hasPieceInput &&
                  resolvedWeight.meter != null;
                const showPieceInput =
                  resolvedWeight.secondaryInputType === "piece" &&
                  !hasMeterInput &&
                  resolvedWeight.piece != null;
                const computedWeightTons = hasTonInput
                  ? tonValue
                  : hasMeterInput && resolvedWeight.meter
                    ? (meterValue * resolvedWeight.meter) / 1000
                    : hasPieceInput && resolvedWeight.piece
                      ? (pieceValue * resolvedWeight.piece) / 1000
                      : 0;
                const rowTaxTotal =
                  row.taxPrice != null && computedWeightTons > 0
                    ? row.taxPrice * computedWeightTons
                    : null;
                const rowNetTotal =
                  row.netPrice != null && computedWeightTons > 0
                    ? row.netPrice * computedWeightTons
                    : null;

                return (
                  <div
                    key={row.key || `${row.item.productId}-${row.index}`}
                    className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm transition"
                  >
                    <div className="flex items-start justify-between gap-3">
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
                              {isRoundSteelRow(row.item.productType, row.productName)
                                ? "直径"
                                : "厚"}{" "}
                              {row.thickness}
                            </span>
                          )}
                          {row.material && (
                            <span className="inline-flex items-center rounded-full border border-gray-100 bg-slate-50 px-2.5 py-1 text-xs font-bold text-gray-700">
                              {row.material}
                            </span>
                          )}
                          {row.pack && (
                            <span className="inline-flex items-center rounded-full border border-sky-100 bg-sky-50 px-2.5 py-1 text-xs font-bold text-sky-700">
                              {row.pack}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="hidden shrink-0 items-start gap-3 md:flex">
                        <div className="flex items-end gap-2">
                          <div
                            className={`min-w-0 ${showMeterInput || showPieceInput ? "w-[120px]" : "w-[140px]"}`}
                          >
                            <div className="text-[11px] text-gray-500">吨数</div>
                            <input
                              value={draft.tons}
                              onChange={(e) =>
                                setDraftByKey((prev) => ({
                                  ...prev,
                                  [row.key]: {
                                    tons: e.target.value,
                                    meters: "",
                                    pieces: "",
                                  },
                                }))
                              }
                              inputMode="decimal"
                              placeholder="输入吨数"
                              className="mt-1 h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 outline-none focus:border-blue-500"
                            />
                          </div>
                          {showMeterInput && (
                            <div className="w-[120px] shrink-0">
                              <div className="text-[11px] text-gray-500">米数</div>
                              <input
                                value={draft.meters}
                                onChange={(e) =>
                                  setDraftByKey((prev) => ({
                                    ...prev,
                                    [row.key]: {
                                      tons: "",
                                      meters: e.target.value,
                                      pieces: "",
                                    },
                                  }))
                                }
                                inputMode="decimal"
                                placeholder="输入米数"
                                className="mt-1 h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 outline-none focus:border-blue-500"
                              />
                            </div>
                          )}
                          {showPieceInput && (
                            <div className="w-[120px] shrink-0">
                              <div className="text-[11px] text-gray-500">支数</div>
                              <input
                                value={draft.pieces}
                                onChange={(e) =>
                                  setDraftByKey((prev) => ({
                                    ...prev,
                                    [row.key]: {
                                      tons: "",
                                      meters: "",
                                      pieces: e.target.value,
                                    },
                                  }))
                                }
                                inputMode="decimal"
                                placeholder="输入支数"
                                className="mt-1 h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 outline-none focus:border-blue-500"
                              />
                            </div>
                          )}
                        </div>

                        <div className="flex items-start gap-2">
                          <div className="shrink-0 text-right">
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
                          <button
                            onClick={() => removeFavorite(row.item.productId, row.item.key)}
                            className="mt-5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-red-200 bg-red-50 text-red-600 transition hover:bg-red-100"
                            title="删除收藏"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      <div className="shrink-0 text-right md:hidden">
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
                    </div>

                    <div className="mt-3 flex items-end justify-between gap-2 md:hidden">
                      <div
                        className={`min-w-0 ${showMeterInput || showPieceInput ? "w-[120px]" : "flex-1"}`}
                      >
                        <div className="text-[11px] text-gray-500">吨数</div>
                        <input
                          value={draft.tons}
                          onChange={(e) =>
                            setDraftByKey((prev) => ({
                              ...prev,
                              [row.key]: {
                                tons: e.target.value,
                                meters: "",
                                pieces: "",
                              },
                            }))
                          }
                          inputMode="decimal"
                          placeholder="输入吨数"
                          className="mt-1 h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 outline-none focus:border-blue-500"
                        />
                      </div>
                      {showMeterInput && (
                        <div className="w-[120px] shrink-0">
                          <div className="text-[11px] text-gray-500">米数</div>
                          <input
                            value={draft.meters}
                            onChange={(e) =>
                              setDraftByKey((prev) => ({
                                ...prev,
                                [row.key]: {
                                  tons: "",
                                  meters: e.target.value,
                                  pieces: "",
                                },
                              }))
                            }
                            inputMode="decimal"
                            placeholder="输入米数"
                            className="mt-1 h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 outline-none focus:border-blue-500"
                          />
                        </div>
                      )}
                      {showPieceInput && (
                        <div className="w-[120px] shrink-0">
                          <div className="text-[11px] text-gray-500">支数</div>
                          <input
                            value={draft.pieces}
                            onChange={(e) =>
                              setDraftByKey((prev) => ({
                                ...prev,
                                [row.key]: {
                                  tons: "",
                                  meters: "",
                                  pieces: e.target.value,
                                },
                              }))
                            }
                            inputMode="decimal"
                            placeholder="输入支数"
                            className="mt-1 h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 outline-none focus:border-blue-500"
                          />
                        </div>
                      )}
                      <button
                        onClick={() => removeFavorite(row.item.productId, row.item.key)}
                        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-red-200 bg-red-50 text-red-600 transition hover:bg-red-100"
                        title="删除收藏"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    {computedWeightTons > 0 && (
                      <div className="mt-4 border-t border-dashed border-gray-200 pt-4">
                        <div className="ml-auto max-w-[340px]">
                          <div className="mb-1 flex items-center justify-end gap-2 text-sm">
                            <span className="text-gray-500">汇总吨重</span>
                            <span className="font-bold text-gray-900">
                              {formatWeight(computedWeightTons)} 吨
                            </span>
                          </div>
                          <div className="flex items-center justify-end gap-3 text-sm">
                            {rowTaxTotal != null ? (
                              <div className="flex shrink-0 items-center gap-2">
                                <span className="whitespace-nowrap text-gray-500">总含税</span>
                                <span className="whitespace-nowrap font-bold text-red-600">
                                  {formatMoney(rowTaxTotal)} 元
                                </span>
                              </div>
                            ) : (
                              <div />
                            )}
                            {rowNetTotal != null ? (
                              <div className="flex shrink-0 items-center gap-2">
                                <span className="whitespace-nowrap text-gray-500">总不含税</span>
                                <span className="whitespace-nowrap font-bold text-gray-900">
                                  {formatMoney(rowNetTotal)} 元
                                </span>
                              </div>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {hasSummary && (
              <div className="mt-5 border-t border-gray-200 pt-5">
                <div className="ml-auto max-w-[340px] space-y-2 text-sm sm:text-base">
                  <div className="flex items-center justify-end gap-2">
                    <span className="text-gray-500">汇总吨重</span>
                    <span className="font-bold text-gray-900">
                      {formatWeight(totals.weight)} 吨
                    </span>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <div className="flex items-center justify-end gap-2">
                      <span className="whitespace-nowrap text-gray-500">含税汇总</span>
                      <span className="whitespace-nowrap font-bold text-red-600">
                        {formatMoney(totals.tax)} 元
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <div className="flex items-center justify-end gap-2">
                      <span className="whitespace-nowrap text-gray-500">不含税汇总</span>
                      <span className="whitespace-nowrap font-bold text-gray-900">
                        {formatMoney(totals.net)} 元
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {listDialog && (
        <div className="fixed inset-0 z-[65] flex items-end justify-center bg-black/40 p-4 sm:items-center">
          <div className="w-full max-w-xl rounded-3xl bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-lg font-bold text-gray-900">
                  {listDialog === "save"
                    ? "保存清单"
                    : listDialog === "create"
                      ? "新建清单"
                      : "打开清单"}
                </div>
                <div className="mt-1 text-sm text-gray-500">
                  {listDialog === "save"
                    ? "把当前收藏池内容覆盖保存到指定客户清单。"
                    : listDialog === "create"
                      ? "先创建客户清单，后续可反复打开。"
                      : "选择一个客户报价清单进入。"}
                </div>
              </div>
              <Button
                variant="outline"
                onClick={() => {
                  setListDialog(null);
                  setSaveListName("");
                  setCreateListName("");
                  setSelectedSaveListId(null);
                }}
                className="h-8 rounded-full px-3 text-xs font-semibold"
              >
                关闭
              </Button>
            </div>

            {listDialog === "save" && (
              <div className="mt-5 space-y-4">
                <div>
                  <div className="mb-2 text-sm font-semibold text-gray-700">选择已有清单</div>
                  <div className="space-y-2">
                    {favoriteLists.length ? (
                      favoriteLists.map((list) => (
                        <label
                          key={list.id}
                          className="flex items-center justify-between rounded-2xl border border-gray-200 px-4 py-3"
                        >
                          <div>
                            <div className="text-sm font-semibold text-gray-900">{list.name}</div>
                            <div className="mt-1 text-xs text-gray-500">
                              {list.itemCount} 条商品
                            </div>
                          </div>
                          <input
                            type="radio"
                            name="save-list"
                            checked={selectedSaveListId === list.id}
                            onChange={() => {
                              setSelectedSaveListId(list.id);
                              setSaveListName("");
                            }}
                            className="h-4 w-4 border-gray-300 text-gray-900 focus:ring-gray-900"
                          />
                        </label>
                      ))
                    ) : (
                      <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 px-4 py-5 text-sm text-gray-400">
                        还没有客户清单，可直接在下方输入新清单名称。
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <div className="mb-2 text-sm font-semibold text-gray-700">或新建清单</div>
                  <input
                    value={saveListName}
                    onChange={(e) => {
                      setSaveListName(e.target.value);
                      if (e.target.value.trim()) {
                        setSelectedSaveListId(null);
                      }
                    }}
                    placeholder="例如：刘经理"
                    className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm text-gray-900 outline-none focus:border-gray-900"
                  />
                </div>

                <div className="flex justify-end gap-3">
                  <Button
                    variant="outline"
                    onClick={() => setListDialog(null)}
                    className="h-9 rounded-full px-4 text-sm font-semibold"
                  >
                    取消
                  </Button>
                  <Button
                    onClick={handleSaveList}
                    disabled={listActionLoading}
                    className="h-9 rounded-full bg-gray-900 px-4 text-sm font-semibold text-white hover:bg-black disabled:bg-gray-300"
                  >
                    {listActionLoading ? "保存中..." : "确认保存"}
                  </Button>
                </div>
              </div>
            )}

            {listDialog === "create" && (
              <div className="mt-5 space-y-4">
                <input
                  value={createListName}
                  onChange={(e) => setCreateListName(e.target.value)}
                  placeholder="例如：张经理"
                  className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm text-gray-900 outline-none focus:border-gray-900"
                />
                <div className="flex justify-end gap-3">
                  <Button
                    variant="outline"
                    onClick={() => setListDialog(null)}
                    className="h-9 rounded-full px-4 text-sm font-semibold"
                  >
                    取消
                  </Button>
                  <Button
                    onClick={handleCreateList}
                    disabled={listActionLoading}
                    className="h-9 rounded-full bg-gray-900 px-4 text-sm font-semibold text-white hover:bg-black disabled:bg-gray-300"
                  >
                    {listActionLoading ? "创建中..." : "确认新建"}
                  </Button>
                </div>
              </div>
            )}

            {listDialog === "open" && (
              <div className="mt-5 space-y-3">
                <button
                  onClick={openBaseFavorites}
                  className={`w-full rounded-2xl border px-4 py-3 text-left transition ${
                    !currentList
                      ? "border-gray-900 bg-gray-900 text-white"
                      : "border-gray-200 bg-white text-gray-900 hover:border-gray-300"
                  }`}
                >
                  <div className="text-sm font-semibold">我的收藏（临时池）</div>
                  <div
                    className={`mt-1 text-xs ${!currentList ? "text-gray-100" : "text-gray-500"}`}
                  >
                    默认收藏逻辑，不做任何改动。
                  </div>
                </button>

                {favoriteLists.length ? (
                  favoriteLists.map((list) => (
                    <div
                      key={list.id}
                      className={`w-full rounded-2xl border px-4 py-3 transition ${
                        currentList?.id === list.id
                          ? "border-gray-900 bg-gray-900 text-white"
                          : "border-gray-200 bg-white text-gray-900 hover:border-gray-300"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <button
                          onClick={() => openQuoteList(list.id)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="truncate text-sm font-semibold">{list.name}</div>
                            <div
                              className={`shrink-0 text-xs ${currentList?.id === list.id ? "text-gray-100" : "text-gray-500"}`}
                            >
                              {list.itemCount} 条
                            </div>
                          </div>
                          <div
                            className={`mt-1 text-xs ${currentList?.id === list.id ? "text-gray-100" : "text-gray-500"}`}
                          >
                            最近更新：{formatDateTime(new Date(list.updatedAt))}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteList(list.id, list.name)}
                          disabled={deletingListId === list.id}
                          className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition ${
                            currentList?.id === list.id
                              ? "border-white/20 bg-white/10 text-white hover:bg-white/20"
                              : "border-red-200 bg-red-50 text-red-600 hover:bg-red-100"
                          } disabled:cursor-not-allowed disabled:opacity-50`}
                          title="删除清单"
                          aria-label="删除清单"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 px-4 py-5 text-sm text-gray-400">
                    还没有客户清单，请先新建或保存一个清单。
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {manualCopyText && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/40 p-4 sm:items-center">
          <div className="w-full max-w-2xl rounded-3xl bg-white p-4 shadow-2xl">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-base font-bold text-gray-900">手动复制微信版</div>
                <div className="mt-1 text-sm text-gray-500">
                  系统复制失败时，可长按下方内容手动复制。
                </div>
              </div>
              <Button
                variant="outline"
                onClick={() => setManualCopyText("")}
                className="h-8 rounded-full px-3 text-xs font-semibold"
              >
                关闭
              </Button>
            </div>

            <textarea
              readOnly
              value={manualCopyText}
              onFocus={(e) => e.currentTarget.select()}
              className="mt-4 h-[50vh] min-h-[280px] w-full rounded-2xl border border-gray-200 bg-gray-50 p-4 text-sm leading-6 text-gray-800 outline-none"
            />

            <div className="mt-3 flex justify-end">
              <Button
                onClick={async () => {
                  const copied = await copyTextWithFallback(manualCopyText);
                  if (copied) {
                    toast.success("已复制");
                    setManualCopyText("");
                    return;
                  }
                  toast.error("仍无法自动复制，请长按文本手动复制");
                }}
                className="h-8 rounded-full bg-gray-900 px-3.5 text-[12px] font-semibold text-white hover:bg-black"
              >
                再试一次复制
              </Button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
