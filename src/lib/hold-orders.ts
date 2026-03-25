// src/lib/hold-orders.ts

import { prisma } from "@/lib/prisma";
import { findFavoriteListById, listFavoriteListItems } from "@/lib/favorite-lists";
import type {
  HoldOrderCreatePayload,
  HoldOrderDetail,
  HoldOrderItemDetail,
  HoldOrderItemQuantityInput,
  HoldOrderListRow,
  HoldOrderUpdatePayload,
} from "@/types/hold-order";

type SqlDateValue = Date | string;

type HoldOrderSqlRow = {
  id: number;
  userId: number;
  listId: number | null;
  listNameSnapshot: string | null;
  factoryName: string;
  itemCount: number;
  remark: string | null;
  createdAt: SqlDateValue;
  updatedAt: SqlDateValue;
};

type HoldOrderItemSqlRow = {
  id: number;
  holdOrderId: number;
  productId: number | null;
  key: string;
  productNameSnapshot: string;
  specSnapshot: string | null;
  warehouseSnapshot: string | null;
  packCountPerUnit: string | null;
  quantityTon: string | number | null;
  quantityCase: string | number | null;
  quantityPiece: number | null;
  unitPriceWithTax: string | number | null;
  unitPriceWithoutTax: string | number | null;
  createdAt: SqlDateValue;
  updatedAt: SqlDateValue;
};

function toIsoString(value: SqlDateValue) {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
}

function toNullableString(value: unknown) {
  const text = String(value ?? "").trim();
  return text || null;
}

function toNullableNumber(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function toNullableInt(value: unknown) {
  const num = toNullableNumber(value);
  if (num == null) return null;
  const intValue = Math.round(num);
  return intValue > 0 ? intValue : null;
}

function normalizePositiveNumber(value: unknown) {
  const num = toNullableNumber(value);
  return num != null && num > 0 ? num : null;
}

function translateHoldOrderDeleteError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error || "");
  if (
    message.includes("delivery_order_loading_orders") ||
    message.includes("fk_delivery_loading_loading_order") ||
    message.includes("Cannot delete or update a parent row")
  ) {
    return "该留货清单下的装车单已被发货单引用，请先删除相关发货单后再删除留货清单";
  }
  return null;
}

function mapOrderRow(row: HoldOrderSqlRow): HoldOrderListRow {
  return {
    id: Number(row.id),
    userId: Number(row.userId),
    listId: row.listId == null ? null : Number(row.listId),
    listNameSnapshot: toNullableString(row.listNameSnapshot),
    factoryName: String(row.factoryName || "").trim(),
    itemCount: Number(row.itemCount || 0),
    remark: toNullableString(row.remark),
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  };
}

function mapOrderItemRow(row: HoldOrderItemSqlRow): HoldOrderItemDetail {
  return {
    id: Number(row.id),
    holdOrderId: Number(row.holdOrderId),
    productId: row.productId == null ? null : Number(row.productId),
    key: String(row.key || "").trim(),
    productNameSnapshot: String(row.productNameSnapshot || "").trim(),
    specSnapshot: toNullableString(row.specSnapshot),
    warehouseSnapshot: toNullableString(row.warehouseSnapshot),
    packCountPerUnit: toNullableString(row.packCountPerUnit),
    quantityTon: normalizePositiveNumber(row.quantityTon),
    quantityCase: normalizePositiveNumber(row.quantityCase),
    quantityPiece: toNullableInt(row.quantityPiece),
    unitPriceWithTax: toNullableNumber(row.unitPriceWithTax),
    unitPriceWithoutTax: toNullableNumber(row.unitPriceWithoutTax),
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  };
}

