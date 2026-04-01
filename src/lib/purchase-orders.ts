// src/lib/purchase-orders.ts

import { getInventoryById } from "@/lib/inventory";
import { prisma } from "@/lib/prisma";
import type { PurchaseOrderDetail, PurchaseOrderUpdatePayload } from "@/types/purchase-order";

type SqlDateValue = Date | string;

type PurchaseOrderSqlRow = {
  id: number;
  userId: number | null;
  contractId: number | null;
  holdOrderId: number | null;
  inventoryId: number | null;
  supplierId: number | null;
  purchaseNo: string | null;
  contractNoSnapshot: string | null;
  buyerNameSnapshot: string | null;
  supplierNameSnapshot: string | null;
  productName: string;
  spec: string | null;
  quantity: string | number | null;
  unit: string | null;
  realWeight: string | number | null;
  unitPrice: string | number | null;
  taxRate: string | number | null;
  amountExclTax: string | number | null;
  taxAmount: string | number | null;
  amountInclTax: string | number | null;
  status: string;
  createdAt: SqlDateValue;
  updatedAt: SqlDateValue;
};

type PurchaseOrderColumns = {
  userId: boolean;
  contractId: boolean;
  holdOrderId: boolean;
  inventoryId: boolean;
  supplierNameSnapshot: boolean;
};

let purchaseOrderColumnsCache: PurchaseOrderColumns | null = null;

function isMissingColumnOrTable(error: unknown) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return (
    message.includes("Unknown column") ||
    message.includes("doesn't exist") ||
    message.includes("does not exist") ||
    message.includes("Table") ||
    message.includes("1054") ||
    message.includes("1146")
  );
}

function toIsoString(value: SqlDateValue) {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
}

function toNullableString(value: unknown) {
  const text = String(value ?? "").trim();
  return text || null;
}

