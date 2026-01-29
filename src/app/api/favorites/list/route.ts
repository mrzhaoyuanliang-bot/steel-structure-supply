// src/app/api/favorites/list/route.ts

import { prisma } from "@/lib/prisma";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { readFavoriteRowsByKeys } from "@/lib/pricing/snapshotReader";
import { buildRowKey, splitUnifiedKey } from "@/lib/pricing/unifiedSnapshot";
import {
  withErrorHandler,
  createSuccessResponse,
  UnauthorizedError,
} from "@/lib/error/errorHandler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 钢铁行业取整规则：个位 <3 舍去；>=3 进到下一档 */
function steelRound(num: number): number {
  const integerPart = Math.floor(num);
  const unitDigit = integerPart % 10;
  const tenPart = Math.floor(integerPart / 10) * 10;
  return unitDigit < 3 ? tenPart : tenPart + 10;
}

function toNum(v: any): number | null {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function toStrOrNull(v: any): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s ? s : null;
}

function toNumOrNull(v: any): number | null {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function compareFlatRow(a: any, b: any): number {
  const aTax = toNumOrNull((a as any).priceTax);
  const bTax = toNumOrNull((b as any).priceTax);
  const aNet = toNumOrNull((a as any).priceNet);
  const bNet = toNumOrNull((b as any).priceNet);

  const aPrice = aTax ?? aNet ?? Number.POSITIVE_INFINITY;
  const bPrice = bTax ?? bNet ?? Number.POSITIVE_INFINITY;
  if (aPrice !== bPrice) return aPrice < bPrice ? -1 : 1;

  const aTime = (a as any).updatedAt ? new Date((a as any).updatedAt).getTime() : 0;
  const bTime = (b as any).updatedAt ? new Date((b as any).updatedAt).getTime() : 0;
  if (aTime !== bTime) return aTime > bTime ? -1 : 1;

  const aWh = String((a as any).warehouseName || "").trim();
  const bWh = String((b as any).warehouseName || "").trim();
  return aWh.localeCompare(bWh, "zh-Hans-CN", { sensitivity: "base" });
}

export const GET = withErrorHandler(async () => {
  const u = await getUserFromRequest();
  if (!(u as any).id) throw new UnauthorizedError();

  const favs = await prisma.favorite.findMany({
    where: { userId: String(u.id) },
    orderBy: { createdAt: "desc" },
    include: {
      product: { select: { id: true, name: true, slug: true, productType: true } },
    },
  });

  const keys = favs.map((f) => String((f as any).key || "").trim()).filter(Boolean);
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
          warehouseName: true,
          priceTax: true,
          priceNet: true,
          updatedAt: true,
        },
      })
    : [];
  const flatMap = new Map<string, any>();
  for (const r of flatRows) {
    const k = String((r as any)?.key || "").trim();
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
            warehouseName: true,
            priceTax: true,
            priceNet: true,
            updatedAt: true,
          },
        })
      : [];

  const baseMap = new Map<string, any>();
  for (const r of baseRows) {
    const baseKey = buildRowKey({
      productType: String((r as any)?.productType || "").trim(),
      spec: String((r as any)?.spec || "").trim(),
      thickness: (r as any)?.thickness ?? null,
      material: (r as any)?.material ?? null,
    });
    if (!baseKey) continue;
    const prev = baseMap.get(baseKey);
    if (!prev) {
      baseMap.set(baseKey, r);
      continue;
    }
    if (compareFlatRow(r, prev) < 0) baseMap.set(baseKey, r);
  }

  // ✅ 扁平表优先，快照兜底
  const hitMap = await readFavoriteRowsByKeys(missingKeys);

  const rows = favs.map((f) => {
    const k = String((f as any).key || "").trim();
    const flatHit: any = k ? flatMap.get(k) : null;
    const baseKey = k ? keyMeta.get(k)?.baseKey : null;
    const baseHit: any =
      k && baseKey && !(keyMeta.get(k)?.hasWarehouse || false) ? baseMap.get(baseKey) : null;
    const snapHit: any = k ? hitMap.get(k) : null;
    const hit: any = flatHit || baseHit || snapHit || null;

    const taxRaw = toNum((hit as any).priceTax);
    const netRaw = toNum((hit as any).priceNet);

    const tax = taxRaw != null ? steelRound(taxRaw) : null;
    const net = netRaw != null ? steelRound(netRaw) : null;

    return {
      id: f.id,
      productId: f.productId,
      userId: f.userId,

      key: (f as any).key || null,
      createdAt: ((f as any).createdAt as any).toISOString?.() || null,

      // ✅ 收藏页 UI 通常读 specification/thickness/material（全部字符串化）
      specification: toStrOrNull((hit as any).spec) || toStrOrNull((f as any).specification),
      thickness: toStrOrNull((hit as any).thickness) || toStrOrNull((f as any).thickness),
      material: toStrOrNull((hit as any).material),

      productName: (f.product as any).name || null,
      slug: (f.product as any).slug || null,
      productType: (f.product as any).productType || null,

      warehouseName: toStrOrNull((hit as any).warehouseName) || null,

      // ✅ 收藏页 UI 通常读 taxPrice/netPrice/updateTime
      taxPrice: tax,
      netPrice: net,
      updateTime: (hit as any).updatedAt || null,
    };
  });

  return createSuccessResponse(rows, "获取收藏列表成功");
});
