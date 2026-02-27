// src/app/api/admin/base-prices/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { PRODUCT_CATALOG } from "@/lib/productCatalog";
import { publishNewsFromBasket } from "@/lib/newsBasketAutoNews";

export const runtime = "nodejs";

// ✅ 强制动态（避免 GET 被缓存）
export const dynamic = "force-dynamic";
export const revalidate = 0;

function toNum(v: unknown, fallback = 0) {
  if (v === null || v === undefined) return fallback;
  const s = String(v).trim();
  if (!s) return fallback;
  const n = Number(s);
  return Number.isFinite(n) ? n : fallback;
}

function toStr(v: unknown) {
  return (v ? String(v) : "").toString().trim();
}

function now() {
  return new Date();
}

function noStoreJson(data: unknown, init?: number | ResponseInit) {
  const res = NextResponse.json(data, init as ResponseInit);
  res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.headers.set("Pragma", "no-cache");
  res.headers.set("Expires", "0");
  return res;
}

/** ✅ 关键：后端容错，把 label/乱值 规范到 code */
function normalizeProductType(input: unknown) {
  const raw = toStr(input);
  if (!raw) return "";

  // 已经是 code
  const byCode = PRODUCT_CATALOG.find((x) => x.code === raw);
  if (byCode) return byCode.code;

  // 是中文 label
  const byLabel = PRODUCT_CATALOG.find((x) => x.label === raw);
  if (byLabel) return byLabel.code;

  // 兜底：返回原值
  return raw;
}

/**
 * 写入快照（不依赖 Prisma model，直接写表）
 * 表：market_base_price_snapshot
 * 字段：snapshotAt, productType, sourceType, sourceKey, sourceName, warehouseName, basePrice, includeTax, currency
 */
async function insertSnapshot(
  tx: Prisma.TransactionClient,
  input: {
    productType: string;
    warehouseName: string;
    basePrice: number;
    snapshotAt: Date;
    sourceType?: string;
    sourceKey?: string;
    sourceName?: string;
    includeTax?: boolean;
  }
) {
  await tx.$executeRaw`
    INSERT INTO market_base_price_snapshot (
      snapshotAt, productType, sourceType, sourceKey, sourceName, 
      warehouseName, basePrice, includeTax, currency
    )
    VALUES (
      ${input.snapshotAt}, 
      ${input.productType}, 
      ${input.sourceType || "FACTORY"}, 
      ${input.sourceKey || null}, 
      ${input.sourceName || null},
      ${input.warehouseName}, 
      ${input.basePrice}, 
      ${input.includeTax !== false ? 1 : 0}, 
      'CNY'
    )
  `;
}

// =========================================================================
// POST: 新增基础价格（并追加一条快照）
// =========================================================================
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    const productType = normalizeProductType(body.productType);
    const factory = toStr(body.factory);
    const basePrice = toNum(body.basePrice, 0);

    const includeTax = body.includeTax ? true : false;
    const discountRate = toNum(body.discountRate, 0);

    const warehouseName = toStr(body.warehouseName) || "";
    const latitude =
      body.latitude !== undefined && body.latitude !== null ? toNum(body.latitude, 0) : 0;
    const longitude =
      body.longitude !== undefined && body.longitude !== null ? toNum(body.longitude, 0) : 0;

    const profitWithTax = toNum(body.profitWithTax, 0);
    const profitWithoutTax = toNum(body.profitWithoutTax, 0);

    if (!productType || !factory || !Number.isFinite(basePrice)) {
      return noStoreJson(
        { ok: false, error: "缺少必要字段 (productType / factory / basePrice)" },
        { status: 400 }
      );
    }

    const snapshotAt = now();
    const snapshotWarehouse = warehouseName || factory;

    const result = await prisma.$transaction(async (tx) => {
      const newRecord = await tx.productbaseprice.create({
        data: {
          productType,
          factory,
          basePrice,
          includeTax: !!includeTax,
          discountRate,
          warehouseName: warehouseName || null,
          latitude: Number.isFinite(latitude) ? latitude : null,
          longitude: Number.isFinite(longitude) ? longitude : null,
          profitWithTax,
          profitWithoutTax,
          updatedAt: snapshotAt,
        },
      });

      await insertSnapshot(tx, {
        snapshotAt,
        productType,
        warehouseName: snapshotWarehouse,
        basePrice,
        sourceType: "FACTORY",
        sourceKey: factory,
        sourceName: factory,
        includeTax: !!includeTax,
      });

      return newRecord;
    });

    setTimeout(() => {
      void publishNewsFromBasket({
        trigger: `base_price_post:${productType}`,
        targetProductType: productType,
      }).catch((err) => {
        console.error("❌ 基础价变更后自动发布新闻失败:", err?.message || err);
      });
    }, 0);

    return noStoreJson({ ok: true, basePriceId: result.id, message: "保存成功" });
  } catch (err) {
    console.error("保存基础价失败:", err);
    const errorMessage =
      err instanceof Error ? err.message : "服务器错误";
    return noStoreJson({ ok: false, error: errorMessage }, { status: 500 });
  }
}

