// src/app/(site)/products/[slug]/ProductClientView.tsx
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { formatDateInShanghai } from "@/lib/date";
import useWechatBehavior from "@/hooks/useWechatBehavior";
import useCallBehavior from "@/hooks/useCallBehavior";
import useViewTimeTracker from "@/hooks/useViewTimeTracker";
import { useSiteSettings } from "@/hooks/useSiteSettings";
import { sendBehavior } from "@/utils/behavior";

import {
  getParseStrategy,
  resolveProductCode,
  shouldShowPriceTableWeight,
  getProductEnglishName,
} from "@/lib/productCatalog";
import {
  parseSpecAB_C,
  parseSpecMAX_MIN,
  parseSpecMODEL_THICKNESS,
  parseSpecWT,
} from "@/lib/pricing/unifiedSnapshot";

import DefaultDescription from "@/components/product-detail/DefaultDescription";
import ProductHeroGallery from "@/components/product-detail/ProductHeroGallery";

import ProductBreadcrumb from "@/components/product-detail/ProductBreadcrumb";
import ProductRightPanel from "@/components/product-detail/ProductRightPanel";
import ProductDetailHeader from "@/components/product-detail/ProductDetailHeader";
import PhoneSelectModal from "@/components/site/PhoneSelectModal";
import WechatQrModal from "@/components/site/WechatQrModal";

// ✅ 你说 PriceQuerySection 已经做好：这里直接接入（仅负责渲染，逻辑仍在本文件里）
import PriceQuerySection from "@/components/product-detail/PriceQuerySection";

// ✅ 材质规范化：只清洗大小写/空格，保留 Q235B 这类后缀
function normalizeMat(input: string) {
  const s = (input || "").trim().toUpperCase();
  if (!s) return "";
  return s.replace(/\s+/g, "");
}

/**
 * ✅ 本次修复（按你要求）
 * 1) 价格查询区：如果该产品类型没有任何报价/选项（如项目类、型钢类暂未上价），自动隐藏整块“规格查询”
 * 2) 右侧价格卡片：去掉“未命中/报错提示”占位（不再把卡片撑高）
 * 3) ✅ 新增：清空后不回填（清空不会触发“自动推荐行 -> 回填输入框/卡片”）
 * 4) ✅ 新增：搜索会重置（新的搜索会覆盖之前手动点行造成的选中状态，并用推荐行回填）
 *
 * （地图/移动端下拉等逻辑保持不变）
 */

interface ProductProps {
  id: number;
  name: string;
  slug: string | null;

  productType?: string | null;
  product_type?: string | null;
  productTypeCode?: string | null;
  code?: string | null;

  spec: string | null;
  material: string | null;
  standard: string | null;
  origin: string | null;
  description: string | null;

  main_image: string | null;
  main_image_thumb?: string | null;
  gallery: string[];

  price?: number | null;
  unit?: string | null;
  features?: string | null;
  updatedAt?: string;
  // ✅ 执行标准结构化字段（来自 product_standard）
  standardSlug?: string | null;
  standardTitle?: string | null;
  standardCodeRef?: string | null;
}

type UnifiedPriceRow = {
  key?: string | null;

  warehouseName?: string | null;
  factory?: string | null;
  latitude?: number | null;
  longitude?: number | null;

  spec?: string | null;
  thickness?: string | number | null;
  width?: string | number | null;
  material?: string | null;
  pack?: string | null;

  priceTax?: number | null;
  priceNet?: number | null;

  updatedAt?: string | null;
  is_favorite?: number | boolean | null;

  // 兼容旧字段
  taxPrice?: number | null;
  netPrice?: number | null;
  updateTime?: string | null;
};

type InitialSmartPrice = {
  key: string | null;
  priceTax: number | null;
  priceNet: number | null;
  warehouseName: string | null;
  factory: string | null;
  material: string | null;
  spec: string | null;
  thickness: string | null;
  updatedAt: string | null;
  latitude?: number | null;
  longitude?: number | null;
} | null;

interface PriceState {
  loading: boolean;
  err: string | null;
  hint: string | null;

  taxIncluded: number | null;
  net: number | null;
  updatedAt: string | null;

  unit: string | null;
  warehouseName?: string | null;
  factory?: string | null;

  latitude?: number | null;
  longitude?: number | null;

  key?: string | null;
}

type QuoteFieldKey = "width" | "thickness" | "material" | "model";
type QuoteField = { key: QuoteFieldKey; label: string; options: string[] };
type QuoteSpecThicknessPair = { spec: string; thickness: string };
type QuoteSpecMaterialPair = { spec: string; material: string };

// API 响应类型定义
interface ApiBestPriceResponse {
  ok: boolean;
  data?: UnifiedPriceRow | null;
  error?: string;
  message?: string;
}

interface ApiMatrixListResponse {
  ok: boolean;
  rows?: UnifiedPriceRow[];
  total?: number;
  error?: string;
  msg?: string;
  canSeeNet?: boolean;
}

interface ApiToggleFavoriteResponse {
  ok: boolean;
  favorited?: boolean;
  error?: string;
}

interface ApiQuoteOptionsResponse {
  ok: boolean;
  fields?: QuoteField[];
  specThicknessPairs?: QuoteSpecThicknessPair[];
  materialPairs?: QuoteSpecMaterialPair[];
  specMaterialPairs?: QuoteSpecMaterialPair[];
  message?: string;
}

function formatCNY(n: number) {
  return new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 0 }).format(n);
}
function toNetFromTax(tax: number) {
  return Math.round(tax / 1.13);
}
function resolveProductType(product: {
  productType?: string | null;
  product_type?: string | null;
  productTypeCode?: string | null;
  code?: string | null;
  type?: string | null;
}) {
  const raw =
    product?.productType ||
    product?.product_type ||
    product?.productTypeCode ||
    product?.code ||
    "strip_hot";
  return resolveProductCode(raw) || raw;
}
function normSpecSep(s: string | number | null | undefined) {
  return String(s ?? "")
    .trim()
    .replace(/[×xX]/g, "*")
    .replace(/\s+/g, "");
}
function strOrEmpty(v: unknown) {
  return String(v ?? "").trim();
}

function compareNumberList(a: number[], b: number[]) {
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i += 1) {
    const av = a[i];
    const bv = b[i];
    if (av == null && bv == null) return 0;
    if (av == null) return -1;
    if (bv == null) return 1;
    if (av !== bv) return av - bv;
  }
  return 0;
}

function getSpecNumberParts(specRaw: string) {
  return (normSpecSep(specRaw).match(/[0-9]+(?:\.[0-9]+)?/g) || [])
    .map((part) => Number(part))
    .filter((part) => Number.isFinite(part));
}

function isSquareRectPipeType(productType: string) {
  return [
    "square_rect_pipe",
    "galvanized_square_rect_pipe",
    "strip_galvanized_square_rect_pipe",
    "zam_square_rect_pipe",
  ].includes(String(productType || ""));
}

function isAngleSteelType(productType: string) {
  return ["angle_steel", "angle_steel_gi"].includes(String(productType || ""));
}

function isRoundPipeType(productType: string) {
  return [
    "pipe_black",
    "pipe_gi",
    "strip_galvanized_round_pipe",
    "zam_round_pipe",
    "spiral_pipe",
  ].includes(String(productType || ""));
}

function parseRoundPipeSpecOrder(specRaw: string): number | null {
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

  const mm = Number(normalized);
  if (Number.isFinite(mm) && mm > 0) return mm / 33.7;

  return null;
}

function compareSpecOption(productType: string, aRaw: string, bRaw: string) {
  const a = String(aRaw || "").trim();
  const b = String(bRaw || "").trim();
  const aNums = getSpecNumberParts(a);
  const bNums = getSpecNumberParts(b);

  if (isSquareRectPipeType(productType)) {
    const [a1 = Number.POSITIVE_INFINITY, a2 = Number.POSITIVE_INFINITY, ...aRest] = aNums;
    const [b1 = Number.POSITIVE_INFINITY, b2 = Number.POSITIVE_INFINITY, ...bRest] = bNums;
    const aGroup = a1 === a2 ? 0 : 1;
    const bGroup = b1 === b2 ? 0 : 1;
    if (aGroup !== bGroup) return aGroup - bGroup;

    const diff = compareNumberList(
      [Math.min(a1, a2), Math.max(a1, a2), ...aRest],
      [Math.min(b1, b2), Math.max(b1, b2), ...bRest]
    );
    if (diff !== 0) return diff;
  } else if (isAngleSteelType(productType)) {
    const [a1 = Number.POSITIVE_INFINITY, a2 = Number.POSITIVE_INFINITY, ...aRest] = aNums;
    const [b1 = Number.POSITIVE_INFINITY, b2 = Number.POSITIVE_INFINITY, ...bRest] = bNums;
    const aGroup = a1 === a2 ? 0 : 1;
    const bGroup = b1 === b2 ? 0 : 1;
    if (aGroup !== bGroup) return aGroup - bGroup;

    const diff = compareNumberList(
      [Math.min(a1, a2), Math.max(a1, a2), ...aRest],
      [Math.min(b1, b2), Math.max(b1, b2), ...bRest]
    );
    if (diff !== 0) return diff;
  } else if (isRoundPipeType(productType)) {
    const aOrder = parseRoundPipeSpecOrder(a);
    const bOrder = parseRoundPipeSpecOrder(b);
    if (aOrder !== null && bOrder !== null && aOrder !== bOrder) return aOrder - bOrder;
    if (aOrder !== null && bOrder === null) return -1;
    if (aOrder === null && bOrder !== null) return 1;
  } else if (aNums.length || bNums.length) {
    const diff = compareNumberList(aNums, bNums);
    if (diff !== 0) return diff;
  }

  return a.localeCompare(b, "zh-CN", { numeric: true, sensitivity: "base" });
}

function sortSpecOptions(productType: string, options: string[]) {
  return [...options].sort((a, b) => compareSpecOption(productType, a, b));
}

/* ============================================================
   ✅ 统一解析（按 parseStrategy）
============================================================ */
type ParseStrategy =
  | "WT"
  | "AB_C"
  | "ABC_T" // ✅ ABC*T（前三段为型号，最后一段为厚度）
  | "MAX_MIN"
  | "STEEL_HASH_RANGE"
  | "MODEL_THICKNESS";

function extractLastNumber(s: string) {
  const m = String(s || "").match(/([0-9]+(?:\.[0-9]+)?)\s*$/);
  return m?.[1] ?? null;
}

type ParsedBestPriceSpec = { spec: string; thickness: string | null };

