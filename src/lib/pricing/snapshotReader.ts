// /Users/zhaoyuanliang/www/gangxintong-frontend-server-2026-01-18 5/src/lib/pricing/snapshotReader.ts
// ✅ 统一读取“已计算快照/矩阵”，并提供统一的“最佳报价”选择器
// - Base：prisma.productbaseprice（specJson）
// - Pipe：prisma.pipeSnapshot（snapshotJson）
// - Steel：prisma.steelSnapshot（snapshotJson）
//
// ✅ 关键修复（为了解决“只显示最低价/推荐仓库，另一个仓库不显示”）：
// - 以前：readUnifiedSnapshotRows 最后用 uniqByKey(rows) 去重
//   但你的 UnifiedQuoteRow.key 是“不含仓库维度”的（为了收藏：同型号只收藏一条）
//   所以“天钢/大邱庄”同规格会被去重掉，只剩一条（通常就是你看到的最低价那条）
// - 现在：新增 opt.includeWarehouseVariants
//   - false（默认）：仍按 key 去重（✅ 收藏 / 首页快照用）
//   - true：按“key+仓库”去重（✅ 报价列表/比价器用：同规格显示全部仓库）
//
// ✅ 最小改法（本次新增）：来源维度（厂家来源/未来供应商入口）
// - 新增 opt.includeSourceVariants
//   - false（默认）：不强制展开来源（保持旧逻辑）
//   - true：展示去重包含“仓库+来源”，同规格同仓库不同厂家来源也能同时出现
//
// ⚠️ 注意：收藏链路现在允许 key 带 W（仓库维度），因此 readFavoriteRowsByKeys 会展开仓库

import { parseBusinessDate } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import { PRODUCT_CATALOG, BASE_PRICE_PRODUCTS, isBasePriceProduct } from "@/lib/productCatalog";
import {
  normalizeBaseMatrixRows,
  normalizePipeSnapshotRows,
  normalizeSteelSnapshotRows,
  buildRowKey,
  uniqByKey,
  uniqByKeyWithWarehouse,
  uniqByKeyWithWarehouseAndSource, // ✅ 新增：报价列表用（同规格显示全部仓库+来源）
  splitUnifiedKey,
  type UnifiedQuoteRow,
} from "@/lib/pricing/unifiedSnapshot";
import { calculateDistance, estimateFreightPerTon } from "@/lib/logistics";
import { filterPublishedSnapshots } from "@/lib/pricing/publishState";

export type ReadUnifiedSnapshotOptions = {
  takeRaw?: number;
  takeFinal?: number;
  dropInvalidPrice?: boolean;

  /**
   * ✅ 是否保留“同规格多仓库”的变体
   * - false：按 row.key 去重（收藏/首页）
   * - true ：按 key+warehouse 去重（报价列表/比价器）
   */
  includeWarehouseVariants?: boolean;

  /**
   * ✅ 是否保留“同规格多来源(厂家)”的变体（通常与 includeWarehouseVariants 一起用）
   * - false：不展开来源（默认）
   * - true ：展示去重包含 仓库+来源（同规格同仓库多厂家不会互相覆盖）
   */
  includeSourceVariants?: boolean;

  // ✅ 兼容外部调用（有的地方会传 canSeeNet），这里收下但不在本文件强制抹网价
  canSeeNet?: boolean;
};

const DEFAULT_OPT: Required<Omit<ReadUnifiedSnapshotOptions, "canSeeNet">> = {
  takeRaw: 50,
  takeFinal: 3000,
  dropInvalidPrice: true,
  includeWarehouseVariants: false,
  includeSourceVariants: false,
};

type LooseRecord = Record<string, unknown>;

const asRecord = (value: unknown): LooseRecord | null =>
  value && typeof value === "object" ? (value as LooseRecord) : null;

function toNum(v: unknown): number | null {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function normSourcePart(v: unknown): string {
  return String(v ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[()（）【】\[\]{}]/g, "")
    .replace(/[·•]/g, "")
    .replace(/[-_]/g, "");
}

function keepLatestSnapshotsBySource<T extends LooseRecord>(
  rows: T[],
  options?: {
    productTypeField?: string;
    factoryField?: string;
    warehouseField?: string;
  }
) {
  const productTypeField = options?.productTypeField || "productType";
  const factoryField = options?.factoryField || "factory";
  const warehouseField = options?.warehouseField || "warehouseName";

  const seen = new Set<string>();
  const out: T[] = [];

  for (const row of rows) {
    const record = asRecord(row) || {};
    const dedupKey = [
      normSourcePart(record[productTypeField]),
      normSourcePart(record[factoryField]),
      normSourcePart(record[warehouseField]),
    ].join("|");

    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);
    out.push(row);
  }

  return out;
}