function normalizeCreateItems(items: HoldOrderCreatePayload["items"]) {
  return items
    .map((item) => ({
      key: String(item.key || "").trim(),
      productNameSnapshot: toNullableString(item.productNameSnapshot),
      specSnapshot: toNullableString(item.specSnapshot),
      warehouseSnapshot: toNullableString(item.warehouseSnapshot),
      packCountPerUnit: toNullableString(item.packCountPerUnit),
      quantityTon: normalizePositiveNumber(item.quantityTon),
      quantityCase: normalizePositiveNumber(item.quantityCase),
      quantityPiece: toNullableInt(item.quantityPiece),
      unitPriceWithTax: toNullableNumber(item.unitPriceWithTax),
      unitPriceWithoutTax: toNullableNumber(item.unitPriceWithoutTax),
    }))
    .filter(
      (item) =>
        item.key &&
        (item.quantityTon != null || item.quantityCase != null || item.quantityPiece != null)
    );
}

function normalizeUpdateItems(items: HoldOrderItemQuantityInput[]) {
  return items
    .map((item) => ({
      key: String(item.key || "").trim(),
      quantityTon: normalizePositiveNumber(item.quantityTon),
      quantityCase: normalizePositiveNumber(item.quantityCase),
      quantityPiece: toNullableInt(item.quantityPiece),
    }))
    .filter(
      (item) =>
        item.key &&
        (item.quantityTon != null || item.quantityCase != null || item.quantityPiece != null)
    );
}

export async function listHoldOrdersByUser(userId: number, listId?: number | null) {
  const rows = (await prisma.$queryRawUnsafe(
    `
      SELECT id, userId, listId, listNameSnapshot, factoryName, itemCount, remark, createdAt, updatedAt
      FROM hold_orders
      WHERE userId = ?
        AND (? IS NULL OR listId = ?)
      ORDER BY createdAt DESC, id DESC
    `,
    userId,
    listId ?? null,
    listId ?? null
  )) as HoldOrderSqlRow[];

  return rows.map(mapOrderRow);
}

export async function getHoldOrderDetailById(userId: number, holdOrderId: number) {
  const orderRows = (await prisma.$queryRawUnsafe(
    `
      SELECT id, userId, listId, listNameSnapshot, factoryName, itemCount, remark, createdAt, updatedAt
      FROM hold_orders
      WHERE id = ?
        AND userId = ?
      LIMIT 1
    `,
    holdOrderId,
    userId
  )) as HoldOrderSqlRow[];

  const orderRow = orderRows[0];
  if (!orderRow) return null;

  const itemRows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        id, holdOrderId, productId, \`key\`, productNameSnapshot, specSnapshot, warehouseSnapshot,
        packCountPerUnit, quantityTon, quantityCase, quantityPiece, unitPriceWithTax,
        unitPriceWithoutTax, createdAt, updatedAt
      FROM hold_order_items
      WHERE holdOrderId = ?
      ORDER BY id ASC
    `,
    holdOrderId
  )) as HoldOrderItemSqlRow[];

  return {
    ...mapOrderRow(orderRow),
    items: itemRows.map(mapOrderItemRow),
  } satisfies HoldOrderDetail;
}

