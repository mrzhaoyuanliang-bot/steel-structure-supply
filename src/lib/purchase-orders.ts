// src/lib/purchase-orders.ts

import { getInventoryById } from "@/lib/inventory";
import { prisma } from "@/lib/prisma";
import type { PurchaseOrderDetail } from "@/types/purchase-order";

type SqlDateValue = Date | string;

type PurchaseOrderSqlRow = {
  id: number;
  userId: number;
  contractId: number | null;
  holdOrderId: number | null;
  inventoryId: number | null;
  contractNoSnapshot: string | null;
  buyerNameSnapshot: string | null;
  productName: string;
  spec: string | null;
  quantity: string | number;
  unit: string;
  supplier: string | null;
  unitPrice: string | number | null;
  totalAmount: string | number | null;
  status: string;
  createdAt: SqlDateValue;
  updatedAt: SqlDateValue;
};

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

function isLegacyPurchaseOrderSchema(error: unknown) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return (
    message.includes("Unknown column 'po.user_id'") ||
    message.includes("Unknown column 'user_id'") ||
    message.includes("Unknown column 'inventory_id'") ||
    message.includes("Unknown column 'contract_id'") ||
    message.includes("Unknown column 'hold_order_id'")
  );
}

function mapRow(row: PurchaseOrderSqlRow): PurchaseOrderDetail {
  return {
    id: Number(row.id),
    userId: Number(row.userId),
    contractId: row.contractId == null ? null : Number(row.contractId),
    holdOrderId: row.holdOrderId == null ? null : Number(row.holdOrderId),
    inventoryId: row.inventoryId == null ? null : Number(row.inventoryId),
    contractNoSnapshot: toNullableString(row.contractNoSnapshot),
    buyerNameSnapshot: toNullableString(row.buyerNameSnapshot),
    productName: String(row.productName || "").trim(),
    spec: toNullableString(row.spec),
    quantity: round3(Number(row.quantity || 0)),
    unit: String(row.unit || "").trim(),
    supplier: toNullableString(row.supplier),
    unitPrice: toNullableNumber(row.unitPrice),
    totalAmount: toNullableNumber(row.totalAmount),
    status: String(row.status || "draft").trim() || "draft",
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  };
}

export async function getPurchaseOrderById(userId: number, purchaseOrderId: number): Promise<PurchaseOrderDetail | null> {
  try {
    const rows = (await prisma.$queryRawUnsafe(
      `
        SELECT
          po.id,
          po.user_id AS userId,
          po.contract_id AS contractId,
          po.hold_order_id AS holdOrderId,
          po.inventory_id AS inventoryId,
          ho.contract_no_snapshot AS contractNoSnapshot,
          ho.buyer_name_snapshot AS buyerNameSnapshot,
          po.product_name AS productName,
          po.spec,
          po.quantity,
          po.unit,
          po.supplier,
          po.unit_price AS unitPrice,
          po.total_amount AS totalAmount,
          po.status,
          po.created_at AS createdAt,
          po.updated_at AS updatedAt
        FROM purchase_orders po
        LEFT JOIN hold_orders ho ON ho.id = po.hold_order_id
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
    if (isMissingColumnOrTable(error) || isLegacyPurchaseOrderSchema(error)) {
      return [] as Array<{ id: number }>;
    }
    throw error;
  })) as Array<{ id: number }>;

  if (existingRows[0]?.id) {
    const existing = await getPurchaseOrderById(userId, Number(existingRows[0].id));
    if (!existing) throw new Error("进货单不存在");
    return existing;
  }

  const inventory = await getInventoryById(userId, inventoryId);
  if (!inventory) {
    throw new Error("库存不存在");
  }

  const createdId = await prisma.$transaction(async (tx) => {
    try {
      await tx.$executeRawUnsafe(
        `
          INSERT INTO purchase_orders (
            user_id,
            contract_id,
            hold_order_id,
            inventory_id,
            product_name,
            spec,
            quantity,
            unit,
            supplier,
            unit_price,
            total_amount,
            status,
            created_at,
            updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', NOW(), NOW())
        `,
        userId,
        inventory.contractId,
        inventory.holdOrderId,
        inventory.id,
        inventory.productName,
        inventory.currentSpec,
        inventory.quantity,
        inventory.unit,
        null,
        null,
        null
      );
    } catch (error) {
      if (isMissingColumnOrTable(error) || isLegacyPurchaseOrderSchema(error)) {
        throw new Error("当前数据库中的 purchase_orders 仍是旧结构，请先补齐库存链路字段后再生成进货单");
      }
      throw error;
    }

    const rows = (await tx.$queryRawUnsafe(`SELECT LAST_INSERT_ID() AS id`)) as Array<{
      id: bigint | number;
    }>;
    return Number(rows[0]?.id || 0);
  });

  const purchaseOrder = await getPurchaseOrderById(userId, createdId);
  if (!purchaseOrder) {
    throw new Error("生成进货单失败");
  }
  return purchaseOrder;
}