function toNullableNumber(value: unknown) {
  if (value == null || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function round3(value: number) {
  return Math.round(value * 1000) / 1000;
}

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

async function getPurchaseOrderColumns() {
  if (purchaseOrderColumnsCache) return purchaseOrderColumnsCache;

  try {
    const rows = (await prisma.$queryRawUnsafe(`SHOW COLUMNS FROM purchase_orders`)) as Array<{
      Field: string;
    }>;
    const fields = new Set(rows.map((row) => String(row.Field)));
    purchaseOrderColumnsCache = {
      userId: fields.has("user_id"),
      contractId: fields.has("contract_id"),
      holdOrderId: fields.has("hold_order_id"),
      inventoryId: fields.has("inventory_id"),
      supplierNameSnapshot: fields.has("supplier_name_snapshot"),
    };
  } catch {
    purchaseOrderColumnsCache = {
      userId: false,
      contractId: false,
      holdOrderId: false,
      inventoryId: false,
      supplierNameSnapshot: false,
    };
  }

  return purchaseOrderColumnsCache;
}

function buildPurchaseNo() {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `CG${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}${Math.floor(Math.random() * 90 + 10)}`;
}

async function ensureSupplierIdByName(name: string | null) {
  const normalizedName = toNullableString(name) || "待填写供应商";
  const existing = await prisma.supplier.findFirst({
    where: { name: normalizedName },
    select: { id: true },
  });
  if (existing?.id) return existing.id;

  const created = await prisma.supplier.create({
    data: {
      name: normalizedName,
      shortName: normalizedName,
      isActive: true,
    },
    select: { id: true },
  });
  return created.id;
}

function calculateAmounts(params: { quantity: number | null; unitPrice: number | null; taxRate: number | null }) {
  const quantity = params.quantity ?? 0;
  const unitPrice = params.unitPrice ?? 0;
  const taxRate = params.taxRate ?? 0;
  const amountExclTax = round2(quantity * unitPrice);
  const taxAmount = round2(amountExclTax * taxRate);
  const amountInclTax = round2(amountExclTax + taxAmount);
  return { amountExclTax, taxAmount, amountInclTax };
}

function mapRow(row: PurchaseOrderSqlRow): PurchaseOrderDetail {
  return {
    id: Number(row.id),
    userId: row.userId == null ? 0 : Number(row.userId),
    contractId: row.contractId == null ? null : Number(row.contractId),
    holdOrderId: row.holdOrderId == null ? null : Number(row.holdOrderId),
    inventoryId: row.inventoryId == null ? null : Number(row.inventoryId),
    supplierId: row.supplierId == null ? null : Number(row.supplierId),
    purchaseNo: toNullableString(row.purchaseNo),
    contractNoSnapshot: toNullableString(row.contractNoSnapshot),
    buyerNameSnapshot: toNullableString(row.buyerNameSnapshot),
    supplierNameSnapshot: toNullableString(row.supplierNameSnapshot),
    productName: String(row.productName || "").trim(),
    spec: toNullableString(row.spec),
    quantity: round3(Number(row.quantity || 0)),
    unit: String(row.unit || "").trim(),
    realWeight: toNullableNumber(row.realWeight),
    unitPrice: toNullableNumber(row.unitPrice),
    taxRate: toNullableNumber(row.taxRate),
    amountExclTax: toNullableNumber(row.amountExclTax),
    taxAmount: toNullableNumber(row.taxAmount),
    amountInclTax: toNullableNumber(row.amountInclTax),
    totalAmount: toNullableNumber(row.amountInclTax),
    status: String(row.status || "DRAFT").trim() || "DRAFT",
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  };
}

export async function getPurchaseOrderById(
  userId: number,
  purchaseOrderId: number
): Promise<PurchaseOrderDetail | null> {
  const columns = await getPurchaseOrderColumns();
  if (!columns.userId || !columns.inventoryId) return null;

  try {
    const rows = (await prisma.$queryRawUnsafe(
      `
        SELECT
          po.id,
          po.user_id AS userId,
          po.contract_id AS contractId,
          po.hold_order_id AS holdOrderId,
          po.inventory_id AS inventoryId,
          po.supplier_id AS supplierId,
          po.purchase_no AS purchaseNo,
          ho.contract_no_snapshot AS contractNoSnapshot,
          ho.buyer_name_snapshot AS buyerNameSnapshot,
          ${columns.supplierNameSnapshot ? "po.supplier_name_snapshot" : "s.name"} AS supplierNameSnapshot,
          po.product_name AS productName,
          po.spec,
          po.qty AS quantity,
          po.unit,
          po.weight AS realWeight,
          po.unit_price AS unitPrice,
          po.tax_rate AS taxRate,
          po.amount_excl_tax AS amountExclTax,
          po.tax_amount AS taxAmount,
          po.amount_incl_tax AS amountInclTax,
          po.status,
          po.created_at AS createdAt,
          po.updated_at AS updatedAt
        FROM purchase_orders po
        LEFT JOIN hold_orders ho ON ho.id = po.hold_order_id
        LEFT JOIN suppliers s ON s.id = po.supplier_id
        WHERE po.id = ? AND po.user_id = ?
        LIMIT 1
      `,
      purchaseOrderId,
      userId
    )) as PurchaseOrderSqlRow[];

    return rows[0] ? mapRow(rows[0]) : null;
  } catch (error) {
    if (!isMissingColumnOrTable(error)) throw error;
    return null;
  }
}

export async function createPurchaseOrderFromInventory(userId: number, inventoryId: number) {
  const columns = await getPurchaseOrderColumns();
  if (!columns.userId || !columns.inventoryId || !columns.contractId || !columns.holdOrderId) {
    throw new Error("当前数据库中的 purchase_orders 仍是旧结构，请先补齐库存链路字段后再生成进货单");
  }

  const existingRows = (await prisma.$queryRawUnsafe(
    `
      SELECT id
      FROM purchase_orders
      WHERE user_id = ? AND inventory_id = ?
      ORDER BY id DESC
      LIMIT 1
    `,
    userId,
    inventoryId
  ).catch((error) => {
    if (isMissingColumnOrTable(error)) return [] as Array<{ id: number }>;
    throw error;
  })) as Array<{ id: number }>;

  if (existingRows[0]?.id) {
    const existing = await getPurchaseOrderById(userId, Number(existingRows[0].id));
    if (!existing) throw new Error("进货单不存在");
    return existing;
  }

  const inventory = await getInventoryById(userId, inventoryId);
  if (!inventory) throw new Error("库存不存在");

  const supplierName = inventory.supplierNameSnapshot || "待填写供应商";
  const supplierId = await ensureSupplierIdByName(supplierName);
  const qty = inventory.quantity;
  const unit = inventory.unit;

  const createdId = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(
      `
        INSERT INTO purchase_orders (
          purchase_no,
          supplier_id,
          source_loading_order_id,
          user_id,
          contract_id,
          hold_order_id,
          inventory_id,
          supplier_name_snapshot,
          product_name,
          spec,
          qty,
          weight,
          unit,
          unit_price,
          tax_mode,
          tax_rate,
          amount_incl_tax,
          amount_excl_tax,
          tax_amount,
          invoice_required,
          invoice_received_amount,
          invoice_status,
          status,
          remark,
          created_at,
          updated_at
        ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'incl_tax', ?, ?, ?, ?, 0, NULL, NULL, 'DRAFT', NULL, NOW(), NOW())
      `,
      buildPurchaseNo(),
      supplierId,
      userId,
      inventory.contractId,
      inventory.holdOrderId,
      inventory.id,
      columns.supplierNameSnapshot ? supplierName : null,
      inventory.productName,
      inventory.currentSpec,
      qty,
      null,
      unit,
      null,
      null,
      null,
      null,
      null
    );

    const rows = (await tx.$queryRawUnsafe(`SELECT LAST_INSERT_ID() AS id`)) as Array<{
      id: bigint | number;
    }>;
    return Number(rows[0]?.id || 0);
  });

  const purchaseOrder = await getPurchaseOrderById(userId, createdId);
  if (!purchaseOrder) throw new Error("生成进货单失败");
  return purchaseOrder;
}