function sortByThicknessDesc(rows: UnifiedQuoteRow[]) {
  // ✅ 让“大厚度”优先，确保 2.5/3.0 不会被首页 takePerCode 截掉
  rows.sort((a: unknown, b: unknown) => {
    const ta = toNum((a as UnifiedQuoteRow).thickness) ?? -1;
    const tb = toNum((b as UnifiedQuoteRow).thickness) ?? -1;
    if (ta !== tb) return tb - ta;

    const wa = toNum((a as UnifiedQuoteRow).width) ?? 9e15;
    const wb = toNum((b as UnifiedQuoteRow).width) ?? 9e15;
    if (wa !== wb) return wa - wb;

    const pa = toNum((a as UnifiedQuoteRow).priceTax) ?? 9e15;
    const pb = toNum((b as UnifiedQuoteRow).priceTax) ?? 9e15;
    return pa - pb;
  });
  return rows;
}

/** ✅ 最终去重：根据 includeWarehouseVariants/includeSourceVariants 决定 */
function finalizeRows(
  rows: UnifiedQuoteRow[],
  o: Required<Omit<ReadUnifiedSnapshotOptions, "canSeeNet">>
) {
  // ⚠️ 必须先按“快照原始顺序(最新在前)”去重，再做展示排序：
  // 若先排序再去重，会把旧快照低价行错误保留下来（型钢会出现全表同价/历史价穿透）
  let deduped: UnifiedQuoteRow[];

  // ✅ 展示：同规格多仓库 + 多来源
  if (o.includeWarehouseVariants && o.includeSourceVariants) {
    deduped = uniqByKeyWithWarehouseAndSource(rows);
  } else if (o.includeWarehouseVariants) {
    // ✅ 展示：同规格多仓库
    deduped = uniqByKeyWithWarehouse(rows);
  } else {
    // ✅ 默认：收藏/首页仍然用 key 去重
    deduped = uniqByKey(rows);
  }

  // 去重后再排，兼顾展示稳定性与“截断时优先保留大厚度”
  sortByThicknessDesc(deduped);

  return typeof o.takeFinal === "number" ? deduped.slice(0, Math.max(0, o.takeFinal)) : deduped;
}

export async function readUnifiedSnapshotRows(
  productCode: string,
  opt?: ReadUnifiedSnapshotOptions
): Promise<UnifiedQuoteRow[]> {
  const o = { ...DEFAULT_OPT, ...(opt || {}) };

  const info = PRODUCT_CATALOG.find((p) => p.code === productCode);
  if (!info) return [];

  const category = info.category;
  // ✅ Base：带钢 / 板卷 / 基础价格白名单（含 c_steel / z_steel）
  const isBaseSource =
    category === "带钢" ||
    category === "板卷" ||
    isBasePriceProduct(productCode) ||
    (BASE_PRICE_PRODUCTS || []).some((p: unknown) => {
      const rec = asRecord(p);
      return String(rec?.code || "").trim() === productCode;
    });

  if (isBaseSource) {
    const list = await prisma.productbaseprice.findMany({
      where: { productType: productCode },
      orderBy: { updatedAt: "desc" },
      take: o.takeRaw,
      select: {
        id: true,
        factory: true,
        warehouseName: true,
        latitude: true,
        longitude: true,
        updatedAt: true,
        specJson: true,

        // ✅ 新增：来源字段（你将在 product_base_price 表里补齐）
        sourceType: true,
        sourceKey: true,
        sourceName: true,
      },
    });

    const rows = list.flatMap((r) =>
      normalizeBaseMatrixRows(productCode, r as unknown, { dropInvalidPrice: o.dropInvalidPrice })
    );

    return finalizeRows(rows, o);
  }

  // ✅ Pipe
  if (category === "管材") {
    const rawSnapsAll = await prisma.pipeSnapshot.findMany({
      where: { productType: productCode },
      orderBy: { createdAt: "desc" },
      take: o.takeRaw,
      select: {
        factory: true,
        warehouseName: true,
        latitude: true,
        longitude: true,
        createdAt: true,
        snapshotJson: true,
      },
    });
    const rawSnaps = await filterPublishedSnapshots(productCode, rawSnapsAll);

    // ✅ 同厂家/仓库的新价格表整表替换旧价格表：历史快照不再参与前台合并
    const snaps = keepLatestSnapshotsBySource(rawSnaps);

    const rows = snaps.flatMap((s) =>
      normalizePipeSnapshotRows(productCode, s as unknown, { dropInvalidPrice: o.dropInvalidPrice })
    );

    return finalizeRows(rows, o);
  }

  // ✅ Steel
  if (category === "型钢") {
    const rawSnapsAll = await prisma.steelSnapshot.findMany({
      where: { profileType: productCode },
      orderBy: { createdAt: "desc" },
      take: o.takeRaw,
      select: {
        factory: true,
        warehouseName: true,
        latitude: true,
        longitude: true,
        createdAt: true,
        snapshotJson: true,
      },
    });
    const rawSnaps = await filterPublishedSnapshots(productCode, rawSnapsAll);

    // ✅ 型钢同样按“最新价格表整表替换旧表”处理
    const snaps = keepLatestSnapshotsBySource(rawSnaps, { productTypeField: "profileType" });

    const rows = snaps.flatMap((s) =>
      normalizeSteelSnapshotRows(productCode, s as unknown, {
        dropInvalidPrice: o.dropInvalidPrice,
      })
    );

    return finalizeRows(rows, o);
  }

  return [];
}

