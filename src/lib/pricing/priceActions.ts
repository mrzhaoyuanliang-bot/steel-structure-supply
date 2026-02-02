// src/lib/pricing/priceActions.ts
"use server";

import { PRODUCT_CATALOG } from "@/lib/productCatalog";
import { getSmartRecommendation } from "./priceEngine.server";
import type { SearchResult } from "./priceEngine.server";
import { readUnifiedSnapshotRows } from "@/lib/pricing/snapshotReader";
import { cookies } from "next/headers";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";

type MatrixSortKey =
  | "recommended" // 预留：未来按“到货价/距离/综合分”排序
  | "priceTax" // 含税价
  | "priceNet" // 不含税价
  | "updatedAt" // 更新时间
  | "warehouse" // 仓库
  | "spec"; // 规格

type SortDir = "asc" | "desc";

export type GetProductMatrixArgs = {
  code: string;

  // 🔎 搜索（规格/仓库/材质）
  q?: string;

  // 排序
  sort?: MatrixSortKey;
  dir?: SortDir;

  // 分页
  page?: number; // 1-based
  pageSize?: number;

  // 读取上限（服务端最多读多少行出来做筛选/排序；防止极端大表）
  takeFinal?: number;

  // ✅ 预留：未来做“推荐排序”时使用
  userLat?: number;
  userLng?: number;
};

function safeLower(v: unknown) {
  return String(v ?? "")
    .trim()
    .toLowerCase();
}
function safeStr(v: unknown) {
  return String(v ?? "").trim();
}

function clampInt(n: unknown, fallback: number, min: number, max: number) {
  const x = Number(n);
  if (!Number.isFinite(x)) return fallback;
  const i = Math.floor(x);
  return Math.max(min, Math.min(max, i));
}

function toDateMs(value: unknown) {
  if (value instanceof Date) return value.getTime();
  if (typeof value === "string" || typeof value === "number") {
    const ms = new Date(value).getTime();
    return Number.isFinite(ms) ? ms : 0;
  }
  return 0;
}

function cmpStr(a: unknown, b: unknown) {
  const sa = safeStr(a);
  const sb = safeStr(b);
  return sa.localeCompare(sb, "zh-Hans-CN");
}

function cmpNum(a: unknown, b: unknown) {
  const na = Number(a);
  const nb = Number(b);
  const fa = Number.isFinite(na);
  const fb = Number.isFinite(nb);
  if (!fa && !fb) return 0;
  if (!fa) return 1;
  if (!fb) return -1;
  return na - nb;
}

/**
 * ✅ 统一鉴权（和 /api/public/quotes 对齐）
 * - 优先用 getUserFromRequest（新登录系统）
 * - 兼容兜底：老 cookie gxt_user
 */
async function getCanSeeNet(): Promise<boolean> {
  try {
    const u = await getUserFromRequest();
    const userId =
      u && typeof u === "object" ? (u as Record<string, unknown>).id : undefined;
    if (userId) return true;
  } catch {
    // ignore
  }
  try {
    const cookieStore = await cookies();
    return !!cookieStore.get("gxt_user")?.value;
  } catch {
    return false;
  }
}

/* ============================================================
   1️⃣ 智能推荐 Action (用于搜索/详情页)
   ============================================================ */
export async function getSmartRecommendationAction(
  product: string,
  spec: string,
  lat?: number,
  lng?: number
) {
  try {
    if (!product || !spec) throw new Error("品种和规格不能为空");
    const data = await getSmartRecommendation(product, spec, lat, lng);
    return { success: true, data: data as SearchResult[] };
  } catch (err: unknown) {
    console.error("[Action Error]:", err);
    return {
      success: false,
      error: err instanceof Error ? err.message : "获取推荐价格失败",
    };
  }
}

/* ============================================================
   2️⃣ 规格矩阵 Action（✅ 服务端搜索/排序/分页，只回传一页）
   - 解决 prices 页面“全量拉 3000 行 → 前端全量渲染卡慢”
   - 备注：读取仍来自 unifiedSnapshot/snapshotReader；这里控制“返回给前端”的体量
   ============================================================ */

// ✅ 兼容旧调用：getProductMatrixAction("strip_hot")
export async function getProductMatrixAction(productCode: string): Promise<{
  success: boolean;
  data?: unknown[];
  total?: number;
  page?: number;
  pageSize?: number;
  error?: string;
}>;

// ✅ 新调用：getProductMatrixAction({ code, q, sort, dir, page, pageSize })
export async function getProductMatrixAction(args: GetProductMatrixArgs): Promise<{
  success: boolean;
  data?: unknown[];
  total?: number;
  page?: number;
  pageSize?: number;
  error?: string;
}>;