function parseSpecWTForBestPrice(specRaw: string): ParsedBestPriceSpec {
  const s = normSpecSep(specRaw);
  if (!s) return { spec: "标准规格", thickness: null };

  const parsed = parseSpecWT(s);
  if (parsed.w != null && parsed.t != null) {
    return { spec: `${parsed.w}*${parsed.t}`, thickness: String(parsed.t) };
  }

  return { spec: String(specRaw || "标准规格").trim(), thickness: extractLastNumber(s) };
}

/**
 * ✅ ABC_T：ABC*T
 * - 典型：80*40*20*2.0 → spec=80*40*20, thickness=2.0
 * - 若输入只有 3 段：80*40*20 → thickness=null（可由单独厚度输入补齐）
 */
function parseSpecABC_TLocal(specRaw: string): { spec: string; thickness: string | null } {
  const s = normSpecSep(specRaw);
  const parts = s.split("*").filter(Boolean);

  if (parts.length >= 4) {
    const a = parts[0];
    const b = parts[1];
    const c = parts[2];
    const tRaw = parts[3];
    const thickness = extractLastNumber(tRaw) ?? extractLastNumber(s);
    return { spec: `${a}*${b}*${c}`, thickness };
  }

  if (parts.length === 3) {
    return { spec: `${parts[0]}*${parts[1]}*${parts[2]}`, thickness: null };
  }

  return { spec: String(specRaw || "标准规格").trim(), thickness: extractLastNumber(s) };
}

function parseSpecModelThicknessForBestPrice(specRaw: string): ParsedBestPriceSpec {
  const raw = String(specRaw ?? "").trim();
  const parsed = parseSpecMODEL_THICKNESS(raw);
  return { spec: parsed.spec || normSpecSep(raw || "标准规格"), thickness: parsed.thickness };
}

function parseSpecForBestPrice(productType: string, specRaw?: string | null): ParsedBestPriceSpec {
  const st = (getParseStrategy(productType) as ParseStrategy) || "WT";
  const raw = String(specRaw ?? "").trim();

  if (productType === "round_steel" || productType === "round_gi_steel") {
    return { spec: normSpecSep(raw || "标准规格"), thickness: null };
  }

  if (st === "STEEL_HASH_RANGE") return { spec: raw || "标准规格", thickness: null };

  if (st === "MODEL_THICKNESS") {
    return parseSpecModelThicknessForBestPrice(raw);
  }

  if (st === "ABC_T") return parseSpecABC_TLocal(raw);
  if (st === "AB_C") {
    const parsed = parseSpecAB_C(raw);
    return { spec: parsed.spec, thickness: parsed.thickness };
  }
  if (st === "MAX_MIN") {
    const parsed = parseSpecMAX_MIN(raw);
    return { spec: parsed.spec, thickness: parsed.thickness };
  }
  return parseSpecWTForBestPrice(raw);
}