/* =======================================================================
   ✅ 首页快照专用：一次性把 BASE_PRICE_PRODUCTS 需要展示的行聚合出来
   ======================================================================= */

export type ReadHomeSnapshotOptions = {
  takePerCode?: number;
  takeFinal?: number;
  dropInvalidPrice?: boolean;
};

const HOME_DEFAULT: Required<ReadHomeSnapshotOptions> = {
  takePerCode: 200,
  takeFinal: 120,
  dropInvalidPrice: true,
};

export async function readHomeSnapshotRows(
  opt?: ReadHomeSnapshotOptions
): Promise<UnifiedQuoteRow[]> {
  const o = { ...HOME_DEFAULT, ...(opt || {}) };

  const codes = (BASE_PRICE_PRODUCTS || [])
    .map((p: unknown) => {
      const rec = asRecord(p);
      return String(rec?.code || "").trim();
    })
    .filter(Boolean);

  const chunks = await Promise.all(
    codes.map(async (code) => {
      try {
        // ✅ 首页：仍然不需要“同规格多仓库/多来源”全展开（保持代表价/最优价口径）
        const rows = await readUnifiedSnapshotRows(code, {
          takeRaw: 50,
          takeFinal: o.takePerCode,
          dropInvalidPrice: o.dropInvalidPrice,
          includeWarehouseVariants: false,
          includeSourceVariants: false,
        });

        return sortByThicknessDesc(rows);
      } catch {
        return [];
      }
    })
  );

  // ✅ 全部品类聚合后，再按 key 去重并截断总量
  return uniqByKey(chunks.flat(), o.takeFinal);
}

/* =======================================================================
   ✅ 收藏专用：按 key 批量回查快照行（最新价格）
   ======================================================================= */

export type ReadFavoriteRowsOptions = {
  takeRaw?: number;
  takeFinal?: number;
  dropInvalidPrice?: boolean;
};

const FAV_DEFAULT: Required<ReadFavoriteRowsOptions> = {
  takeRaw: 80,
  takeFinal: 5000,
  dropInvalidPrice: true,
};

