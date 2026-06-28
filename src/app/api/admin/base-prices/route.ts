// /Users/zhaoyuanliang/www/gangxintong-frontend-server-2026-01-18 5/src/app/api/admin/base-prices/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { PRODUCT_CATALOG } from "@/lib/productCatalog";
import {
  getStableBasePriceSourceFields,
  rebuildFlatPricesForProduct,
  rebuildMarketBaseSnapshotsForDate,
} from "@/lib/pricing/basePricePublish";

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

function makeCurrentDaySnapshotAt() {
  const current = new Date();
  const y = current.getFullYear();
  const m = String(current.getMonth() + 1).padStart(2, "0");
  const d = String(current.getDate()).padStart(2, "0");
  return new Date(`${y}-${m}-${d}T18:00:00`);
}

async function setBasePricePublishState(id: number, isPublished: boolean) {
  const rows = await prisma.$queryRaw<Array<{ productType: string }>>`
    SELECT productType
    FROM product_base_price
    WHERE id = ${id}
    LIMIT 1
  `;
  const productType = toStr(rows?.[0]?.productType);
  if (!productType) throw new Error("未找到基础价记录");

  await prisma.$executeRaw`
    UPDATE product_base_price
    SET is_published = ${isPublished ? 1 : 0}, updatedAt = NOW()
    WHERE id = ${id}
  `;

  await rebuildFlatPricesForProduct(productType);
  await rebuildMarketBaseSnapshotsForDate([productType], makeCurrentDaySnapshotAt());
  return { productType };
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

    const result = await prisma.$transaction(async (tx) => {
      const createdAt = now();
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
          updatedAt: createdAt,
        },
      });

      const sourceFields = getStableBasePriceSourceFields({
        id: newRecord.id,
        factory,
      });

      await tx.productbaseprice.update({
        where: { id: newRecord.id },
        data: sourceFields,
      });

      return { ...newRecord, ...sourceFields };
    });

    return noStoreJson({ ok: true, basePriceId: result.id, message: "保存成功" });
  } catch (err) {
    console.error("保存基础价失败:", err);
    const errorMessage = err instanceof Error ? err.message : "服务器错误";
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

    if (body && Object.prototype.hasOwnProperty.call(body, "isPublished")) {
      const isPublished = Boolean(body.isPublished);
      await setBasePricePublishState(id, isPublished);
      return noStoreJson({ ok: true, basePriceId: id, isPublished, message: "发布状态已更新" });
    }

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
          sourceType: true,
          sourceKey: true,
          sourceName: true,
        },
      });
      if (!old) throw new Error("未找到基础价记录");

      const nextFactory = factory !== undefined ? factory : old.factory || "";
      const nextWarehouse =
        warehouseName !== undefined ? warehouseName.trim() : String(old.warehouseName || "").trim();
      const nextBasePrice = basePrice !== undefined ? basePrice : old.basePrice;
      if (!Number.isFinite(nextBasePrice)) throw new Error("basePrice 无效");
      const sourceFields = getStableBasePriceSourceFields({
        id: old.id,
        factory: nextFactory || old.factory,
        sourceType: old.sourceType,
        sourceKey: old.sourceKey,
        sourceName: nextFactory || old.sourceName,
      });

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
          updatedAt: now(),
          sourceType: sourceFields.sourceType,
          sourceKey: sourceFields.sourceKey,
          sourceName: sourceFields.sourceName,
        },
      });

      return { ...row, sourceFields };
    });

    return noStoreJson({ ok: true, basePriceId: updated.id, message: "修改成功" });
  } catch (err) {
    console.error("修改基础价失败:", err);
    const errorMessage = err instanceof Error ? err.message : "服务器错误";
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
      const rows = await prisma.$queryRaw<
        Array<{
          id: number;
          productType: string;
          factory: string | null;
          basePrice: number;
          includeTax: boolean | number;
          discountRate: number;
          warehouseName: string | null;
          latitude: number | null;
          longitude: number | null;
          profitWithTax: number | null;
          profitWithoutTax: number | null;
          updatedAt: Date;
          specJson: unknown;
          specGeneratedAt: Date | null;
          isPublished: boolean | number;
        }>
      >`
        SELECT
          id, productType, factory, basePrice, includeTax, discountRate,
          warehouseName, latitude, longitude, profitWithTax, profitWithoutTax,
          updatedAt, specJson, specGeneratedAt, is_published AS isPublished
        FROM product_base_price
        WHERE id = ${id}
        LIMIT 1
      `;
      const item = rows?.[0] || null;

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
          isPublished: item.isPublished === true || Number(item.isPublished) === 1,
        },
      });
    }

    const take = Math.min(Math.max(toNum(searchParams.get("take"), 200), 1), 500);

    const items = productType
      ? await prisma.$queryRaw<
          Array<{
            id: number;
            productType: string;
            factory: string | null;
            basePrice: number;
            includeTax: boolean | number;
            discountRate: number;
            warehouseName: string | null;
            latitude: number | null;
            longitude: number | null;
            profitWithTax: number | null;
            profitWithoutTax: number | null;
            updatedAt: Date;
            isPublished: boolean | number;
          }>
        >`
          SELECT
            id, productType, factory, basePrice, includeTax, discountRate,
            warehouseName, latitude, longitude, profitWithTax, profitWithoutTax,
            updatedAt, is_published AS isPublished
          FROM product_base_price
          WHERE productType = ${productType}
          ORDER BY id DESC
          LIMIT ${take}
        `
      : await prisma.$queryRaw<
          Array<{
            id: number;
            productType: string;
            factory: string | null;
            basePrice: number;
            includeTax: boolean | number;
            discountRate: number;
            warehouseName: string | null;
            latitude: number | null;
            longitude: number | null;
            profitWithTax: number | null;
            profitWithoutTax: number | null;
            updatedAt: Date;
            isPublished: boolean | number;
          }>
        >`
          SELECT
            id, productType, factory, basePrice, includeTax, discountRate,
            warehouseName, latitude, longitude, profitWithTax, profitWithoutTax,
            updatedAt, is_published AS isPublished
          FROM product_base_price
          ORDER BY id DESC
          LIMIT ${take}
        `;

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
      isPublished: item.isPublished === true || Number(item.isPublished) === 1,
    }));

    return noStoreJson({ ok: true, items: formattedItems });
  } catch (err) {
    console.error("获取列表失败:", err);
    const errorMessage = err instanceof Error ? err.message : "获取列表失败";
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

    const deleted = await prisma.$transaction(async (tx) => {
      const found = await tx.productbaseprice.findUnique({
        where: { id },
        select: {
          id: true,
          productType: true,
        },
      });
      if (!found) throw new Error("未找到基础价记录");

      await tx.productbaseprice.delete({ where: { id } });
      return found;
    });

    await rebuildFlatPricesForProduct(deleted.productType);
    await rebuildMarketBaseSnapshotsForDate([deleted.productType], makeCurrentDaySnapshotAt());
    return noStoreJson({ ok: true });
  } catch (err) {
    console.error("删除失败:", err);
    const errorMessage = err instanceof Error ? err.message : "删除失败";
    return noStoreJson({ ok: false, error: errorMessage }, { status: 500 });
  }
}
