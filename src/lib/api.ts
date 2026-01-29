// src/lib/api.ts
// ===========================================================
// ❤️ GangXinTong 收藏系统 API（Next.js 内置版）
// - 统一走 /api/favorites/*
// - ✅ 收藏最终方案：只存 key（UnifiedQuoteRow.key）
// ===========================================================

export interface FavoriteTogglePayload {
  productId: number; // 跳转详情用
  key: string; // ✅ 核心：唯一 key（必填）
  on?: boolean | null;

  // 下面三个可选：仅用于兼容旧调用点/调试展示
  specification?: string | null;
  thickness?: string | null;
  material?: string | null;
}

export interface FavoriteToggleResponse {
  ok: boolean;
  favorited?: boolean;
  msg?: string;
}

export interface FavoriteCheckResponse {
  ok: boolean;
  favorited: boolean;
}

export interface FavoriteListItem {
  id: number;
  productId: number;
  key: string; // ✅ 必有

  productName: string;
  specification: string;
  thickness: string | null;

  warehouseName?: string | null;

  taxPrice?: number | null;
  netPrice?: number | null;
  updateTime?: string | null;
  createdAt: string;
}

async function safeJson(res: Response) {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

// ===========================================================
// ❤️ 收藏 / 取消收藏（统一 toggle）
// POST /api/favorites/toggle
// body: { productId, key, specification?, thickness?, material? }
// resp: { ok, favorited, msg }
// ===========================================================
export async function toggleFavorite(payload: FavoriteTogglePayload): Promise<{
  ok: boolean;
  status: number;
  needLogin: boolean;
  favorited?: boolean;
  msg?: string;
}> {
  const res = await fetch("/api/favorites/toggle", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      productId: Number(payload.productId || 0),
      key: String(payload.key || "").trim(), // ✅ 只认 key
      on: typeof payload.on === "boolean" ? payload.on : undefined,
      specification: payload.specification ?? null, // 兼容
      thickness: payload.thickness ?? null, // 兼容
      material: payload.material ?? null, // 兼容
    }),
    cache: "no-store",
  });

  const json = (await safeJson(res)) as unknown;

  return {
    ok: !!(json as any)?.ok,
    status: res.status,
    needLogin: res.status === 401,
    favorited: typeof (json as any)?.favorited === "boolean" ? (json as any).favorited : undefined,
    msg: (json as any)?.msg,
  };
}

// ✅ 兼容你现有调用点：ProductClientView 里用的是 apiToggleFavorite
export async function apiToggleFavorite(payload: FavoriteTogglePayload) {
  const r = await toggleFavorite(payload);
  // 统一一下字段名（你前端通常只用 ok）
  return { ok: r.ok, favorited: r.favorited, msg: r.msg, needLogin: r.needLogin, status: r.status };
}

// ===========================================================
// ✅ 查询是否已收藏
// GET /api/favorites/check?key=...
// resp: { ok, favorited }
// ===========================================================
export async function checkFavorite(params: { key: string }): Promise<{
  ok: boolean;
  status: number;
  needLogin: boolean;
  favorited: boolean;
}> {
  const q = new URLSearchParams();
  q.set("key", String(params.key || "").trim());

  const res = await fetch(`/api/favorites/check?${q.toString()}`, {
    cache: "no-store",
    credentials: "include",
  });

  const json = (await safeJson(res)) as unknown;

  return {
    ok: !!(json as any)?.ok,
    status: res.status,
    needLogin: res.status === 401,
    favorited: !!(json as any)?.favorited,
  };
}

// ===========================================================
// 📌 收藏列表
// GET /api/favorites/list
// resp: { ok, data: [...] } 其中 data 字段一律 camelCase（对外）
// ===========================================================
export async function fetchFavoriteList(): Promise<{
  ok: boolean;
  status: number;
  needLogin: boolean;
  data: FavoriteListItem[];
}> {
  const res = await fetch("/api/favorites/list", {
    cache: "no-store",
    credentials: "include",
  });

  const json = (await safeJson(res)) as unknown;

  if (res.status === 401) {
    return { ok: false, status: 401, needLogin: true, data: [] };
  }

  const raw = Array.isArray((json as any)?.data) ? (json as any).data : [];

  const data: FavoriteListItem[] = raw.map((x: any) => ({
    id: Number(x.id),
    productId: Number(x.productId ?? x.product_id ?? 0),
    key: String(x.key ?? "").trim(), // ✅ 必须有

    productName: String(x.productName ?? x.product_name ?? ""),
    specification: String(x.specification ?? x.spec ?? ""),
    thickness: x.thickness ?? null,

    warehouseName: x.warehouseName ?? x.warehouse_name ?? null,

    taxPrice: x.taxPrice ?? x.tax_price ?? null,
    netPrice: x.netPrice ?? x.net_price ?? null,
    updateTime: x.updateTime ?? x.update_time ?? null,
    createdAt: String(x.createdAt ?? x.created_at ?? ""),
  }));

  return { ok: !!(json as any)?.ok, status: res.status, needLogin: false, data };
}