export async function readFavoriteRowsByKeys(
  keys: string[],
  opt?: ReadFavoriteRowsOptions
): Promise<Map<string, UnifiedQuoteRow>> {
  const o = { ...FAV_DEFAULT, ...(opt || {}) };
  const list = (keys || []).map((x) => String(x || "").trim()).filter(Boolean);
  if (!list.length) return new Map();

  // 1) keys 按 productType 分组（splitUnifiedKey 可能抛异常，必须兜底）
  const byCode = new Map<string, string[]>();
  for (const k of list) {
    let meta: unknown = null;
    try {
      meta = splitUnifiedKey(k);
    } catch {
      meta = null;
    }
    const metaRecord = asRecord(meta);
    const code = String(metaRecord?.productType || "").trim();
    if (!code) continue;
    if (!byCode.has(code)) byCode.set(code, []);
    byCode.get(code)!.push(k);
  }

  // 2) 每个 code 拉一批最新行，再按 key 命中
  const out = new Map<string, UnifiedQuoteRow>();

  await Promise.all(
    Array.from(byCode.entries()).map(async ([code, ks]) => {
      // ✅ 收藏：需要保留仓库维度（key 可能含 W）
      const rows = await readUnifiedSnapshotRows(code, {
        takeRaw: o.takeRaw,
        takeFinal: o.takeFinal,
        dropInvalidPrice: o.dropInvalidPrice,
        includeWarehouseVariants: true,
        includeSourceVariants: false,
      });

      const byExact = new Map<string, UnifiedQuoteRow>();
      const byBase = new Map<string, UnifiedQuoteRow>();

      const pickBest = (a: UnifiedQuoteRow | undefined, b: UnifiedQuoteRow) => {
        if (!a) return b;
        const aTax = toNum(a.priceTax) ?? 9e15;
        const bTax = toNum(b.priceTax) ?? 9e15;
        if (aTax !== bTax) return aTax <= bTax ? a : b;

        const aTime = parseBusinessDate(a.updatedAt)?.getTime() || 0;
        const bTime = parseBusinessDate(b.updatedAt)?.getTime() || 0;
        if (aTime !== bTime) return aTime >= bTime ? a : b;
        return a;
      };

      for (const r of rows) {
        const key = String(r.key || "").trim();
        if (key) byExact.set(key, r);

        const meta = splitUnifiedKey(key);
        const baseKey = buildRowKey({
          productType: meta.productType,
          spec: meta.spec,
          thickness: meta.thickness ?? null,
          material: meta.material ?? null,
        });
        const cur = byBase.get(baseKey);
        byBase.set(baseKey, pickBest(cur, r));
      }

      for (const k of ks) {
        const exact = byExact.get(k);
        if (exact) {
          out.set(k, exact);
          continue;
        }

        const meta = splitUnifiedKey(k);
        const metaRecord = asRecord(meta);
        const hasWarehouse = !!metaRecord?.warehouseName;
        if (hasWarehouse) continue;

        const baseKey = buildRowKey({
          productType: meta.productType,
          spec: meta.spec,
          thickness: meta.thickness ?? null,
          material: meta.material ?? null,
        });
        const rec = byBase.get(baseKey);
        if (rec) out.set(k, rec);
      }
    })
  );

  return out;
}

/* =======================================================================
   ✅ 收藏页/批量查价：返回轻量 map（给 /api/public/quotes POST 用）
   ======================================================================= */

export type BestQuoteLite = {
  key: string;

  warehouseName: string | null;
  factory: string | null;

  // ✅ 新增（轻量透传）：来源字段（前端可按“厂家来源”展示）
  sourceType?: string | null;
  sourceKey?: string | null;
  sourceName?: string | null;

  spec: string | null;
  thickness: number | null;
  width: number | null;
  material: string | null;
  pack?: string | null;

  priceTax: number | null;
  priceNet: number | null;

  weight: number | null;
  weightPerMeter: number | null;
  weightPerPiece: number | null;
  pieceLengthM: number | null;

  inventory: string | null;
  remark: string | null;

  updatedAt: string | null;

  latitude: number | null;
  longitude: number | null;

  distanceKm: number | null;
  freightPerTon: number | null;
  deliveredTaxIncluded: number | null;
  deliveredNet: number | null;

  sourceTable?: "base" | "pipe" | "profile" | null;
};

function pickNum(obj: unknown, keys: string[]): number | null {
  const rec = asRecord(obj) || {};
  for (const k of keys) {
    const n = toNum(rec[k]);
    if (n != null) return n;
  }
  return null;
}

function pickStr(obj: unknown, keys: string[]): string | null {
  const rec = asRecord(obj) || {};
  for (const k of keys) {
    const v = rec[k];
    if (v === null || v === undefined) continue;
    const s = String(v).trim();
    if (s) return s;
  }
  return null;
}