// =========================================================================
// PATCH: 修改基础价格（并追加一条快照）
// =========================================================================
export async function PATCH(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const idStr = searchParams.get("id");
    const id = toNum(idStr, NaN);

    if (!idStr || !Number.isFinite(id) || id <= 0) {
      return noStoreJson({ ok: false, error: "缺少或无效 ID" }, { status: 400 });
    }

    const body = await req.json();

    const factory = body.factory !== undefined ? toStr(body.factory) : undefined;
    const basePrice = body.basePrice !== undefined ? toNum(body.basePrice, NaN) : undefined;

    const includeTax = body.includeTax !== undefined ? !!body.includeTax : undefined;
    const discountRate = body.discountRate !== undefined ? toNum(body.discountRate, 0) : undefined;

    const warehouseName = body.warehouseName !== undefined ? toStr(body.warehouseName) : undefined;

    const latitude =
      body.latitude !== undefined && body.latitude !== null ? toNum(body.latitude, 0) : undefined;
    const longitude =
      body.longitude !== undefined && body.longitude !== null
        ? toNum(body.longitude, 0)
        : undefined;

    const profitWithTax =
      body.profitWithTax !== undefined ? toNum(body.profitWithTax, 0) : undefined;
    const profitWithoutTax =
      body.profitWithoutTax !== undefined ? toNum(body.profitWithoutTax, 0) : undefined;

    const snapshotAt = now();

    const updated = await prisma.$transaction(async (tx) => {
      const old = await tx.productbaseprice.findUnique({
        where: { id },
        select: {
          id: true,
          productType: true,
          factory: true,
          basePrice: true,
          includeTax: true,
          warehouseName: true,
        },
      });
      if (!old) throw new Error("未找到基础价记录");

      const nextFactory = factory !== undefined ? factory : old.factory || "";
      const nextWarehouse =
        warehouseName !== undefined ? warehouseName.trim() : String(old.warehouseName || "").trim();
      const nextBasePrice = basePrice !== undefined ? basePrice : old.basePrice;
      const nextIncludeTax = includeTax !== undefined ? includeTax : Boolean(old.includeTax);

      if (!Number.isFinite(nextBasePrice)) throw new Error("basePrice 无效");

      const row = await tx.productbaseprice.update({
        where: { id },
        data: {
          factory: factory || undefined,
          basePrice: basePrice !== undefined ? nextBasePrice : undefined,
          includeTax,
          discountRate,
          warehouseName: warehouseName !== undefined ? nextWarehouse || null : undefined,
          latitude:
            latitude !== undefined ? (Number.isFinite(latitude) ? latitude : null) : undefined,
          longitude:
            longitude !== undefined ? (Number.isFinite(longitude) ? longitude : null) : undefined,
          profitWithTax,
          profitWithoutTax,
          updatedAt: snapshotAt,
        },
      });

      await insertSnapshot(tx, {
        snapshotAt,
        productType: old.productType,
        warehouseName: nextWarehouse || nextFactory,
        basePrice: nextBasePrice,
        sourceType: "FACTORY",
        sourceKey: nextFactory || "",
        sourceName: nextFactory || "",
        includeTax: nextIncludeTax,
      });

      return row;
    });

    setTimeout(() => {
      void publishNewsFromBasket({
        trigger: `base_price_patch:${id}`,
        targetProductType: updated.productType,
      }).catch((err) => {
        console.error("❌ 基础价变更后自动发布新闻失败:", err?.message || err);
      });
    }, 0);

    return noStoreJson({ ok: true, basePriceId: updated.id, message: "修改成功" });
  } catch (err) {
    console.error("修改基础价失败:", err);
    const errorMessage =
      err instanceof Error ? err.message : "服务器错误";
    return noStoreJson({ ok: false, error: errorMessage }, { status: 500 });
  }
}