export async function updatePurchaseOrder(
  userId: number,
  purchaseOrderId: number,
  payload: PurchaseOrderUpdatePayload
) {
  const columns = await getPurchaseOrderColumns();
  if (!columns.userId || !columns.inventoryId || !columns.contractId || !columns.holdOrderId) {
    throw new Error("当前数据库中的 purchase_orders 仍是旧结构，请先补齐库存链路字段后再编辑进货单");
  }

  const existing = await getPurchaseOrderById(userId, purchaseOrderId);
  if (!existing) throw new Error("进货单不存在");

  const supplierName = toNullableString(payload.supplierNameSnapshot) || existing.supplierNameSnapshot || "待填写供应商";
  const supplierId = await ensureSupplierIdByName(supplierName);
  const quantity =
    payload.quantity == null ? existing.quantity : round3(Number(payload.quantity));
  const unit = toNullableString(payload.unit) || existing.unit;
  const realWeight =
    payload.realWeight === undefined ? existing.realWeight : toNullableNumber(payload.realWeight);
  const unitPrice =
    payload.unitPrice === undefined ? existing.unitPrice : toNullableNumber(payload.unitPrice);
  const taxRate = payload.taxRate === undefined ? existing.taxRate : toNullableNumber(payload.taxRate);

  const amounts =
    payload.amountExclTax !== undefined ||
    payload.taxAmount !== undefined ||
    payload.amountInclTax !== undefined
      ? {
          amountExclTax:
            payload.amountExclTax === undefined
              ? existing.amountExclTax
              : toNullableNumber(payload.amountExclTax),
          taxAmount:
            payload.taxAmount === undefined ? existing.taxAmount : toNullableNumber(payload.taxAmount),
          amountInclTax:
            payload.amountInclTax === undefined
              ? existing.amountInclTax
              : toNullableNumber(payload.amountInclTax),
        }
      : calculateAmounts({ quantity, unitPrice, taxRate });

  await prisma.$executeRawUnsafe(
    `
      UPDATE purchase_orders
      SET supplier_id = ?,
          supplier_name_snapshot = ?,
          qty = ?,
          unit = ?,
          weight = ?,
          unit_price = ?,
          tax_rate = ?,
          amount_excl_tax = ?,
          tax_amount = ?,
          amount_incl_tax = ?,
          status = ?,
          updated_at = NOW()
      WHERE id = ? AND user_id = ?
    `,
    supplierId,
    columns.supplierNameSnapshot ? supplierName : null,
    quantity,
    unit,
    realWeight,
    unitPrice,
    taxRate,
    amounts.amountExclTax,
    amounts.taxAmount,
    amounts.amountInclTax,
    toNullableString(payload.status) || existing.status,
    purchaseOrderId,
    userId
  );

  return getPurchaseOrderById(userId, purchaseOrderId);
}