export async function getBestQuoteMapByKeys(
  keys: string[],
  opt?: { canSeeNet: boolean; userLat?: number | null; userLng?: number | null }
): Promise<Record<string, BestQuoteLite>> {
  const canSeeNet = !!opt?.canSeeNet;
  const userLat = opt?.userLat ?? null;
  const userLng = opt?.userLng ?? null;

  const m = await readFavoriteRowsByKeys(keys, {
    takeRaw: 80,
    takeFinal: 5000,
    dropInvalidPrice: true,
  });

  const out: Record<string, BestQuoteLite> = {};

  for (const [k, r] of m.entries()) {
    const rr = r as UnifiedQuoteRow;

    const hasGeo =
      rr.latitude != null && rr.longitude != null && userLat != null && userLng != null;

    const distanceKm =
      hasGeo && rr.latitude != null && rr.longitude != null
        ? calculateDistance(userLat, userLng, rr.latitude, rr.longitude)
        : null;

    const freightPerTon =
      distanceKm != null && Number.isFinite(distanceKm) && distanceKm > 0
        ? estimateFreightPerTon(distanceKm)
        : null;

    const priceTax = toNum(rr.priceTax);
    const priceNet = canSeeNet ? toNum(rr.priceNet) : null;

    const deliveredTaxIncluded =
      freightPerTon != null && priceTax != null ? priceTax + freightPerTon : null;

    const deliveredNet =
      freightPerTon != null && priceNet != null ? priceNet + freightPerTon : null;

    const weight = pickNum(rr, ["weight", "meterWeight", "kgPerMeter", "kg_per_meter"]);
    const weightPerMeter = pickNum(rr, ["weightPerMeter", "weight_per_meter", "wpm"]);
    const weightPerPiece = pickNum(rr, [
      "weightPerPiece",
      "weight_per_piece",
      "pieceWeight",
      "piece_weight",
    ]);
    const pieceLengthM = pickNum(rr, [
      "pieceLengthM",
      "piece_length_m",
      "lengthM",
      "length_m",
      "pieceLength",
    ]);

    out[k] = {
      key: k,

      warehouseName: rr.warehouseName || rr.factory || null,
      factory: rr.factory || null,

      // ✅ 透传来源字段
      sourceType: pickStr(rr, ["sourceType"]) ?? null,
      sourceKey: pickStr(rr, ["sourceKey"]) ?? null,
      sourceName: pickStr(rr, ["sourceName"]) ?? null,

      spec: rr.spec,
      thickness: rr.thickness != null ? Number(rr.thickness) : null,
      width: pickNum(rr, ["width"]) ?? null,
      material: rr.material,
      pack: pickStr(rr, ["pack", "package", "bundle", "packText"]) ?? null,

      priceTax,
      priceNet,

      weight,
      weightPerMeter,
      weightPerPiece,
      pieceLengthM,

      inventory: pickStr(rr, ["inventory", "stock", "hasStock", "available"]) ?? null,
      remark: pickStr(rr, ["remark", "note", "memo"]) ?? null,

      updatedAt: rr.updatedAt ? String(rr.updatedAt) : null,

      latitude: rr.latitude != null ? Number(rr.latitude) : null,
      longitude: rr.longitude != null ? Number(rr.longitude) : null,

      distanceKm: distanceKm != null && Number.isFinite(distanceKm) ? distanceKm : null,
      freightPerTon,
      deliveredTaxIncluded,
      deliveredNet,

      sourceTable: pickStr(rr, ["sourceTable"]) as BestQuoteLite["sourceTable"],
    };
  }

  return out;
}

/* =======================================================================
   ✅ public/product-price/route.ts 用：单条“最佳报价”选择器（✅ 严格版：不要兜底）
   ======================================================================= */

