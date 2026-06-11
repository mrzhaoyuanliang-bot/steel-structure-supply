// src/app/api/favorites/list/route.ts

import { NextRequest, NextResponse } from "next/server";
import { parseBusinessDate } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { listFavoriteListItems } from "@/lib/favorite-lists";
import { readFavoriteRowsByKeys } from "@/lib/pricing/snapshotReader";
import { buildRowKey, splitUnifiedKey } from "@/lib/pricing/unifiedSnapshot";
import { userHasFeaturePermission } from "@/lib/user-feature-permissions";
import {
  withErrorHandler,
  createSuccessResponse,
  UnauthorizedError,
} from "@/lib/error/errorHandler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type LooseRecord = Record<string, unknown>;

const asRecord = (value: unknown): LooseRecord | null =>
  value && typeof value === "object" ? (value as LooseRecord) : null;

/** 钢铁行业取整规则：个位 <3 舍去；>=3 进到下一档 */
function steelRound(num: number): number {
  const integerPart = Math.floor(num);
  const unitDigit = integerPart % 10;
  const tenPart = Math.floor(integerPart / 10) * 10;
  return unitDigit < 3 ? tenPart : tenPart + 10;
}

function toNum(v: unknown): number | null {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function toStrOrNull(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s ? s : null;
}

function toNumOrNull(v: unknown): number | null {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

type FlatRow = {
  key?: string | null;
  productType?: string | null;
  spec?: string | null;
  thickness?: string | number | null;
  material?: string | null;
  warehouseName?: string | null;
  priceTax?: number | string | null;
  priceNet?: number | string | null;
  updatedAt?: Date | string | null;
  pack?: string | null;
  weightPerMeter?: number | string | null;
  weightPerPiece?: number | string | null;
  pieceLengthM?: number | string | null;
};

function compareFlatRow(a: FlatRow, b: FlatRow): number {
  const aTax = toNumOrNull(a.priceTax);
  const bTax = toNumOrNull(b.priceTax);
  const aNet = toNumOrNull(a.priceNet);
  const bNet = toNumOrNull(b.priceNet);

  const aPrice = aTax ?? aNet ?? Number.POSITIVE_INFINITY;
  const bPrice = bTax ?? bNet ?? Number.POSITIVE_INFINITY;
  if (aPrice !== bPrice) return aPrice < bPrice ? -1 : 1;

  const aTime = parseBusinessDate(a.updatedAt)?.getTime() || 0;
  const bTime = parseBusinessDate(b.updatedAt)?.getTime() || 0;
  if (aTime !== bTime) return aTime > bTime ? -1 : 1;

  const aWh = String(a.warehouseName || "").trim();
  const bWh = String(b.warehouseName || "").trim();
  return aWh.localeCompare(bWh, "zh-Hans-CN", { sensitivity: "base" });
}

export const GET = withErrorHandler(async (req: NextRequest) => {
  const u = await getUserFromRequest();
  if (!u?.id) throw new UnauthorizedError();

  const rawListId = Number(req.nextUrl.searchParams.get("listId"));
  const listId = Number.isInteger(rawListId) && rawListId > 0 ? rawListId : null;

  const listResult = listId
    ? await (async () => {
        const allowed = await userHasFeaturePermission(u.id, "customer_quote_list");
        if (!allowed) {
          return NextResponse.json(
            { ok: false, msg: "当前账号未开通客户报价清单" },
            { status: 403 }
          );
        }
        return listFavoriteListItems(u.id, listId);
      })()
    : null;

  if (listResult instanceof NextResponse) {
    return listResult;
  }

  if (listId && !listResult?.list) {
    return NextResponse.json({
      ok: true,
      data: [],
      msg: "获取客户报价清单成功",
      list: null,
      mode: "list",
    });
  }

  const favs = listResult
    ? listResult.items.map((item) => ({
        id: item.id,
        productId: item.productId,
        userId: item.userId,
        key: item.key,
        specification: item.specification,
        thickness: item.thickness,
        createdAt: parseBusinessDate(item.createdAt) || new Date(),
        product: {
          id: item.productId,
          name: item.productName,
          slug: item.slug,
          productType: item.productType,
        },
      }))
    : await prisma.favorite.findMany({
        where: { userId: String(u.id) },
        orderBy: { createdAt: "desc" },
        include: {
          product: { select: { id: true, name: true, slug: true, productType: true } },
        },
      });

  const keys = favs.map((f) => String(f.key || "").trim()).filter(Boolean);
  const keyMeta = new Map<string, { baseKey: string; hasWarehouse: boolean }>();
  for (const k of keys) {
    try {
      const meta = splitUnifiedKey(k);
      const baseKey = buildRowKey({
        productType: meta.productType,
        spec: meta.spec,
        thickness: meta.thickness ?? null,
        material: meta.material ?? null,
      });
      keyMeta.set(k, { baseKey, hasWarehouse: !!meta.warehouseName });
    } catch {
      // ignore invalid key
    }
  }

  const flatRows = keys.length
    ? await prisma.productpriceflat.findMany({
        where: { key: { in: keys } },
        select: {
          key: true,
          spec: true,
          thickness: true,
          material: true,
          pack: true,
          warehouseName: true,
          priceTax: true,
          priceNet: true,
          weightPerMeter: true,
          weightPerPiece: true,
          pieceLengthM: true,
          updatedAt: true,
        },
      })
    : [];
  const flatMap = new Map<string, FlatRow>();
  for (const r of flatRows) {
    const k = String(r?.key || "").trim();
    if (!k) continue;
    const prev = flatMap.get(k);
    if (!prev) {
      flatMap.set(k, r);
      continue;
    }
    // ✅ 同 key 多仓库命中时，固定取“更优价/更新鲜”的一条
    if (compareFlatRow(r, prev) < 0) flatMap.set(k, r);
  }

  const missingKeys = keys.filter((k) => !flatMap.has(k));

  const baseFilters: Array<{
    productType: string;
    spec: string;
    thickness: string | null;
    material: string | null;
  }> = [];
  const baseKeySet = new Set<string>();
  for (const k of missingKeys) {
    const meta = keyMeta.get(k);
    if (!meta || meta.hasWarehouse) continue;
    if (baseKeySet.has(meta.baseKey)) continue;
    baseKeySet.add(meta.baseKey);
    const parsed = splitUnifiedKey(k);
    if (!parsed.productType || !parsed.spec) continue;
    baseFilters.push({
      productType: parsed.productType,
      spec: parsed.spec,
      thickness: parsed.thickness ?? null,
      material: parsed.material ?? null,
    });
  }

  const baseRows =
    baseFilters.length > 0
      ? await prisma.productpriceflat.findMany({
          where: { OR: baseFilters },
          select: {
            key: true,
            productType: true,
            spec: true,
            thickness: true,
            material: true,
            pack: true,
            warehouseName: true,
            priceTax: true,
            priceNet: true,
            weightPerMeter: true,
            weightPerPiece: true,
            pieceLengthM: true,
            updatedAt: true,
          },
        })
      : [];

  const baseMap = new Map<string, FlatRow>();
  for (const r of baseRows) {
    const baseKey = buildRowKey({
      productType: String(r?.productType || "").trim(),
      spec: String(r?.spec || "").trim(),
      thickness: r?.thickness ?? null,
      material: r?.material ?? null,
    });
    if (!baseKey) continue;
    const prev = baseMap.get(baseKey);
    if (!prev) {
      baseMap.set(baseKey, r);
      continue;
    }
    if (compareFlatRow(r, prev) < 0) baseMap.set(baseKey, r);
  }

  const snapKeys = keys.filter((k) => {
    if (flatMap.has(k)) return false;
    const baseKey = keyMeta.get(k)?.baseKey;
    const canUseBase = baseKey && !(keyMeta.get(k)?.hasWarehouse || false);
    return !(canUseBase && baseMap.has(baseKey));
  });

  // ✅ 扁平表优先，只有扁平表未命中时才回读快照兜底，避免收藏页重复解析整份快照。
  const snapMap = snapKeys.length ? await readFavoriteRowsByKeys(snapKeys) : new Map();

  const rows = favs.map((f) => {
    const k = String(f.key || "").trim();
    const flatHit: FlatRow | null = k ? flatMap.get(k) || null : null;
    const baseKey = k ? keyMeta.get(k)?.baseKey : null;
    const baseHit: FlatRow | null =
      k && baseKey && !(keyMeta.get(k)?.hasWarehouse || false) ? baseMap.get(baseKey) : null;
    const snapHit = k ? snapMap.get(k) || null : null;
    const hit = flatHit || baseHit || snapHit || null;

    const hitRecord = asRecord(hit) || {};
    const taxRaw = toNum(hitRecord.priceTax);
    const netRaw = toNum(hitRecord.priceNet);

    const tax = taxRaw != null ? steelRound(taxRaw) : null;
    const net = netRaw != null ? steelRound(netRaw) : null;

    return {
      id: f.id,
      productId: f.productId,
      userId: f.userId,

      key: f.key || null,
      createdAt: f.createdAt?.toISOString?.() || null,

      // ✅ 收藏页 UI 通常读 specification/thickness/material（全部字符串化）
      specification: toStrOrNull(hitRecord.spec) || toStrOrNull(f.specification),
      thickness: toStrOrNull(hitRecord.thickness) || toStrOrNull(f.thickness),
      material: toStrOrNull(hitRecord.material),
      pack: toStrOrNull(hitRecord.pack) || toStrOrNull(asRecord(snapHit)?.pack),

      productName: f.product?.name || null,
      slug: f.product?.slug || null,
      productType: f.product?.productType || null,

      warehouseName: toStrOrNull(hitRecord.warehouseName) || null,

      // ✅ 收藏页 UI 通常读 taxPrice/netPrice/updateTime
      taxPrice: tax,
      netPrice: net,
      updateTime: (hitRecord.updatedAt as string | Date | null | undefined) || null,
      weightPerMeter: toNumOrNull(hitRecord.weightPerMeter),
      weightPerPiece: toNumOrNull(hitRecord.weightPerPiece),
      pieceLengthM: toNumOrNull(hitRecord.pieceLengthM),
    };
  });

  if (listResult) {
    return NextResponse.json({
      ok: true,
      data: rows,
      msg: "获取客户报价清单成功",
      list: listResult.list,
      mode: "list",
    });
  }

  return createSuccessResponse(rows, "获取收藏列表成功");
});