// ===========================================================
// 📌 兼容旧 PriceTable：fetchPrices（临时）
// ===========================================================
export async function fetchPrices(params?: { cat?: string; limit?: number }) {
  const q = new URLSearchParams();
  q.set("cat", (params as any).cat || "all");
  q.set("limit", String((params as any).limit ?? 60));

  const res = await fetch(`/api/home/snapshots?${q.toString()}`, {
    cache: "no-store",
  });

  const json = await res.json().catch(() => null);
  const items = ((json as any).items || (json as any).data || []) as unknown[];

  return {
    ok: !!(json as any).ok,
    status: res.status,
    data: items,
  };
}

// ===========================================================
// ✅ 公共 API：矩阵列表（关键：兼容后端返回 list/rows）
// - GET /api/public/matrix?code=...&q=...&page=...&pageSize=...
// - 你的前端 fetchList() 读 res.rows，所以这里必须保证 rows 一定存在
// ===========================================================
export async function apiPublicMatrixList(params: {
  productType: string;
  q?: string;
  page: number;
  pageSize: number;
}) {
  const qs = new URLSearchParams();

  // ✅ 兼容：后端有的用 code，有的用 productType
  const pt = String(params.productType || "").trim();
  qs.set("code", pt);
  qs.set("productType", pt);

  if (params.q) qs.set("q", String(params.q));
  qs.set("page", String(params.page || 1));
  qs.set("pageSize", String(params.pageSize || 20));

  const res = await fetch(`/api/public/matrix?${qs.toString()}`, {
    cache: "no-store",
  });

  const json = (await safeJson(res)) as unknown;

  // ✅ 核心：兼容字段名（你后端现在是 list；有些版本是 rows）
  const rawRows = ((json as any).rows ??
    (json as any).list ??
    (json as any).data ??
    []) as unknown[];

  return {
    ok: !!(json as any).ok,
    status: res.status,
    error: (json as any).error || (json as any).message || (res.ok ? null : "请求失败"),
    total: Number((json as any).total ?? 0),
    rows: Array.isArray(rawRows) ? rawRows : [],
  };
}

// ===========================================================
// ✅ 公共 API：询价选项（宽/厚/材质/型号）
// - GET /api/public/quote-options?code=...
// ===========================================================
export async function apiPublicQuoteOptions(params: { code: string }) {
  const qs = new URLSearchParams();
  qs.set("code", String(params.code || "").trim());

  const res = await fetch(`/api/public/quote-options?${qs.toString()}`, {
    cache: "no-store",
  });

  const json = (await safeJson(res)) as unknown;

  return {
    ok: !!(json as any).ok,
    status: res.status,
    message: (json as any).message || null,
    code: (json as any).code || params.code,
    label: (json as any).label || null,
    fields: Array.isArray((json as any).fields) ? (json as any).fields : [],
  };
}

// ===========================================================
// ✅ 公共 API：详情页“最佳报价”
// - GET /api/public/product-price?productType=...&spec=...&thickness=...&material=...&canSeeNet=...
// - 如果你详情页在用这个接口，也可以复用
// ===========================================================
export async function apiPublicProductPrice(params: {
  productType: string;
  spec?: string | null;
  thickness?: string | null;
  material?: string | null;
  canSeeNet?: boolean;
  debug?: boolean;
}) {
  const qs = new URLSearchParams();
  qs.set("productType", String(params.productType || "").trim());
  if (params.spec) qs.set("spec", String(params.spec).trim());
  if (params.thickness) qs.set("thickness", String(params.thickness).trim());
  if (params.material) qs.set("material", String(params.material).trim());
  if (params.canSeeNet) qs.set("canSeeNet", "1");
  if (params.debug) qs.set("debug", "1");

  const res = await fetch(`/api/public/product-price?${qs.toString()}`, {
    cache: "no-store",
  });

  const json = (await safeJson(res)) as unknown;

  return {
    ok: !!(json as any).ok,
    status: res.status,
    error: (json as any).error || (json as any).message || null,
    unit: (json as any).unit || "吨",
    updatedAt: (json as any).updatedAt ?? null,
    priceTaxIncluded: (json as any).priceTaxIncluded ?? null,
    priceNet: (json as any).priceNet ?? null,
    data: (json as any).data ?? null,
    debug: (json as any).debug,
  };
}