export async function getBestUnifiedQuote(params: {
  productType: string;
  spec?: string | null;
  thickness?: number | string | null;
  material?: string | null;

  userLat?: number | null;
  userLng?: number | null;

  canSeeNet?: boolean;
}): Promise<{ ok: boolean; data?: BestQuoteLite; error?: string }> {
  try {
    const productType = String(params.productType || "").trim();
    if (!productType) return { ok: false, error: "缺少 productType" };

    const wantSpecRaw = String(params.spec || "").trim();
    if (!wantSpecRaw) return { ok: false, error: "一单一议" };

    const wantMat = String(params.material || "").trim();
    const wantThk =
      params.thickness === null || params.thickness === undefined || params.thickness === ""
        ? null
        : Number(params.thickness);

    const canSeeNet = !!params.canSeeNet;
    const userLat = params.userLat ?? null;
    const userLng = params.userLng ?? null;

    const normSpec = (s: string) =>
      String(s || "")
        .trim()
        .replace(/[×xX]/g, "*")
        .replace(/\s+/g, "");

    const wantSpec = normSpec(wantSpecRaw);

    // ✅ 这里必须拿“同规格多仓库 + 多来源”全集，否则可能把更优来源/仓库去重掉
    const rows = await readUnifiedSnapshotRows(productType, {
      takeRaw: 80,
      takeFinal: 8000,
      dropInvalidPrice: true,
      includeWarehouseVariants: true,
      includeSourceVariants: true,
    });

    if (!rows.length) return { ok: false, error: "一单一议" };

    let filtered = rows.filter((r) => normSpec(r.spec || "") === wantSpec);

    if (Number.isFinite(wantThk as unknown)) {
      const t = Number(wantThk);
      filtered = filtered.filter((r) => {
        const rt = Number(r.thickness);
        return Number.isFinite(rt) && Math.abs(rt - t) < 0.001;
      });
    }

    if (wantMat) {
      filtered = filtered.filter((r) => {
        const rowMat = String(r.material || "").trim();
        return !rowMat || rowMat === wantMat;
      });
    }

    if (!filtered.length) return { ok: false, error: "一单一议" };

    const candidates = filtered
      .map((r) => {
        const priceTax = toNum(r.priceTax);
        if (!priceTax || priceTax <= 0) return null;

        const hasGeo =
          Number.isFinite(Number(userLat)) &&
          Number.isFinite(Number(userLng)) &&
          Number.isFinite(Number(r.latitude)) &&
          Number.isFinite(Number(r.longitude));

        const distanceKm = hasGeo
          ? calculateDistance(
              Number(userLat),
              Number(userLng),
              Number(r.latitude),
              Number(r.longitude)
            )
          : null;

        const freightPerTon =
          distanceKm != null && Number.isFinite(distanceKm) && distanceKm > 0
            ? estimateFreightPerTon(distanceKm)
            : null;

        const landedCost = freightPerTon != null ? priceTax + freightPerTon : priceTax;

        return { r, priceTax, distanceKm, freightPerTon, landedCost };
      })
      .filter(Boolean) as Array<{
      r: UnifiedQuoteRow;
      priceTax: number;
      distanceKm: number | null;
      freightPerTon: number | null;
      landedCost: number;
    }>;

    if (!candidates.length) return { ok: false, error: "一单一议" };

    candidates.sort((a, b) => a.landedCost - b.landedCost);
    const best = candidates[0];
    const r = best.r as UnifiedQuoteRow;

    const key = String(r.key || "").trim();
    if (!key) return { ok: false, error: "一单一议" };

    const priceTax = best.priceTax as number;
    const priceNet = canSeeNet ? (toNum(r.priceNet) ?? Math.round(priceTax / 1.13)) : null;

    const deliveredTaxIncluded = best.freightPerTon != null ? priceTax + best.freightPerTon : null;
    const deliveredNet =
      best.freightPerTon != null && priceNet != null ? priceNet + best.freightPerTon : null;

    const out: BestQuoteLite = {
      key,

      warehouseName: r.warehouseName || r.factory || null,
      factory: r.factory || null,

      // ✅ 透传来源字段
      sourceType: pickStr(r, ["sourceType"]) ?? null,
      sourceKey: pickStr(r, ["sourceKey"]) ?? null,
      sourceName: pickStr(r, ["sourceName"]) ?? null,

      spec: r.spec,
      thickness: r.thickness != null ? Number(r.thickness) : null,
      width: toNum(r.width),
      material: r.material,

      priceTax,
      priceNet,

      weight: null,
      weightPerMeter: toNum(r.weightPerMeter) ?? null,
      weightPerPiece: toNum(r.weightPerPiece) ?? null,
      pieceLengthM: toNum(r.pieceLengthM) ?? null,

      inventory: r.inventory,
      remark: r.remark,

      updatedAt: r.updatedAt ? String(r.updatedAt) : null,

      latitude: r.latitude != null ? Number(r.latitude) : null,
      longitude: r.longitude != null ? Number(r.longitude) : null,

      distanceKm:
        best.distanceKm != null && Number.isFinite(best.distanceKm) ? best.distanceKm : null,
      freightPerTon: best.freightPerTon ?? null,
      deliveredTaxIncluded,
      deliveredNet,

      sourceTable: (r.sourceTable as BestQuoteLite["sourceTable"]) || null,
    };

    return { ok: true, data: out };
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "系统繁忙";
    return { ok: false, error: message || "系统繁忙" };
  }
}