export async function getProductMatrixAction(input: unknown) {
  try {
    const args: GetProductMatrixArgs =
      typeof input === "string"
        ? { code: input }
        : ({ ...(input && typeof input === "object" ? (input as Record<string, unknown>) : {}) } as GetProductMatrixArgs);

    const code = safeStr(args.code);
    if (!code) throw new Error("产品代码无效");

    const productInfo = PRODUCT_CATALOG.find((p) => p.code === code);
    if (!productInfo) throw new Error("产品代码无效");

    // ✅ 分页参数
    const pageSize = clampInt(args.pageSize, 60, 10, 200);
    const page = clampInt(args.page, 1, 1, 9999);

    // ✅ 搜索词
    const q = safeLower(args.q);
    const hasQuery = !!q;

    // ✅ 排序参数
    const sort: MatrixSortKey = (args.sort || "priceTax") as MatrixSortKey;
    const dir: SortDir = (args.dir || "asc") as SortDir;
    const dirMul = dir === "desc" ? -1 : 1;

    // ✅ 读取上限（只在服务端做筛选/排序；避免极端超大数据拖垮）
    const takeFinal = clampInt(args.takeFinal, hasQuery ? 8000 : 4000, 200, 20000);

    // ✅ 登录态：和全站统一（避免“已登录但看不到不含税”）
    const canSeeNet = await getCanSeeNet();

    /**
     * ✅ 关键修复：不要再 takeRaw: 60
     * - 这会导致“型号/仓库/厂家不全”（尤其基础价类）
     * - 这里按使用场景做一个折中：无搜索取中等量，有搜索尽量多取
     */
    const takeRaw = clampInt(args.takeFinal, hasQuery ? 20000 : 6000, 200, 50000);

    const rows = await readUnifiedSnapshotRows(code, {
      takeRaw,
      takeFinal,
      dropInvalidPrice: true,
      // ✅ 关键：让 snapshotReader 在“可看不含税”时不要抹掉 priceNet
      canSeeNet,
    } as unknown);

    if (!Array.isArray(rows) || rows.length === 0) {
      return { success: true, data: [], total: 0, page, pageSize };
    }

    // ✅ 服务端过滤：规格 / 仓库 / 材质
    let filtered = rows as unknown[];
    if (hasQuery) {
      filtered = filtered.filter((r) => {
        const record =
          r && typeof r === "object" ? (r as Record<string, unknown>) : {};
        const spec = safeLower(record.spec);
        const wh = safeLower(record.warehouseName || record.factory);
        const mat = safeLower(record.material);
        const t = safeLower(record.thickness);
        return spec.includes(q) || wh.includes(q) || mat.includes(q) || t.includes(q);
      });
    }

    // ✅ 服务端排序（重要：前端不要再全量 sort）
    filtered.sort((a: unknown, b: unknown) => {
      // 预留：recommended（未来接入到货价/距离/综合分）
      if (sort === "recommended") {
        const aRec = a && typeof a === "object" ? (a as Record<string, unknown>) : {};
        const bRec = b && typeof b === "object" ? (b as Record<string, unknown>) : {};
        const c = cmpNum(aRec.priceTax, bRec.priceTax);
        return c * dirMul;
      }

      if (sort === "priceTax") {
        const aRec = a && typeof a === "object" ? (a as Record<string, unknown>) : {};
        const bRec = b && typeof b === "object" ? (b as Record<string, unknown>) : {};
        const c = cmpNum(aRec.priceTax, bRec.priceTax);
        return c * dirMul;
      }

      if (sort === "priceNet") {
        const aRec = a && typeof a === "object" ? (a as Record<string, unknown>) : {};
        const bRec = b && typeof b === "object" ? (b as Record<string, unknown>) : {};
        const c = cmpNum(aRec.priceNet, bRec.priceNet);
        return c * dirMul;
      }

      if (sort === "updatedAt") {
        const aRec = a && typeof a === "object" ? (a as Record<string, unknown>) : {};
        const bRec = b && typeof b === "object" ? (b as Record<string, unknown>) : {};
        const ta = toDateMs(aRec.updatedAt);
        const tb = toDateMs(bRec.updatedAt);
        const c = cmpNum(ta, tb);
        return c * dirMul;
      }

      if (sort === "warehouse") {
        const aRec = a && typeof a === "object" ? (a as Record<string, unknown>) : {};
        const bRec = b && typeof b === "object" ? (b as Record<string, unknown>) : {};
        const c = cmpStr(
          aRec.warehouseName || aRec.factory,
          bRec.warehouseName || bRec.factory
        );
        return c * dirMul;
      }

      if (sort === "spec") {
        const aRec = a && typeof a === "object" ? (a as Record<string, unknown>) : {};
        const bRec = b && typeof b === "object" ? (b as Record<string, unknown>) : {};
        const c = cmpStr(aRec.spec, bRec.spec);
        return c * dirMul;
      }

      // default
      const aRec = a && typeof a === "object" ? (a as Record<string, unknown>) : {};
      const bRec = b && typeof b === "object" ? (b as Record<string, unknown>) : {};
      const c = cmpNum(aRec.priceTax, bRec.priceTax);
      return c * dirMul;
    });

    const total = filtered.length;

    // ✅ 分页切片
    const start = (page - 1) * pageSize;
    const end = start + pageSize;
    const paged = filtered.slice(start, end);

    // ✅ 防御性净化输出：未登录不返回 priceNet
    const data = paged.map((r) => {
      if (canSeeNet) return r;
      return { ...(r as Record<string, unknown>), priceNet: null, deliveredNet: null };
    });

    return { success: true, data, total, page, pageSize };
  } catch (err: unknown) {
    console.error("[Matrix Action Error]:", err);
    return {
      success: false,
      error: err instanceof Error ? err.message : "加载规格矩阵失败",
    };
  }
}

/**
 * 记忆保存（保留）
 */
export async function saveAiMemoryAction(content: string) {
  try {
    void content;
    return { success: true };
  } catch (err) {
    console.error("[saveAiMemoryAction Error]:", err);
    return { success: false };
  }
}