/* ============================================================
   图片 URL 检查
============================================================ */
function isValidImageUrl(u: string) {
  const v = (u || "").trim();
  if (!v) return false;
  const bad = ["thumb", "undefined", "null", "none", "nil", "-"];
  if (bad.includes(v.toLowerCase())) return false;
  if (v.startsWith("/uploads/") || v.startsWith("/images/")) return true;
  if (/^https?:\/\//i.test(v)) return true;
  return false;
}

/* ============================================================
   登录态
============================================================ */
async function apiMe(): Promise<boolean> {
  try {
    const res = await fetch("/api/auth/me", { credentials: "include", cache: "no-store" });
    if (res.status === 401) return false;
    const data = await res.json().catch(() => null);
    return !!data?.ok;
  } catch {
    return false;
  }
}

/* ============================================================
   看板最佳价：GET /api/public/board-price
============================================================ */
async function apiPublicBestPrice(payload: {
  productType: string;
  spec?: string | null;
  thickness?: string | number | null;
  material?: string | null;
  canSeeNet?: boolean;
}): Promise<{ ok: boolean; data: UnifiedPriceRow | null; error?: string }> {
  try {
    const usp = new URLSearchParams();
    usp.set("productType", String(payload.productType || "").trim());
    if (payload.spec) usp.set("spec", String(payload.spec).trim());
    if (payload.thickness != null && payload.thickness !== "")
      usp.set("thickness", String(payload.thickness).trim());
    if (payload.material) usp.set("material", String(payload.material).trim());
    if (payload.canSeeNet != null) usp.set("canSeeNet", String(!!payload.canSeeNet));

    const res = await fetch(`/api/public/board-price?${usp.toString()}`, {
      method: "GET",
      credentials: "include",
      cache: "no-store",
    });
    const json = (await res.json().catch(() => null)) as ApiBestPriceResponse | null;
    if (!json?.ok)
      return { ok: false, data: null, error: json?.error || json?.message || "No match" };
    return { ok: true, data: (json.data as UnifiedPriceRow) || null };
  } catch (e: unknown) {
    return { ok: false, data: null, error: getErrorMessage(e) || "Request failed" };
  }
}

/* ============================================================
   列表：GET /api/public/matrix
============================================================ */
async function apiPublicMatrixList(payload: {
  productType: string;
  q?: string;
  page?: number;
  pageSize?: number;
}): Promise<{
  ok: boolean;
  rows: UnifiedPriceRow[];
  total: number;
  error?: string;
  canSeeNet?: boolean;
}> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 10000);

  try {
    const usp = new URLSearchParams();
    usp.set("code", String(payload.productType || "").trim());
    if (payload.q) usp.set("q", String(payload.q).trim());
    usp.set("page", String(payload.page || 1));
    usp.set("pageSize", String(payload.pageSize || 80));

    const res = await fetch(`/api/public/matrix?${usp.toString()}`, {
      method: "GET",
      credentials: "include",
      cache: "no-store",
      signal: controller.signal,
    });

    const json = (await res.json().catch(() => null)) as ApiMatrixListResponse | null;
    if (!json?.ok) {
      return {
        ok: false,
        rows: [] as UnifiedPriceRow[],
        total: 0,
        error: json?.error || json?.msg || "Query failed",
      };
    }
    return {
      ok: true,
      rows: (json.rows || []) as UnifiedPriceRow[],
      total: Number(json.total || 0) || 0,
      error: undefined,
      canSeeNet: !!json.canSeeNet,
    };
  } catch (e: unknown) {
    const isAbortError = e instanceof DOMException && e.name === "AbortError";
    return {
      ok: false,
      rows: [] as UnifiedPriceRow[],
      total: 0,
      error: isAbortError ? "Query timeout, please retry" : getErrorMessage(e) || "Request failed",
      canSeeNet: false,
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

/* ============================================================
   收藏：只收藏单条（必须用 row.key 精准定位）
============================================================ */
async function apiToggleFavorite(payload: {
  productId: number;
  key: string;
  on: boolean;
  warehouseName?: string | null;
}): Promise<{ ok: boolean; error?: string; favorited?: boolean }> {
  try {
    const res = await fetch("/api/favorites/toggle", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
    });
    const json = (await res.json().catch(() => null)) as ApiToggleFavoriteResponse | null;
    if (!json?.ok) return { ok: false, error: json?.error || "Favorite failed" };
    return { ok: true, favorited: json.favorited };
  } catch (e: unknown) {
    return { ok: false, error: getErrorMessage(e) || "Request failed" };
  }
}

/* ============================================================
   收藏批量回查：POST /api/favorites/check-batch
============================================================ */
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

/* ============================================================
   下拉选项：GET /api/public/quote-options?code=xxx
============================================================ */
async function apiQuoteOptions(code: string): Promise<{
  ok: boolean;
  fields: QuoteField[];
  pairs: QuoteSpecThicknessPair[];
  materialPairs: QuoteSpecMaterialPair[];
  error?: string;
}> {
  try {
    const usp = new URLSearchParams();
    usp.set("code", String(code || "").trim());
    const res = await fetch(`/api/public/quote-options?${usp.toString()}`, {
      method: "GET",
      credentials: "include",
      cache: "no-store",
    });
    const json = (await res.json().catch(() => null)) as ApiQuoteOptionsResponse | null;
    if (!json?.ok)
      return {
        ok: false,
        fields: [] as QuoteField[],
        pairs: [] as QuoteSpecThicknessPair[],
        materialPairs: [] as QuoteSpecMaterialPair[],
        error: json?.message || "Failed to load options",
      };
    return {
      ok: true,
      fields: (json.fields || []) as QuoteField[],
      pairs: (json.specThicknessPairs || []) as QuoteSpecThicknessPair[],
      materialPairs: (json.specMaterialPairs || json.materialPairs || []) as QuoteSpecMaterialPair[],
    };
  } catch (e: unknown) {
    return {
      ok: false,
      fields: [] as QuoteField[],
      pairs: [] as QuoteSpecThicknessPair[],
      materialPairs: [] as QuoteSpecMaterialPair[],
      error: getErrorMessage(e) || "Request failed",
    };
  }
}

function normalizeRow(r: UnifiedPriceRow): UnifiedPriceRow {
  const priceTax =
    (typeof r.priceTax === "number" ? r.priceTax : (r.taxPrice as number | null | undefined)) ??
    null;
  const priceNet =
    (typeof r.priceNet === "number" ? r.priceNet : (r.netPrice as number | null | undefined)) ??
    null;
  const updatedAt = (r.updatedAt ?? r.updateTime ?? null) as string | null;
  return {
    ...r,
    priceTax: typeof priceTax === "number" ? priceTax : null,
    priceNet: typeof priceNet === "number" ? priceNet : null,
    updatedAt,
  };
}

/* ============================================================
   ✅ 回填厚度兜底（spec/key/输入框）
============================================================ */
function deriveThicknessFromSpec(specRaw?: string | null) {
  const s = normSpecSep(specRaw || "");
  if (!s) return null;
  const m = s.match(/([0-9]+(?:\.[0-9]+)?)\*([0-9]+(?:\.[0-9]+)?)/);
  if (!m) return null;
  const a = Number(m[1]);
  const b = Number(m[2]);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return String(Math.min(a, b));
}

function deriveThicknessFromKey(key?: string | null) {
  const k = String(key ?? "").trim();
  if (!k) return null;

  const m1 = k.match(/([0-9]+(?:\.[0-9]+)?)\*([0-9]+(?:\.[0-9]+)?)/);
  if (m1) {
    const a = Number(m1[1]);
    const b = Number(m1[2]);
    if (Number.isFinite(a) && Number.isFinite(b)) return String(Math.min(a, b));
  }

  const m2 = k.match(/(?:thk|thickness|t)\s*[:=]\s*([0-9]+(?:\.[0-9]+)?)/i);
  if (m2) return m2[1];

  return null;
}

/* ============================================================
   ✅ 查询输入框：把“规格/厚度/材质”组装成 q
============================================================ */
function buildQueryFromInputs(opts: {
  parseStrategy: ParseStrategy;
  spec: string;
  thickness: string;
  material: string;
}) {
  const spec = strOrEmpty(opts.spec);
  const thk = strOrEmpty(opts.thickness);
  const mat = strOrEmpty(opts.material);

  if (opts.parseStrategy === "STEEL_HASH_RANGE") {
    return [normSpecSep(spec), mat].filter(Boolean).join(" ").trim();
  }

  if (opts.parseStrategy === "WT") {
    const s = normSpecSep(spec);
    const t = thk;
    const combined = s && t && !s.includes("*") ? `${s}*${t}` : s ? s : t ? t : "";
    return [combined, mat].filter(Boolean).join(" ").trim();
  }

  if (opts.parseStrategy === "ABC_T") {
    const s = normSpecSep(spec);
    const parts = s.split("*").filter(Boolean);
    const combined = s && thk ? (parts.length >= 4 ? s : `${s}*${thk}`) : s ? s : thk ? thk : "";
    return [combined, mat].filter(Boolean).join(" ").trim();
  }

  if (opts.parseStrategy === "MODEL_THICKNESS") {
    const s = normSpecSep(spec);
    return [s, thk, mat].filter(Boolean).join(" ").trim();
  }

  if (opts.parseStrategy === "MAX_MIN") {
    const s = normSpecSep(spec);
    const combined = s && thk ? `${s}*${thk}` : s ? s : thk ? thk : "";
    return [combined, mat].filter(Boolean).join(" ").trim();
  }

  return [spec, thk, mat].filter(Boolean).join(" ").trim();
}

function buildTargetSpecFromInputs(opts: {
  parseStrategy: ParseStrategy;
  spec: string;
  thickness: string;
}) {
  const rawSpec = normSpecSep(strOrEmpty(opts.spec));
  const rawThk = strOrEmpty(opts.thickness);
  const extractNum = (s: string) => {
    const m = s.match(/[0-9]+(?:\.[0-9]+)?/);
    return m?.[0] ?? "";
  };
  const specNum = extractNum(rawSpec);
  const thkNum = extractNum(rawThk);

  const normalizeWT = (specVal: string, thkVal: string) => {
    if (specVal.includes("*")) {
      const parts = specVal.split("*").filter(Boolean);
      const a = extractNum(parts[0] || "");
      const b = extractNum(parts[1] || "");
      if (a && b) {
        const an = Number(a);
        const bn = Number(b);
        if (Number.isFinite(an) && Number.isFinite(bn)) {
          const max = Math.max(an, bn);
          const min = Math.min(an, bn);
          return `${max}*${min}`;
        }
      }
    }
    if (specVal && thkVal) {
      const an = Number(specVal);
      const bn = Number(thkVal);
      if (Number.isFinite(an) && Number.isFinite(bn)) {
        const max = Math.max(an, bn);
        const min = Math.min(an, bn);
        return `${max}*${min}`;
      }
      return `${specVal}*${thkVal}`;
    }
    return specVal || thkVal || "";
  };

  if (opts.parseStrategy === "WT") {
    const spec = rawSpec.includes("*") ? rawSpec : specNum || rawSpec;
    const thk = thkNum || rawThk;
    return normalizeWT(spec, thk);
  }

  if (opts.parseStrategy === "ABC_T") {
    const spec = rawSpec;
    const thk = thkNum || rawThk;
    const parts = spec.split("*").filter(Boolean);
    if (spec && thk && parts.length < 4) return `${spec}*${thk}`;
    return spec || thk || "";
  }

  if (opts.parseStrategy === "MODEL_THICKNESS") {
    const spec = rawSpec;
    const thk = thkNum || rawThk;
    if (spec && thk) return `${spec}*${thk}`;
    return spec || thk || "";
  }

  const spec = rawSpec.includes("*") ? rawSpec : specNum || rawSpec;
  const thk = thkNum || rawThk;
  if (spec && thk && !spec.includes("*")) return `${spec}*${thk}`;
  return spec || thk || "";
}

function buildBoardQueryFromInputs(opts: {
  parseStrategy: ParseStrategy;
  spec: string;
  thickness: string;
}) {
  const spec = normSpecSep(strOrEmpty(opts.spec));
  const thk = strOrEmpty(opts.thickness);

  if (spec.includes("#")) {
    return { spec, thickness: "" };
  }

  if (opts.parseStrategy === "STEEL_HASH_RANGE") {
    return { spec, thickness: "" };
  }

  if (opts.parseStrategy === "WT") {
    const combined = buildTargetSpecFromInputs({
      parseStrategy: opts.parseStrategy,
      spec,
      thickness: thk,
    });
    const finalThk = deriveThicknessFromSpec(combined) || thk;
    return { spec: combined, thickness: finalThk };
  }

  if (opts.parseStrategy === "MODEL_THICKNESS") {
    const segs = spec.split("*").filter(Boolean);
    const hasSegThk = segs.length >= 4 ? segs[segs.length - 1] : "";
    const extractedThk = hasSegThk && /[0-9]/.test(hasSegThk) ? hasSegThk : "";
    const thickness = thk || extractedThk;

    const baseSegs = segs.length >= 4 ? segs.slice(0, -1) : segs;
    if (baseSegs.length > 0) {
      baseSegs[0] = baseSegs[0].replace(/^[A-Za-z]+/, "");
    }
    const baseSpec = baseSegs.join("*");

    return { spec: baseSpec || spec, thickness };
  }

  if (opts.parseStrategy === "ABC_T") {
    const combined = buildTargetSpecFromInputs({
      parseStrategy: opts.parseStrategy,
      spec,
      thickness: thk,
    });
    return { spec: combined, thickness: "" };
  }

  if (opts.parseStrategy === "MAX_MIN") {
    const segs = spec.split("*").filter(Boolean);
    let baseSpec = spec;
    let thickness = thk;
    if (segs.length >= 2) {
      const last = segs[segs.length - 1] || "";
      const n = Number(last);
      if (!thickness && Number.isFinite(n)) {
        thickness = String(n);
      }
      if (thickness) {
        baseSpec = segs.slice(0, -1).join("*") || segs[0] || spec;
      }
    }
    return { spec: baseSpec || spec, thickness };
  }

  const combined = buildTargetSpecFromInputs({
    parseStrategy: opts.parseStrategy,
    spec,
    thickness: thk,
  });
  return { spec: combined, thickness: thk };
}

function canonNumberish(v: string) {
  const s = String(v || "").trim();
  if (!s) return "";
  const n = Number(s);
  if (Number.isFinite(n)) return String(n);
  return s;
}

function normalizeThicknessForPairMatch(v: string) {
  const s = strOrEmpty(v);
  const m = s.match(/[0-9]+(?:\.[0-9]+)?/);
  return canonNumberish(m?.[0] || s);
}

function normalizeSpecForPairMatch(parseStrategy: ParseStrategy, rawSpec: string) {
  const s = normSpecSep(strOrEmpty(rawSpec));
  if (!s) return "";

  if (parseStrategy === "WT") {
    const nums = (s.match(/[0-9]+(?:\.[0-9]+)?/g) || []).map((x) => Number(x));
    if (nums.length >= 2) {
      const width = Math.max(nums[0], nums[1]);
      return canonNumberish(String(width));
    }
    return canonNumberish(nums.length ? String(nums[0]) : s);
  }

  if (parseStrategy === "ABC_T") {
    const segs = s.split("*").filter(Boolean);
    const core = segs.length >= 4 ? segs.slice(0, -1) : segs;
    return core.map((x) => canonNumberish(x)).join("*");
  }

  return s
    .split("*")
    .filter(Boolean)
    .map((x) => canonNumberish(x))
    .join("*");
}

function finiteNum(v: unknown): number | null {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function specSortScore(specRaw: string) {
  const s = strOrEmpty(specRaw);
  if (!s) return Number.POSITIVE_INFINITY;

  // 管材：X分 -> X/8寸；X寸 -> X
  const fen = s.match(/^([0-9]+(?:\.[0-9]+)?)\s*分$/);
  if (fen) {
    const n = Number(fen[1]);
    if (Number.isFinite(n)) return n / 8;
  }
  const cun = s.match(/^([0-9]+(?:\.[0-9]+)?)\s*寸$/);
  if (cun) {
    const n = Number(cun[1]);
    if (Number.isFinite(n)) return n;
  }

  // 通用：抓取第一个数字做主排序键
  const m = s.match(/[0-9]+(?:\.[0-9]+)?/);
  if (m) {
    const n = Number(m[0]);
    if (Number.isFinite(n)) return n;
  }
  return Number.POSITIVE_INFINITY;
}

function parseSquareRectSpec(specRaw: string) {
  const spec = normSpecSep(specRaw);
  if (!spec) return null;
  const nums = (spec.match(/[0-9]+(?:\.[0-9]+)?/g) || []).map(Number).filter(Number.isFinite);
  if (nums.length < 2) return null;
  const sideA = nums[0];
  const sideB = nums[1];
  const thickness = nums.length >= 3 ? nums[2] : null;
  const maxSide = Math.max(sideA, sideB);
  const minSide = Math.min(sideA, sideB);
  const isSquare = Math.abs(sideA - sideB) <= 1e-6;
  return { isSquare, maxSide, minSide, thickness };
}

function compareSquareRectRowsForDisplay(a: UnifiedPriceRow, b: UnifiedPriceRow) {
  const pa = parseSquareRectSpec(strOrEmpty(a.spec));
  const pb = parseSquareRectSpec(strOrEmpty(b.spec));

  if (pa && pb && pa.isSquare !== pb.isSquare) {
    return pa.isSquare ? -1 : 1;
  }

  if (pa && pb && pa.maxSide !== pb.maxSide) return pa.maxSide - pb.maxSide;
  if (pa && pb && pa.minSide !== pb.minSide) return pa.minSide - pb.minSide;

  const ta = pa?.thickness ?? finiteNum(a.thickness);
  const tb = pb?.thickness ?? finiteNum(b.thickness);
  if (ta != null && tb != null && ta !== tb) return ta - tb;
  if (ta != null && tb == null) return -1;
  if (ta == null && tb != null) return 1;

  const sa = strOrEmpty(a.spec);
  const sb = strOrEmpty(b.spec);
  if (sa !== sb) return sa.localeCompare(sb, "zh-CN", { numeric: true, sensitivity: "base" });

  const ma = strOrEmpty(a.material);
  const mb = strOrEmpty(b.material);
  if (ma !== mb) return ma.localeCompare(mb, "zh-CN", { numeric: true, sensitivity: "base" });

  const paTax = typeof a.priceTax === "number" ? a.priceTax : Number.POSITIVE_INFINITY;
  const pbTax = typeof b.priceTax === "number" ? b.priceTax : Number.POSITIVE_INFINITY;
  if (paTax !== pbTax) return paTax - pbTax;

  const wa = strOrEmpty(a.warehouseName);
  const wb = strOrEmpty(b.warehouseName);
  return wa.localeCompare(wb, "zh-CN", { numeric: true, sensitivity: "base" });
}

function compareRowsForDisplay(
  a: UnifiedPriceRow,
  b: UnifiedPriceRow,
  productType?: string | null
) {
  if (
    productType === "square_rect_pipe" ||
    productType === "galvanized_square_rect_pipe" ||
    productType === "strip_galvanized_square_rect_pipe" ||
    productType === "zam_square_rect_pipe"
  ) {
    return compareSquareRectRowsForDisplay(a, b);
  }

  const sa = strOrEmpty(a.spec);
  const sb = strOrEmpty(b.spec);
  const sNumA = specSortScore(sa);
  const sNumB = specSortScore(sb);
  if (sNumA !== sNumB) return sNumA - sNumB;
  if (sa !== sb) return sa.localeCompare(sb, "zh-CN", { numeric: true, sensitivity: "base" });

  const ta = finiteNum(a.thickness);
  const tb = finiteNum(b.thickness);
  if (ta != null && tb != null && ta !== tb) return ta - tb;
  if (ta != null && tb == null) return -1;
  if (ta == null && tb != null) return 1;

  const ma = strOrEmpty(a.material);
  const mb = strOrEmpty(b.material);
  if (ma !== mb) return ma.localeCompare(mb, "zh-CN", { numeric: true, sensitivity: "base" });

  const pa = typeof a.priceTax === "number" ? a.priceTax : Number.POSITIVE_INFINITY;
  const pb = typeof b.priceTax === "number" ? b.priceTax : Number.POSITIVE_INFINITY;
  if (pa !== pb) return pa - pb;

  const wa = strOrEmpty(a.warehouseName);
  const wb = strOrEmpty(b.warehouseName);
  return wa.localeCompare(wb, "zh-CN", { numeric: true, sensitivity: "base" });
}

function rowMatchesBoardQuery(
  row: UnifiedPriceRow,
  parseStrategy: ParseStrategy,
  qSpecRaw: string,
  qThkRaw: string
) {
  const qSpec = strOrEmpty(qSpecRaw);
  const qThk = strOrEmpty(qThkRaw);
  const rowSpecRaw = strOrEmpty(row.spec);
  const rowThkRaw =
    row.thickness != null ? strOrEmpty(row.thickness) : deriveThicknessFromSpec(rowSpecRaw);

  if (!qSpec && !qThk) return true;

  if (qSpec) {
    const qNorm = normalizeSpecForPairMatch(parseStrategy, qSpec);
    const rowNorm = normalizeSpecForPairMatch(parseStrategy, rowSpecRaw);
    if (!qNorm) return false;

    if (parseStrategy === "MAX_MIN" || parseStrategy === "AB_C") {
      if (!(rowNorm === qNorm || rowNorm.startsWith(`${qNorm}*`))) return false;
    } else {
      if (rowNorm !== qNorm) return false;
    }
  }

  if (qThk) {
    const qT = normalizeThicknessForPairMatch(qThk);
    const rowT = normalizeThicknessForPairMatch(rowThkRaw || "");
    if (!qT || !rowT || qT !== rowT) return false;
  }

  return true;
}

function getErrorMessage(error: unknown): string | null {
  if (!error) return null;
  if (error instanceof Error) return error.message || null;
  if (typeof error === "string") return error;
  return null;
}

export default function ProductClientView({
  product,
  initialSmartPrice,
}: {
  product: ProductProps;
  initialSmartPrice?: InitialSmartPrice;
}) {
  const router = useRouter();
  const { settings } = useSiteSettings();

  const [activeIndex, setActiveIndex] = useState(0);
  const [showQR, setShowQR] = useState(false);
  const [showPhone, setShowPhone] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [currentDate, setCurrentDate] = useState("");

  const [isAuthed, setIsAuthed] = useState<boolean | null>(null);

  const [selectedSpec, setSelectedSpec] = useState<string | null>(null);
  const [selectedMaterial, setSelectedMaterial] = useState<string | null>(null);
  const [manualSpecOverride, setManualSpecOverride] = useState(false);

  const { trackWechatOpen } = useWechatBehavior();
  const { trackCall } = useCallBehavior();
  useViewTimeTracker(product.id);

  const companyName = settings?.company_name || settings?.site_name || "天津市钢信通商贸有限公司";
  const wechatQrUrls = settings?.wechat_qrcode_urls?.length
    ? settings.wechat_qrcode_urls
    : [settings?.wechat_qrcode_url || "/images/wechat_qrcode.webp"];
  const phoneList = settings?.phone_list?.length ? settings.phone_list : ["15620702717"];

  const productEnglishName = useMemo(
    () => getProductEnglishName(product.name) || product.name,
    [product.name]
  );
  const currentProductType = resolveProductType(product);
  const parseStrategy = ((getParseStrategy(currentProductType) as ParseStrategy) ||
    "WT") as ParseStrategy;
  const showTheoryWeight = shouldShowPriceTableWeight(currentProductType);

  const originalParsedSpec = useMemo(
    () => parseSpecForBestPrice(currentProductType, product.spec),
    [currentProductType, product.spec]
  );
  const originalBoardQuery = useMemo(
    () =>
      buildBoardQueryFromInputs({
        parseStrategy,
        spec: originalParsedSpec.spec,
        thickness: originalParsedSpec.thickness ? String(originalParsedSpec.thickness) : "",
      }),
    [originalParsedSpec.spec, originalParsedSpec.thickness, parseStrategy]
  );

  // ✅ 真实用户定位（用于地图连线 & fitView）
  const [userPos, setUserPos] = useState<{ lat: number; lng: number } | null>(null);
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!navigator?.geolocation) return;

    let done = false;

    const tryGet = () => {
      if (done) return;
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          done = true;
          const lat = finiteNum(pos?.coords?.latitude);
          const lng = finiteNum(pos?.coords?.longitude);
          if (lat != null && lng != null) setUserPos({ lat, lng });
        },
        () => {
          done = true;
          setUserPos(null);
        },
        { enableHighAccuracy: false, timeout: 2500, maximumAge: 60_000 }
      );
    };

    const t = window.setTimeout(tryGet, 800);
    return () => window.clearTimeout(t);
  }, []);

  const mainImage = useMemo(() => {
    // 优先使用缩略图，回退到主图
    const thumb = (product.main_image_thumb || "").trim();
    const main = (product.main_image || "").trim();
    const image = isValidImageUrl(thumb) ? thumb : isValidImageUrl(main) ? main : "";
    return image;
  }, [product.main_image, product.main_image_thumb]);

  const validExtraImages = useMemo(() => {
    const m = mainImage;
    const extras = (Array.isArray(product.gallery) ? product.gallery : [])
      .map((s: string) => (s || "").trim())
      .filter(isValidImageUrl)
      .filter((s: string) => s !== m);
    return extras.filter((v: string, i: number) => extras.indexOf(v) === i);
  }, [product.gallery, mainImage]);

  const gallery = useMemo(
    () => [mainImage, ...validExtraImages].filter(Boolean),
    [mainImage, validExtraImages]
  );

  useEffect(() => {
    if (activeIndex > gallery.length - 1) setActiveIndex(0);
  }, [gallery.length, activeIndex]);

  const originalSpec = useMemo(() => strOrEmpty(product.spec || ""), [product.spec]);
  const originalMat = useMemo(() => normalizeMat(product.material || ""), [product.material]);
  const materialDisplay =
    selectedMaterial || initialSmartPrice?.material || product.material || "Q235/Q355";
  const modelText = useMemo(() => {
    if (manualSpecOverride && selectedSpec) return selectedSpec;
    return originalSpec || selectedSpec || "Multiple specs available";
  }, [manualSpecOverride, originalSpec, selectedSpec]);

  const productPrice = product.price;
  const productUnit = product.unit;
  const productOrigin = product.origin;
  const productUpdatedAt = (product as ProductProps & { updatedAt?: string })?.updatedAt || null;

  const initialPriceState = useMemo<PriceState>(() => {
    const fallbackTax = typeof productPrice === "number" && productPrice > 0 ? productPrice : null;

    const tax = initialSmartPrice?.priceTax ?? fallbackTax ?? null;
    const net =
      initialSmartPrice?.priceNet ??
      (typeof tax === "number" && tax > 0 ? toNetFromTax(tax) : null);

    return {
      loading: false,
      err: null,
      hint: null,

      taxIncluded: tax,
      net,
      updatedAt: initialSmartPrice?.updatedAt || productUpdatedAt || null,
      unit: productUnit || "吨",

      warehouseName: initialSmartPrice?.warehouseName || productOrigin || "天津",
      factory: initialSmartPrice?.factory || null,
      latitude: initialSmartPrice?.latitude ?? null,
      longitude: initialSmartPrice?.longitude ?? null,

      key: initialSmartPrice?.key || null,
    };
  }, [
    initialSmartPrice?.factory,
    initialSmartPrice?.key,
    initialSmartPrice?.latitude,
    initialSmartPrice?.longitude,
    initialSmartPrice?.priceNet,
    initialSmartPrice?.priceTax,
    initialSmartPrice?.updatedAt,
    initialSmartPrice?.warehouseName,
    productPrice,
    productUnit,
    productOrigin,
    productUpdatedAt,
  ]);

  const [priceState, setPriceState] = useState<PriceState>(() => initialPriceState);
  const initialPriceStateRef = useRef<PriceState>(initialPriceState);

  useEffect(() => {
    initialPriceStateRef.current = initialPriceState;
  }, [initialPriceState]);
  const [priceTrend, setPriceTrend] = useState<"up" | "down" | null>(null);

  // ✅ 登录态
  useEffect(() => {
    let alive = true;
    const run = async () => {
      const ok = await apiMe();
      if (!alive) return;
      setIsAuthed(ok);
    };
    run();

    const onVis = () => run();
    window.addEventListener("visibilitychange", onVis);
    window.addEventListener("focus", onVis);
    return () => {
      alive = false;
      window.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("focus", onVis);
    };
  }, []);

  const goLoginWithNext = useCallback(() => {
    const next =
      typeof window !== "undefined"
        ? `${window.location.pathname}${window.location.search || ""}`
        : `/products/${product.slug || ""}`;
    router.push(`/login?next=${encodeURIComponent(next)}`);
  }, [router, product.slug]);

  const canSeeNet = isAuthed === true;

  const netPrice = useMemo(() => {
    if (!canSeeNet) return null;
    if (typeof priceState.net === "number" && priceState.net > 0) return priceState.net;
    if (typeof priceState.taxIncluded === "number" && priceState.taxIncluded > 0)
      return toNetFromTax(priceState.taxIncluded);
    return null;
  }, [canSeeNet, priceState.net, priceState.taxIncluded]);

  useEffect(() => {
    setCurrentDate(formatDateInShanghai(new Date()));
    setIsMobile(/Mobi|Android|iPhone/i.test(navigator.userAgent));
  }, []);

  /* ============================================================
     ✅ 专用价格查询（更简洁）
  ============================================================ */
  const [listLoading, setListLoading] = useState(false);
  const [listErr, setListErr] = useState<string | null>(null);
  const [rows, setRows] = useState<UnifiedPriceRow[]>([]);
  const [total, setTotal] = useState<number>(0);
  const listReqSeqRef = useRef(0);

  const [page, setPage] = useState<number>(1);
  const pageSize = 12;

  // ✅ 下拉提示数据（quote-options）
  const [quoteFields, setQuoteFields] = useState<QuoteField[]>([]);
  const [quotePairs, setQuotePairs] = useState<QuoteSpecThicknessPair[]>([]);
  const [quoteMaterialPairs, setQuoteMaterialPairs] = useState<QuoteSpecMaterialPair[]>([]);
  const [quoteLoading, setQuoteLoading] = useState(false);

  // ✅ 用于判断“该产品类型是否具备价格查询能力”，无数据则隐藏“规格查询”整块
  const [checkedPriceAvailability, setCheckedPriceAvailability] = useState(false);
  const [hasPriceData, setHasPriceData] = useState(true);
  const [hasQuoteFields, setHasQuoteFields] = useState(true);

  const getField = useCallback(
    (k: QuoteFieldKey) => quoteFields.find((f) => f.key === k),
    [quoteFields]
  );

  // ✅ 输入框（带下拉提示）
  const [qSpec, setQSpec] = useState<string>("");
  const [qThk, setQThk] = useState<string>("");
  const [qMat, setQMat] = useState<string>("");
  const [clearNonce, setClearNonce] = useState(0);
  const qMatRef = useRef("");
  const qThkRef = useRef("");

  useEffect(() => {
    qMatRef.current = strOrEmpty(qMat);
  }, [qMat]);
  useEffect(() => {
    qThkRef.current = strOrEmpty(qThk);
  }, [qThk]);

  const clearQuery = useCallback(() => {
    listReqSeqRef.current += 1;
    setQSpec("");
    setQThk("");
    setQMat("");
    setListLoading(false);
    setListErr(null);
    setRows([]);
    setTotal(0);
    setPage(1);
  }, []);

  const fetchQuoteFields = useCallback(async (): Promise<QuoteField[]> => {
    if (!currentProductType) return [];

    setQuoteLoading(true);
    const res = await apiQuoteOptions(currentProductType);
    setQuoteLoading(false);

    if (!res.ok) {
      setQuoteFields([]);
      setQuotePairs([]);
      setQuoteMaterialPairs([]);
      setHasQuoteFields(false);
      return [];
    }

    const fields = res.fields || [];
    setQuoteFields(fields);
    setQuotePairs(res.pairs || []);
    setQuoteMaterialPairs(res.materialPairs || []);
    setHasQuoteFields(fields.length > 0);
    return fields;
  }, [currentProductType]);

  const hasMaterialOptions = useMemo(() => {
    const matField = getField("material");
    return !!(matField?.options && matField.options.length > 0);
  }, [getField]);

  const buildFinalQ = useCallback(() => {
    const normalizedSpec = strOrEmpty(qSpec);
    const normalizedThk = strOrEmpty(qThk);
    const normalizedMat = hasMaterialOptions ? normalizeMat(qMat) : "";
    return buildQueryFromInputs({
      parseStrategy,
      spec: normalizedSpec,
      thickness: normalizedThk,
      material: normalizedMat,
    });
  }, [hasMaterialOptions, parseStrategy, qMat, qSpec, qThk]);

  const applyRowToCard = useCallback(
    (
      row: UnifiedPriceRow,
      opts?: {
        mode?: "manual" | "auto";
        fillInputs?: boolean; // ✅ 是否回填查询输入框
        updateDisplaySpec?: boolean;
        updateDisplayMaterial?: boolean;
      }
    ) => {
      const mode = opts?.mode || "manual";
      const fillInputs = opts?.fillInputs !== false; // 默认 true（手动/自动都回填，除非明确关）
      const updateDisplaySpec =
        typeof opts?.updateDisplaySpec === "boolean"
          ? opts.updateDisplaySpec
          : mode === "manual"
            ? true
            : !originalSpec;
      const updateDisplayMaterial =
        typeof opts?.updateDisplayMaterial === "boolean"
          ? opts.updateDisplayMaterial
          : mode === "manual"
            ? true
            : !originalMat;

      const rr = normalizeRow(row);
      const tax = typeof rr.priceTax === "number" ? rr.priceTax : null;
      const net =
        typeof rr.priceNet === "number"
          ? rr.priceNet
          : typeof tax === "number" && tax > 0
            ? toNetFromTax(tax)
            : null;

      const rawSpec = strOrEmpty(rr.spec);
      const rawThk = rr.thickness != null ? strOrEmpty(rr.thickness) : "";
      const rowMat = strOrEmpty(rr.material);

      // --- 厚度兜底 ---
      const thkFromSpec = deriveThicknessFromSpec(rawSpec);
      const thkFromKey = deriveThicknessFromKey(rr.key);

      let finalThk = rawThk || thkFromSpec || thkFromKey || null;
      if (!finalThk) {
        const fromInput = strOrEmpty(qThkRef.current);
        if (fromInput) finalThk = fromInput;
      }

      // --- 规格兜底 ---
      let finalSpec = rawSpec || modelText || "—";

      // ======================================================
      // ✅ 关键 1：回填到“查询输入框”（可被 clear/search 控制）
      // ======================================================
      if (fillInputs) {
        // 材质：有就回填
        if (rowMat) setQMat(rowMat);

        if (parseStrategy === "MODEL_THICKNESS") {
          // C/Z：输入框回填“型号 + 厚度”两段式
          const modelOnly = normSpecSep(finalSpec);
          setQSpec(modelOnly);
          setQThk(finalThk ? String(finalThk) : "");

          // 右侧卡片展示：型号*厚度
          const displayModel = finalThk ? `${modelOnly}*${String(finalThk)}` : modelOnly;
          finalSpec = displayModel || finalSpec;
        } else if (parseStrategy === "WT") {
          // 带钢/卷板：输入框回填“宽度 + 厚度”
          const s = normSpecSep(finalSpec);
          if (s.includes("*")) {
            const parts = s.split("*").filter(Boolean);
            if (parts.length >= 2) {
              const a = Number(parts[0]);
              const b = Number(parts[1]);
              if (Number.isFinite(a) && Number.isFinite(b)) {
                const width = String(Math.max(a, b));
                const thk = String(Math.min(a, b));
                setQSpec(width);
                setQThk(thk);
                finalThk = thk;
                finalSpec = `${width}*${thk}`; // 右侧展示保持“宽*厚”
              } else {
                setQSpec(parts[0] || "");
                setQThk(parts[1] || (finalThk ? String(finalThk) : ""));
              }
            }
          } else {
            setQSpec(strOrEmpty(finalSpec));
            setQThk(finalThk ? String(finalThk) : "");
            if (finalThk) finalSpec = `${strOrEmpty(finalSpec)}*${String(finalThk)}`;
          }
        } else if (parseStrategy === "ABC_T") {
          const base = normSpecSep(finalSpec);
          const t = finalThk ? String(finalThk) : "";
          setQSpec(base);
          setQThk(t);
          if (base) {
            const segs = base.split("*").filter(Boolean);
            finalSpec = t ? (segs.length >= 4 ? base : `${base}*${t}`) : base;
          }
        } else if (parseStrategy === "MAX_MIN" || parseStrategy === "AB_C") {
          const base = strOrEmpty(finalSpec);
          const t = finalThk ? String(finalThk) : "";
          setQSpec(base);
          setQThk(t);
          if (base && t) {
            finalSpec = `${base}*${t}`;
          }
        } else if (parseStrategy === "STEEL_HASH_RANGE") {
          setQSpec(strOrEmpty(finalSpec));
          setQThk("");
        } else {
          setQSpec(strOrEmpty(finalSpec));
          setQThk(finalThk ? String(finalThk) : "");
        }
      }

      // ✅ 展示兜底：即使不回填输入框（如 search 模式），看板型号也应包含厚度
      if (parseStrategy === "WT") {
        const s = normSpecSep(finalSpec);
        if (s && !s.includes("*") && finalThk) {
          finalSpec = `${s}*${String(finalThk)}`;
        }
      } else if (parseStrategy === "MODEL_THICKNESS" && finalThk) {
        const s = normSpecSep(finalSpec);
        const segs = s.split("*").filter(Boolean);
        // C/Z 看板展示必须包含厚度；当行数据把厚度拆在 thickness 字段时这里补回
        if (s && segs.length < 4) {
          finalSpec = `${s}*${String(finalThk)}`;
        }
      } else if (parseStrategy === "AB_C" && finalThk) {
        const s = strOrEmpty(finalSpec);
        const segs = normSpecSep(s).split("*").filter(Boolean);
        if (s && segs.length < 3) {
          finalSpec = `${s}*${String(finalThk)}`;
        }
      } else if (parseStrategy === "MAX_MIN" && finalThk) {
        const s = strOrEmpty(finalSpec);
        if (s && !s.includes("*")) {
          finalSpec = `${s}*${String(finalThk)}`;
        }
      }

      // ======================================================
      // ✅ 关键 2：右侧价格卡片（priceState）更新
      // ======================================================
      setPriceState((s) => ({
        ...s,
        loading: false,
        err: null,
        taxIncluded: tax ?? s.taxIncluded,
        net: net ?? s.net,
        warehouseName: strOrEmpty(rr.warehouseName) || s.warehouseName,
        factory: strOrEmpty(rr.factory) || s.factory,
        latitude: finiteNum(rr.latitude) ?? s.latitude ?? null,
        longitude: finiteNum(rr.longitude) ?? s.longitude ?? null,
        updatedAt: rr.updatedAt ?? s.updatedAt,
        key: rr.key ?? s.key,
      }));

      // 右侧“型号/规格”展示
      if (updateDisplaySpec && finalSpec && finalSpec !== "—") {
        setSelectedSpec(finalSpec);
        if (mode === "manual" || !originalSpec) {
          setManualSpecOverride(true);
        }
      }

      // 材质展示
      if (updateDisplayMaterial && rowMat) setSelectedMaterial(rowMat);
    },
    [modelText, originalMat, originalSpec, parseStrategy, setManualSpecOverride]
  );

  const fetchBoardPrice = useCallback(
    async (opts?: {
      mode?: "init" | "search" | "clear";
      spec?: string;
      thickness?: string;
      material?: string;
    }) => {
      const mode = opts?.mode || "init";
      const qSpec = opts?.spec ?? originalBoardQuery.spec;
      const qThk = opts?.thickness ?? originalBoardQuery.thickness;
      const qMat = hasMaterialOptions ? normalizeMat(opts?.material ?? qMatRef.current) : "";

      setPriceState((p) => ({ ...p, loading: true, err: null, hint: null }));

      const tryFetch = async (spec?: string, thickness?: string) =>
        apiPublicBestPrice({
          productType: currentProductType,
          spec,
          thickness,
          material: qMat || undefined,
          canSeeNet: canSeeNet,
        });

      const res = await tryFetch(qSpec, qThk);

      if (res.ok && res.data) {
        if (
          mode !== "search" &&
          parseStrategy !== "STEEL_HASH_RANGE" &&
          !rowMatchesBoardQuery(res.data, parseStrategy, strOrEmpty(qSpec), strOrEmpty(qThk))
        ) {
          setPriceState((s) => ({ ...s, loading: false }));
          return false;
        }
        applyRowToCard(res.data, {
          mode: mode === "search" ? "manual" : "auto",
          // 搜索后保持用户输入的查询条件，不用命中行反向覆盖输入框
          fillInputs: mode === "search" ? false : mode === "clear" ? false : true,
          updateDisplaySpec: true,
          updateDisplayMaterial: true,
        });
        return true;
      }

      // 型钢首屏容错：发布规格可能是区间锚点，若未命中则回退到该品类可售最佳价
      if (parseStrategy === "STEEL_HASH_RANGE" && mode !== "search") {
        const fallbackAny = await tryFetch(undefined, undefined);
        if (fallbackAny.ok && fallbackAny.data) {
          applyRowToCard(fallbackAny.data, {
            mode: "auto",
            fillInputs: false,
            updateDisplaySpec: false,
            updateDisplayMaterial: true,
          });
          return true;
        }
      }

      if (parseStrategy === "MODEL_THICKNESS" && qSpec) {
        const altSpec = qSpec.replace(/^[A-Za-z]+/i, "");
        if (altSpec && altSpec !== qSpec) {
          const altRes = await tryFetch(altSpec, qThk);
          if (altRes.ok && altRes.data) {
            applyRowToCard(altRes.data, {
              mode: mode === "search" ? "manual" : "auto",
              // 搜索后保持用户输入的查询条件，不用命中行反向覆盖输入框
              fillInputs: mode === "search" ? false : mode === "clear" ? false : true,
              updateDisplaySpec: true,
              updateDisplayMaterial: true,
            });
            return true;
          }
        }
      }

      setPriceState((s) => ({
        ...s,
        loading: false,
        err: null,
        hint: null,
      }));
      return false;
    },
    [
      applyRowToCard,
      canSeeNet,
      currentProductType,
      hasMaterialOptions,
      originalBoardQuery.spec,
      originalBoardQuery.thickness,
      parseStrategy,
    ]
  );

  // ✅ 首屏冷启动：看板单独拉最佳价（不依赖列表）
  const didColdFetchRef = useRef(false);
  useEffect(() => {
    if (didColdFetchRef.current) return;
    didColdFetchRef.current = true;

    const run = async () => {
      if (priceState.taxIncluded != null && priceState.taxIncluded > 0) return;
      const ok = await fetchBoardPrice({ mode: "init" });
      if (!ok) {
        const fallbackTax =
          typeof product.price === "number" && product.price > 0 ? product.price : null;

        setPriceState((s) => ({
          ...s,
          loading: false,
          err: null,
          taxIncluded: fallbackTax ?? null,
          net: fallbackTax ? toNetFromTax(fallbackTax) : null,
        }));
      }
    };

    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const didAuthRefetchRef = useRef(false);
  useEffect(() => {
    if (isAuthed !== true) return;
    if (didAuthRefetchRef.current) return;
    if (manualSpecOverride) return;
    if (priceState.taxIncluded == null) return;
    if (priceState.net != null) return;
    didAuthRefetchRef.current = true;
    void fetchBoardPrice({ mode: "init" });
  }, [fetchBoardPrice, isAuthed, manualSpecOverride, priceState.net, priceState.taxIncluded]);

  const fetchList = useCallback(
    async (opts?: { reset?: boolean; nextPage?: number; forcedQ?: string }) => {
      if (!currentProductType) return;

      const next = opts?.nextPage ?? page;
      const reset = !!opts?.reset;
      const reqSeq = ++listReqSeqRef.current;

      setListLoading(true);
      setListErr(null);

      const finalQ = opts?.forcedQ ?? buildFinalQ();
      const res = await apiPublicMatrixList({
        productType: currentProductType,
        q: finalQ ? finalQ : undefined,
        page: next,
        pageSize,
      });

      if (reqSeq !== listReqSeqRef.current) return;
      setListLoading(false);

      // 仅在“空查询首屏探测”时更新可用性，避免被默认筛选词误判为“无价格表”
      const isProbeFirstPage = reset && next === 1 && !strOrEmpty(finalQ || "");

      if (!res.ok) {
        setListErr(res.error || "Query failed");

        if (isProbeFirstPage) {
          setHasPriceData(false);
          setCheckedPriceAvailability(true);
        }
        return;
      }

      const normalized = (res.rows || []).map(normalizeRow);
      let normalizedWithFav = normalized;
      if (isAuthed === true) {
        const favSet = await apiCheckFavoriteBatch(
          normalized.map((r) => String(r.key || "").trim()).filter(Boolean)
        );
        if (reqSeq !== listReqSeqRef.current) return;
        if (favSet) {
          normalizedWithFav = normalized.map((r) => {
            const k = String(r.key || "").trim();
            if (!k) return r;
            return { ...r, is_favorite: !!favSet[k] };
          });
        }
      }
      setTotal(res.total || 0);
      setPage(next);

      if (isProbeFirstPage) {
        const okHasData = (res.total || 0) > 0 || normalized.length > 0;
        setHasPriceData(okHasData);
        setCheckedPriceAvailability(true);
      }

      if (reset) {
        setRows(normalizedWithFav);
      } else {
        setRows((prev) => [...prev, ...normalizedWithFav]);
      }
    },
    [buildFinalQ, currentProductType, isAuthed, page]
  );

  // ✅ 列表展示：固定按“最优到厂价”（含税价从低到高）
  const displayRows = useMemo(() => {
    const copy = [...rows];
    copy.sort((a, b) => compareRowsForDisplay(a, b, currentProductType));
    return copy;
  }, [currentProductType, rows]);

  // ✅ 是否显示“规格查询”整块
  const showPriceQuery = useMemo(() => {
    if (!checkedPriceAvailability) return true;
    return hasPriceData || hasQuoteFields;
  }, [checkedPriceAvailability, hasPriceData, hasQuoteFields]);

  useEffect(() => {
    let aborted = false;
    async function loadTrend() {
      try {
        if (!currentProductType) return;
        const warehouseName = priceState.warehouseName || product.origin || "";
        const qs = new URLSearchParams({
          productType: String(currentProductType),
        });
        if (modelText) qs.set("spec", modelText);
        if (materialDisplay) qs.set("material", materialDisplay);
        if (warehouseName) qs.set("warehouseName", warehouseName);
        if (priceState.factory) qs.set("factory", priceState.factory);
        if (priceState.key) qs.set("key", priceState.key);
        const res = await fetch(`/api/public/market-delta?${qs.toString()}`, {
          cache: "no-store",
        });
        const data = await res.json().catch(() => null);
        if (aborted) return;
        if (!data?.ok || !data?.hasToday) {
          setPriceTrend(null);
          return;
        }
        const delta = Number(data.delta ?? 0);
        if (!Number.isFinite(delta) || delta === 0) {
          setPriceTrend(null);
          return;
        }
        setPriceTrend(delta > 0 ? "up" : "down");
      } catch {
        if (!aborted) setPriceTrend(null);
      }
    }
    loadTrend();
    return () => {
      aborted = true;
    };
  }, [
    currentProductType,
    materialDisplay,
    modelText,
    priceState.factory,
    priceState.key,
    priceState.warehouseName,
    product.origin,
  ]);

  // ✅ 初次加载：价格表按“清空态”展示（输入框为空 + 空查询列表）
  // 右侧看板仍独立按产品默认规则取价
  const didInitListRef = useRef(false);
  useEffect(() => {
    if (didInitListRef.current) return;
    if (!currentProductType) return;
    if (isAuthed == null) return;
    didInitListRef.current = true;

    const run = async () => {
      // 1) 拉下拉选项
      await fetchQuoteFields();

      // 2) 首屏输入框固定空值，列表走空查询（与“清空”一致）
      setQSpec("");
      setQThk("");
      setQMat("");
      await fetchList({ reset: true, nextPage: 1, forcedQ: "" });
    };

    void run();

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentProductType, isAuthed]);

  // ✅ 产品类型变化时重置
  const lastTypeRef = useRef<string>("");
  useEffect(() => {
    const t = String(currentProductType || "");
    if (!t) return;

    if (lastTypeRef.current && lastTypeRef.current !== t) {
      setQuoteFields([]);
      setQuotePairs([]);
      setQuoteMaterialPairs([]);
      setQSpec("");
      setQThk("");
      setQMat("");
      setRows([]);
      setTotal(0);
      setPage(1);
      setCheckedPriceAvailability(false);
      setHasPriceData(true);
      setHasQuoteFields(true);

      fetchQuoteFields();
      fetchList({ reset: true, nextPage: 1, forcedQ: "" });
    }
    lastTypeRef.current = t;

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentProductType]);

  const toggleFav = useCallback(
    async (row: UnifiedPriceRow) => {
      if (isAuthed !== true) {
        goLoginWithNext();
        return;
      }

      const rowKey = String(row.key || "").trim();
      if (!rowKey) return;

      const cur = !!row.is_favorite;

      setRows((prev) =>
        prev.map((r) => (String(r.key || "") === rowKey ? { ...r, is_favorite: !cur } : r))
      );

      const res = await apiToggleFavorite({
        productId: product.id,
        key: rowKey,
        on: !cur,
        warehouseName: row.warehouseName || row.factory || null,
      });

      if (!res.ok) {
        setRows((prev) =>
          prev.map((r) => (String(r.key || "") === rowKey ? { ...r, is_favorite: cur } : r))
        );
        return;
      }

      if (!cur) {
        sendBehavior({
          page: typeof window !== "undefined" ? window.location.pathname : "",
          behavior: "favorite",
          productId: product.id,
          productName: product.name,
          specification: row.spec || product.spec || "",
          detail: "Favorited",
        }).catch(() => {});
      }
    },
    [goLoginWithNext, isAuthed, product.id, product.name, product.spec]
  );

  /* ============================================================
   ✅ SEO：JSON-LD（Hydration-safe）
============================================================ */
  const seoOfferPrice = useMemo(() => {
    const p = priceState.taxIncluded;
    return typeof p === "number" && p > 0 ? p : null;
  }, [priceState.taxIncluded]);

  const seoWarehouse = useMemo(
    () => (priceState.warehouseName || product.origin || "天津").trim(),
    [priceState.warehouseName, product.origin]
  );
  const seoSpec = useMemo(() => (modelText || "").trim() || "Multiple Specs", [modelText]);
  const seoMaterial = useMemo(
    () => (materialDisplay || "").trim() || "Q235/Q355",
    [materialDisplay]
  );

  const seoUpdated = useMemo(() => {
    const u = (priceState.updatedAt || "").trim();
    if (!u) return currentDate || "";
    return u;
  }, [priceState.updatedAt, currentDate]);

  const seoJsonLd = useMemo(() => {
    const CANONICAL = "https://gangxintong.com";
    const url = `${CANONICAL}/products/${product.slug || product.id}`;

    const sellerName = companyName;

    const img =
      mainImage && isValidImageUrl(mainImage)
        ? mainImage.startsWith("http")
          ? mainImage
          : `${CANONICAL}${mainImage}`
        : `${CANONICAL}/images/default-product.webp`;

    const name = `${productEnglishName} ${seoMaterial} ${seoSpec}`;
    const desc = [
      `${sellerName} supplies ${productEnglishName}, warehouse/source: ${seoWarehouse}.`,
      `Common spec: ${seoSpec}, material: ${seoMaterial}, standard: ${product.standard || "GB/T"}.`,
      seoOfferPrice
        ? `Today's reference price: ¥${formatCNY(seoOfferPrice)}/${priceState.unit || "ton"} (subject to actual order).`
        : `Quick inquiry by spec supported. Tax-inclusive quotes update in real-time.`,
      `Product ID: ${product.id}, updated: ${seoUpdated || currentDate || ""}.`,
      `Keywords: steel supplier, ${productEnglishName}, steel price, factory direct, construction steel.`,
    ]
      .filter(Boolean)
      .join(" ");

    const offers: Record<string, unknown> = seoOfferPrice
      ? {
          "@type": "Offer",
          priceCurrency: "CNY",
          price: String(seoOfferPrice),
          availability: "https://schema.org/InStock",
          itemCondition: "https://schema.org/NewCondition",
          url,
          seller: { "@type": "Organization", name: sellerName },
        }
      : {
          "@type": "Offer",
          priceCurrency: "CNY",
          availability: "https://schema.org/InStock",
          url,
          seller: { "@type": "Organization", name: sellerName },
        };

    return {
      "@context": "https://schema.org",
      "@type": "Product",
      name,
      description: desc,
      sku: String(product.id),
      mpn: String(product.id),
      brand: { "@type": "Brand", name: "Steel Xintong" },
      image: [img],
      offers,
    };
  }, [
    companyName,
    product.id,
    product.slug,
    product.standard,
    productEnglishName,
    seoWarehouse,
    seoSpec,
    seoMaterial,
    seoOfferPrice,
    seoUpdated,
    currentDate,
    priceState.unit,
    mainImage,
  ]);

  /* ============================================================
     ✅ 移动端：自定义建议下拉（解决 datalist 二次点击无法选）
============================================================ */
  const [focusKey, setFocusKey] = useState<null | "spec" | "thk" | "mat">(null);

  const pairMaps = useMemo(() => {
    const bySpec = new Map<string, Set<string>>();
    const byThk = new Map<string, Set<string>>();
    const specLabel = new Map<string, string>();
    const thkLabel = new Map<string, string>();
    const matBySpec = new Map<string, Set<string>>();
    const matLabel = new Map<string, string>();

    for (const p of quotePairs || []) {
      const rawSpec = String(p?.spec || "");
      const rawThk = String(p?.thickness || "");
      const s = normalizeSpecForPairMatch(parseStrategy, rawSpec);
      const t = normalizeThicknessForPairMatch(rawThk);
      if (!s || !t) continue;

      if (!specLabel.has(s)) specLabel.set(s, strOrEmpty(rawSpec) || s);
      if (!thkLabel.has(t)) thkLabel.set(t, strOrEmpty(rawThk) || t);

      if (!bySpec.has(s)) bySpec.set(s, new Set<string>());
      bySpec.get(s)!.add(t);

      if (!byThk.has(t)) byThk.set(t, new Set<string>());
      byThk.get(t)!.add(s);
    }

    for (const pair of quoteMaterialPairs || []) {
      const rawSpec = String(pair?.spec || "");
      const rawMat = strOrEmpty(pair?.material);
      const s = normalizeSpecForPairMatch(parseStrategy, rawSpec);
      const m = normalizeMat(rawMat);
      if (!s || !m) continue;

      if (!matLabel.has(m)) matLabel.set(m, rawMat || m);
      if (!matBySpec.has(s)) matBySpec.set(s, new Set<string>());
      matBySpec.get(s)!.add(m);
    }

    return { bySpec, byThk, specLabel, thkLabel, matBySpec, matLabel };
  }, [parseStrategy, quoteMaterialPairs, quotePairs]);

  const specOptions = useMemo(() => {
    const base = (getField("width")?.options || getField("model")?.options || []).map((o) =>
      String(o)
    );
    const uniq = sortSpecOptions(currentProductType, Array.from(new Set(base))).slice(0, 200);
    if (uniq.length) return uniq;
    return sortSpecOptions(currentProductType, Array.from(pairMaps.specLabel.values())).slice(
      0,
      200
    );
  }, [currentProductType, getField, pairMaps.specLabel]);

  const thkOptionsRaw = useMemo(() => {
    const base = (getField("thickness")?.options || []).map((o) => String(o));
    const uniq = Array.from(new Set(base)).slice(0, 200);
    if (uniq.length) return uniq;
    return Array.from(pairMaps.thkLabel.values()).slice(0, 200);
  }, [getField, pairMaps.thkLabel]);

  const thkOptions = useMemo(() => {
    const selectedSpec = normalizeSpecForPairMatch(parseStrategy, qSpec);
    if (!selectedSpec) return thkOptionsRaw;
    const allowed = pairMaps.bySpec.get(selectedSpec);
    if (!allowed || allowed.size === 0) return [];

    const filtered = thkOptionsRaw.filter((o) => allowed.has(normalizeThicknessForPairMatch(o)));
    if (filtered.length) return filtered;

    return Array.from(allowed).map((k) => pairMaps.thkLabel.get(k) || k);
  }, [pairMaps.bySpec, pairMaps.thkLabel, parseStrategy, qSpec, thkOptionsRaw]);

  const specOptionsFiltered = useMemo(() => {
    const selectedThk = normalizeThicknessForPairMatch(qThk);
    if (!selectedThk) return specOptions;

    const allowed = pairMaps.byThk.get(selectedThk);
    if (!allowed || allowed.size === 0) return [];

    const filtered = specOptions.filter((o) =>
      allowed.has(normalizeSpecForPairMatch(parseStrategy, o))
    );
    if (filtered.length) return filtered;

    return Array.from(allowed).map((key) => pairMaps.specLabel.get(key) || key);
  }, [pairMaps.byThk, pairMaps.specLabel, parseStrategy, qThk, specOptions]);

  const matOptions = useMemo(() => {
    const base = (getField("material")?.options || []).map((o) => String(o));
    const uniq = Array.from(new Set(base)).slice(0, 200);
    const selectedSpec = normalizeSpecForPairMatch(parseStrategy, qSpec);
    if (!selectedSpec) return uniq;

    const allowed = pairMaps.matBySpec.get(selectedSpec);
    if (!allowed || allowed.size === 0) return [];

    const filtered = uniq.filter((o) => allowed.has(normalizeMat(o)));
    if (filtered.length) return filtered;

    return Array.from(allowed).map((key) => pairMaps.matLabel.get(key) || key);
  }, [getField, pairMaps.matBySpec, pairMaps.matLabel, parseStrategy, qSpec]);

  useEffect(() => {
    if (!qMat) return;
    if (matOptions.length === 0) {
      setQMat("");
      return;
    }
    const currentMat = normalizeMat(qMat);
    const exists = matOptions.some((option) => normalizeMat(option) === currentMat);
    if (!exists) setQMat("");
  }, [matOptions, qMat]);

  const filterOptions = useCallback((opts: string[], q: string) => {
    const qq = strOrEmpty(q);
    if (!qq) return opts.slice(0, 30);
    const low = qq.toLowerCase();
    const hit = opts.filter((x) => x.toLowerCase().includes(low));
    return hit.slice(0, 30);
  }, []);

  const mobileSuggest = useMemo(() => {
    if (!isMobile) return { spec: [] as string[], thk: [] as string[], mat: [] as string[] };
    return {
      spec: filterOptions(specOptionsFiltered, qSpec),
      thk: filterOptions(thkOptions, qThk),
      mat: filterOptions(matOptions, qMat),
    };
  }, [filterOptions, isMobile, matOptions, qMat, qSpec, qThk, specOptionsFiltered, thkOptions]);

  const closeSuggestSoon = useCallback(() => {
    window.setTimeout(() => setFocusKey(null), 120);
  }, []);

  // ✅ 地图传参：保证 number 且有限值，避免 fitView 拉爆
  const warehouseLat = useMemo(() => finiteNum(priceState.latitude), [priceState.latitude]);
  const warehouseLng = useMemo(() => finiteNum(priceState.longitude), [priceState.longitude]);

  return (
    <div className="bg-[#f8f9fa] min-h-screen font-sans">
      <div className="max-w-7xl mx-auto px-4 py-6 lg:py-8 relative">
        {/* ✅ 拆：面包屑 */}
        <ProductBreadcrumb productName={productEnglishName} />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 mb-10 items-stretch">
          {/* Left */}
          <ProductHeroGallery
            productName={productEnglishName}
            materialDisplay={materialDisplay}
            gallery={gallery}
            activeIndex={activeIndex}
            onChangeIndex={(i) => setActiveIndex(i)}
            mainImageThumb={product.main_image_thumb || null}
          />

          {/* Right ✅ 拆：右侧整块 */}
          <div className="lg:col-span-5 flex flex-col h-full">
            <ProductRightPanel
              productId={product.id}
              productName={productEnglishName}
              productType={currentProductType} // ✅ 新增：产品词典 code
              currentDate={currentDate}
              modelText={modelText}
              materialDisplay={materialDisplay}
              // ✅ 执行标准：展示用 code，跳转用 slug，tooltip 用 title
              standardText={
                (
                  product as ProductProps & {
                    standardTitle?: string;
                    standard?: string;
                    standardCodeRef?: string;
                  }
                )?.standardTitle ||
                (product as ProductProps & { standard?: string; standardCodeRef?: string })
                  ?.standard ||
                (product as ProductProps & { standardCodeRef?: string })?.standardCodeRef ||
                "GB/T 国标"
              }
              standardCode={
                (product as ProductProps & { standardCodeRef?: string; standard?: string })
                  ?.standardCodeRef ||
                (product as ProductProps & { standard?: string })?.standard ||
                null
              }
              standardSlug={
                (product as ProductProps & { standardSlug?: string })?.standardSlug || null
              }
              standardTitle={
                (product as ProductProps & { standardTitle?: string })?.standardTitle || null
              }
              materialText={materialDisplay || "Q235/Q355"}
              warehouseText={priceState.warehouseName || product.origin || "天津"}
              priceState={{
                loading: priceState.loading,
                taxIncluded: priceState.taxIncluded,
                net: priceState.net,
                updatedAt: priceState.updatedAt,
                unit: priceState.unit,
                warehouseName: priceState.warehouseName,
                latitude: priceState.latitude,
                longitude: priceState.longitude,
              }}
              priceTrend={priceTrend}
              canSeeNet={canSeeNet}
              netPrice={netPrice}
              isAuthed={isAuthed}
              onLoginClick={goLoginWithNext}
              warehouseLat={warehouseLat}
              warehouseLng={warehouseLng}
              userLat={userPos?.lat ?? null}
              userLng={userPos?.lng ?? null}
              onCallClick={() => {
                trackCall(product.id, product.name);
                setShowPhone(true);
              }}
              onWechatClick={() => {
                setShowQR(true);
                trackWechatOpen(product.id, product.name, product.spec || "");
              }}
              showPhone={showPhone}
              setShowPhone={setShowPhone}
              showQR={showQR}
              setShowQR={setShowQR}
              isMobile={isMobile}
            />
          </div>
        </div>

        {/* ✅ 规格查询：改为使用你已完成的 PriceQuerySection */}
        <PriceQuerySection
          show={showPriceQuery}
          quoteLoading={quoteLoading}
          total={total}
          rowsCount={rows.length}
          productType={currentProductType}
          parseStrategy={parseStrategy}
          qSpec={qSpec}
          setQSpec={setQSpec}
          qThk={qThk}
          setQThk={setQThk}
          qMat={qMat}
          setQMat={setQMat}
          isMobile={isMobile}
          focusKey={focusKey}
          setFocusKey={setFocusKey}
          closeSuggestSoon={closeSuggestSoon}
          specOptions={specOptionsFiltered}
          thkOptions={thkOptions}
          matOptions={matOptions}
          mobileSuggest={mobileSuggest}
          showTheoryWeight={showTheoryWeight}
          finalQText={buildFinalQ()}
          listLoading={listLoading}
          listErr={listErr}
          displayRows={displayRows}
          canSeeNet={canSeeNet}
          onSearch={() => {
            // ✅ 搜索：看板独立取价（最优到厂价），列表单独刷新
            setManualSpecOverride(false);
            const normalizedSpec = strOrEmpty(qSpec);
            const normalizedThk = parseStrategy === "STEEL_HASH_RANGE" ? "" : strOrEmpty(qThk);
            const normalizedMat = hasMaterialOptions ? normalizeMat(qMat) : "";
            if (hasMaterialOptions && normalizedMat !== qMat) {
              setQMat(normalizedMat);
            }
            if (parseStrategy === "STEEL_HASH_RANGE" && qThk) {
              setQThk("");
            }
            const boardQuery = buildBoardQueryFromInputs({
              parseStrategy,
              spec: normalizedSpec,
              thickness: normalizedThk,
            });
            const finalQ = buildQueryFromInputs({
              parseStrategy,
              spec: normalizedSpec,
              thickness: normalizedThk,
              material: normalizedMat,
            });
            void fetchBoardPrice({
              mode: "search",
              spec: boardQuery.spec,
              thickness: boardQuery.thickness,
              material: normalizedMat,
            });
            fetchList({ reset: true, nextPage: 1, forcedQ: finalQ || undefined });
          }}
          onClear={() => {
            // ✅ 清空：不回填输入框，卡片回到发布型号对应价格
            setClearNonce((n) => n + 1);
            clearQuery();
            setFocusKey(null);
            setSelectedSpec(null);
            setSelectedMaterial(null);
            setManualSpecOverride(false);

            // ✅ 清空后仍展示一页默认列表（不回填输入框）
            void fetchBoardPrice({ mode: "clear", material: "" });
            fetchList({ reset: true, nextPage: 1, forcedQ: "" });
          }}
          onLoadMore={() => fetchList({ reset: false, nextPage: page + 1 })}
          disableLoadMore={listLoading || (total > 0 ? rows.length >= total : false)}
          onRowClick={(row: UnifiedPriceRow) =>
            applyRowToCard(row, { mode: "manual", fillInputs: true })
          }
          onToggleFav={toggleFav}
          clearNonce={clearNonce}
        />

        <div className="mt-2 mb-3 rounded-2xl border border-gray-200 bg-white px-4 py-4 sm:px-5 sm:py-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-sm sm:text-base font-extrabold text-gray-900">Procurement Process</div>
              <div className="mt-2 hidden sm:block text-sm font-semibold text-gray-800">
                Save specs → Check updates → Confirm stock → Sign contract → Dispatch
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:hidden">
                {["① Save specs", "② Check updates", "③ Confirm stock", "④ Sign contract", "⑤ Dispatch"].map(
                  (step) => (
                    <span
                      key={step}
                      className="inline-flex items-center rounded-full border border-gray-200 bg-gray-50 px-3 py-1.5 text-[12px] font-semibold text-gray-700"
                    >
                      {step}
                    </span>
                  )
                )}
              </div>
              <div className="mt-1 text-xs text-gray-500">
                Steel prices may fluctuate daily. Contact our sales team to confirm.
              </div>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => router.push("/favorites")}
                className="inline-flex flex-1 sm:flex-none items-center justify-center rounded-full bg-gray-900 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-gray-800 transition"
              >
                Favorites
              </button>
              <button
                type="button"
                onClick={() => router.push("/contact")}
                className="inline-flex flex-1 sm:flex-none items-center justify-center rounded-full border border-gray-200 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-gray-800 hover:bg-gray-50 transition"
              >
                Contact Sales
              </button>
            </div>
          </div>
        </div>

        {/* bottom detail */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="w-full flex flex-col">
            {/* ✅ 拆：详情头部 */}
            <ProductDetailHeader />

            <div className="p-6 lg:p-8 overflow-y-auto custom-scrollbar flex-1 bg-white">
              <div className="prose prose-slate max-w-none text-gray-600 leading-relaxed text-sm">
                {product.description && product.description.trim().length > 0 ? (
                  <p className="whitespace-pre-line">{product.description}</p>
                ) : (
                  <DefaultDescription
                    product={product}
                    modelText={modelText}
                    materialDisplay={materialDisplay}
                  />
                )}

                <div className="mt-10 p-5 rounded-2xl border border-gray-100 bg-slate-50/40">
                  <h4 className="text-sm font-extrabold text-gray-900 mb-2">
                    {productEnglishName} — Reference Price (Real-time)
                  </h4>
                  <p className="text-xs text-gray-600 leading-6">
                    Prices shown on this page are <strong className="text-gray-900">tax-inclusive reference prices</strong>
                    (VAT 13% invoice incl. by default). Current product:
                    <span className="font-semibold text-gray-900"> {productEnglishName}</span>
                    , common spec <span className="font-semibold text-gray-900">{seoSpec}</span>
                    , material <span className="font-semibold text-gray-900">{seoMaterial}</span>
                    , warehouse/source <span className="font-semibold text-gray-900">{seoWarehouse}</span>
                    .
                    {seoOfferPrice ? (
                      <>
                        {" "}
                        Today&apos;s reference price:{" "}
                        <span className="font-extrabold text-red-600">
                          ¥{formatCNY(seoOfferPrice)}
                        </span>
                        /{priceState.unit || "ton"}, updated{" "}
                        <span className="font-mono text-gray-800">{seoUpdated || currentDate}</span>
                        .
                      </>
                    ) : (
                      <> Currently in &quot;inquiry by spec&quot; mode. Enter spec/thickness above to get a quick tax-incl. price.</>
                    )}
                    <br />
                    <span className="text-[11px] text-gray-500"></span>
                  </p>
                </div>

                <script
                  type="application/ld+json"
                  dangerouslySetInnerHTML={{ __html: JSON.stringify(seoJsonLd) }}
                />
              </div>
            </div>
          </div>
        </div>

        <PhoneSelectModal
          isOpen={showPhone}
          onClose={() => setShowPhone(false)}
          phones={phoneList}
          companyName={companyName}
        />

        <WechatQrModal isOpen={showQR} onClose={() => setShowQR(false)} urls={wechatQrUrls} />
      </div>
    </div>
  );
}