// =========================================================================
// GET: 获取基础价格列表（支持 ?productType= / ?id=）
// ✅ 保留：列表不返回 specJson，且按 id 倒序 + take
// =========================================================================
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);

    const productTypeRaw = toStr(searchParams.get("productType") || "");
    const productType = normalizeProductType(productTypeRaw);

    const idStr = searchParams.get("id");
    const id = toNum(idStr, 0);

    // 单条：需要的时候可以返回 specJson
    if (idStr && Number.isFinite(id) && id > 0) {
      const item = await prisma.productbaseprice.findUnique({
        where: { id },
        select: {
          id: true,
          productType: true,
          factory: true,
          basePrice: true,
          includeTax: true,
          discountRate: true,
          warehouseName: true,
          latitude: true,
          longitude: true,
          profitWithTax: true,
          profitWithoutTax: true,
          updatedAt: true,
          specJson: true,
          specGeneratedAt: true,
        },
      });

      if (!item) return noStoreJson({ ok: false, error: "not found" }, { status: 404 });

      return noStoreJson({
        ok: true,
        item: {
          id: item.id,
          product_type: item.productType,
          source: item.factory,
          base_price: item.basePrice,
          include_tax: item.includeTax,
          discount_rate: item.discountRate,
          warehouseName: item.warehouseName,
          latitude: item.latitude,
          longitude: item.longitude,
          profit_with_tax: item.profitWithTax || 0,
          profit_without_tax: item.profitWithoutTax || 0,
          updated_at: item.updatedAt,
          spec_JSON: (item.specJson as unknown as JSON) || null,
          spec_generated_at: item.specGeneratedAt || null,
        },
      });
    }

    const take = Math.min(Math.max(toNum(searchParams.get("take"), 200), 1), 500);

    const items = await prisma.productbaseprice.findMany({
      where: productType ? { productType } : undefined,
      orderBy: { id: "desc" },
      take,
      select: {
        id: true,
        productType: true,
        factory: true,
        basePrice: true,
        includeTax: true,
        discountRate: true,
        warehouseName: true,
        latitude: true,
        longitude: true,
        profitWithTax: true,
        profitWithoutTax: true,
        updatedAt: true,
      },
    });

    const formattedItems = items.map((item) => ({
      id: item.id,
      product_type: item.productType,
      source: item.factory,
      base_price: item.basePrice,
      include_tax: item.includeTax,
      discount_rate: item.discountRate,
      warehouseName: item.warehouseName,
      latitude: item.latitude,
      longitude: item.longitude,
      profit_with_tax: item.profitWithTax || 0,
      profit_without_tax: item.profitWithoutTax || 0,
      updated_at: item.updatedAt,
    }));

    return noStoreJson({ ok: true, items: formattedItems });
  } catch (err) {
    console.error("获取列表失败:", err);
    const errorMessage =
      err instanceof Error ? err.message : "获取列表失败";
    return noStoreJson({ ok: false, error: errorMessage }, { status: 500 });
  }
}

// =========================================================================
// DELETE: 删除
// =========================================================================
export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);

    const idStr = searchParams.get("id");
    const id = toNum(idStr, 0);

    if (!idStr || !Number.isFinite(id) || id <= 0) {
      return noStoreJson({ ok: false, error: "缺少或无效 ID" }, { status: 400 });
    }

    await prisma.productbaseprice.delete({ where: { id } });
    return noStoreJson({ ok: true });
  } catch (err) {
    console.error("删除失败:", err);
    const errorMessage =
      err instanceof Error ? err.message : "删除失败";
    return noStoreJson({ ok: false, error: errorMessage }, { status: 500 });
  }
}