export async function createHoldOrder(userId: number, payload: HoldOrderCreatePayload) {
  const listId = Number(payload.listId);
  if (!Number.isInteger(listId) || listId <= 0) {
    throw new Error("客户清单无效");
  }

  const factoryName = String(payload.factoryName || "").trim();
  if (!factoryName) {
    throw new Error("留货厂家不能为空");
  }

  const list = await findFavoriteListById(userId, listId);
  if (!list) {
    throw new Error("客户清单不存在");
  }

  const listResult = await listFavoriteListItems(userId, listId);
  const itemMap = new Map(listResult.items.map((item) => [item.key, item]));
  const normalizedItems = normalizeCreateItems(payload.items || []);

  if (!normalizedItems.length) {
    throw new Error("请至少选择一项商品");
  }

  for (const item of normalizedItems) {
    if (!itemMap.has(item.key)) {
      throw new Error("留货商品与当前清单不匹配");
    }
  }

  const holdOrderId = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(
      `
        INSERT INTO hold_orders
          (userId, listId, listNameSnapshot, factoryName, itemCount, remark, createdAt, updatedAt)
        VALUES
          (?, ?, ?, ?, ?, ?, NOW(), NOW())
      `,
      userId,
      listId,
      list.name,
      factoryName,
      normalizedItems.length,
      toNullableString(payload.remark)
    );

    const insertedRows = (await tx.$queryRawUnsafe(
      `
        SELECT LAST_INSERT_ID() AS id
      `
    )) as Array<{ id: number }>;

    const createdId = Number(insertedRows[0]?.id || 0);
    if (!createdId) {
      throw new Error("创建留货单失败");
    }

    for (const item of normalizedItems) {
      const source = itemMap.get(item.key);
      if (!source) continue;

      await tx.$executeRawUnsafe(
        `
          INSERT INTO hold_order_items
            (
              holdOrderId, productId, \`key\`, productNameSnapshot, specSnapshot, warehouseSnapshot,
              packCountPerUnit, quantityTon, quantityCase, quantityPiece, unitPriceWithTax,
              unitPriceWithoutTax, createdAt, updatedAt
            )
          VALUES
            (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
        `,
        createdId,
        source.productId,
        item.key,
        item.productNameSnapshot || source.productName || "未命名商品",
        item.specSnapshot || source.specification,
        item.warehouseSnapshot,
        item.packCountPerUnit,
        item.quantityTon,
        item.quantityCase,
        item.quantityPiece,
        item.unitPriceWithTax,
        item.unitPriceWithoutTax
      );
    }

    return createdId;
  });

  return getHoldOrderDetailById(userId, holdOrderId);
}

export async function updateHoldOrder(userId: number, holdOrderId: number, payload: HoldOrderUpdatePayload) {
  const existing = await getHoldOrderDetailById(userId, holdOrderId);
  if (!existing) {
    throw new Error("留货单不存在");
  }

  const nextFactoryName =
    payload.factoryName == null ? existing.factoryName : String(payload.factoryName).trim();
  if (!nextFactoryName) {
    throw new Error("留货厂家不能为空");
  }

  const normalizedItems = Array.isArray(payload.items) ? normalizeUpdateItems(payload.items) : null;
  if (normalizedItems && normalizedItems.length === 0) {
    throw new Error("请至少保留一项商品");
  }

  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(
      `
        UPDATE hold_orders
        SET factoryName = ?, remark = ?, updatedAt = NOW()
        WHERE id = ?
          AND userId = ?
      `,
      nextFactoryName,
      payload.remark == null ? existing.remark : toNullableString(payload.remark),
      holdOrderId,
      userId
    );

    if (normalizedItems) {
      const existingItemKeys = new Set(existing.items.map((item) => item.key));
      for (const item of normalizedItems) {
        if (!existingItemKeys.has(item.key)) {
          throw new Error("留货商品不存在");
        }
      }

      for (const item of normalizedItems) {
        await tx.$executeRawUnsafe(
          `
            UPDATE hold_order_items
            SET quantityTon = ?, quantityCase = ?, quantityPiece = ?, updatedAt = NOW()
            WHERE holdOrderId = ?
              AND \`key\` = ?
          `,
          item.quantityTon,
          item.quantityCase,
          item.quantityPiece,
          holdOrderId,
          item.key
        );
      }
    }
  });

  return getHoldOrderDetailById(userId, holdOrderId);
}

export async function deleteHoldOrder(userId: number, holdOrderId: number) {
  const existing = await getHoldOrderDetailById(userId, holdOrderId);
  if (!existing) {
    throw new Error("留货单不存在");
  }

  try {
    await prisma.$executeRawUnsafe(
      `
        DELETE FROM hold_orders
        WHERE id = ?
          AND userId = ?
      `,
      holdOrderId,
      userId
    );
  } catch (error) {
    const translatedMessage = translateHoldOrderDeleteError(error);
    if (translatedMessage) {
      throw new Error(translatedMessage);
    }
    throw error;
  }

  return { id: holdOrderId };
}
