// src/lib/loading-orders.ts

import { prisma } from "@/lib/prisma";
import { getMeasurementMode } from "@/lib/measurement-mode";
import { getHoldOrderDetailById } from "@/lib/hold-orders";
import {
  calculateLoadingOrderItemWeight,
  calculateLoadingOrderTotals,
} from "@/lib/loading-order-weight";
import { splitUnifiedKey } from "@/lib/pricing/unifiedSnapshot";
import { getBestQuoteMapByKeys } from "@/lib/pricing/snapshotReader";
import { resolveSteelWeight } from "@/lib/steelWeight";
import type {
  LoadingOrderDetail,
  LoadingOrderItemDetail,
  LoadingOrderItemQuantityInput,
  LoadingOrderUpdatePayload,
} from "@/types/loading-order";

type SqlDateValue = Date | string;

type LoadingOrderSqlRow = {
  id: number;
  userId: number;
  holdOrderId: number;
  listId: number | null;
  listNameSnapshot: string | null;
  factoryName: string;
  companyName: string | null;
  pickupPerson: string | null;
  truckPlate: string | null;
  itemCount: number;
  totalWeightKg: string | number | null;
  totalWeightTon: string | number | null;
  remark: string | null;
  createdAt: SqlDateValue;
  updatedAt: SqlDateValue;
};

type LoadingOrderItemSqlRow = {
  id: number;
  loadingOrderId: number;
  productId: number | null;
  key: string;
  productNameSnapshot: string;
  productType: string | null;
  measurementMode: string | null;
  specSnapshot: string | null;
  warehouseSnapshot: string | null;
  packCountPerUnit: string | null;
  quantityTon: string | number | null;
  quantityCase: string | number | null;
  quantityPiece: number | null;
  weightPerPieceKg: string | number | null;
  lineWeightKg: string | number | null;
  lineWeightTon: string | number | null;
  createdAt: SqlDateValue;
  updatedAt: SqlDateValue;
};

type NormalizedLoadingItem = {
  key: string;
  productId: number | null;
  productNameSnapshot: string;
  specSnapshot: string | null;
  warehouseSnapshot: string | null;
  packCountPerUnit: string | null;
  quantityTon: number | null;
  quantityCase: number | null;
  quantityPiece: number | null;
  weightPerPieceKg: number | null;
  lineWeightKg: number | null;
  lineWeightTon: number | null;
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

function buildCalcSpec(spec?: string | null, thickness?: string | null) {
  const specText = String(spec || "").trim();
  const thicknessText = String(thickness || "").trim();

  if (!specText) return "";
  if (!thicknessText) return specText;
  if (specText.includes(thicknessText)) return specText;
  return `${specText}*${thicknessText}`;
}

function deriveWeightPerPieceKgFromItem(params: {
  key: string;
  specSnapshot?: string | null;
  fallbackWeightPerPieceKg?: number | null;
  fallbackWeightPerMeter?: number | null;
  fallbackPieceLengthM?: number | null;
}) {
  const directPiece = normalizePositiveNumber(params.fallbackWeightPerPieceKg);
  if (directPiece != null) return directPiece;

  const fallbackMeter = normalizePositiveNumber(params.fallbackWeightPerMeter);
  const fallbackLength = normalizePositiveNumber(params.fallbackPieceLengthM);
  if (fallbackMeter != null && fallbackLength != null) {
    return Math.round(fallbackMeter * fallbackLength * 1000) / 1000;
  }

  try {
    const meta = splitUnifiedKey(params.key);
    if (!meta.productType) return null;

    const calcSpec = buildCalcSpec(meta.spec || params.specSnapshot, meta.thickness);
    if (!calcSpec) return null;

    const resolved = resolveSteelWeight({
      productType: meta.productType,
      spec: calcSpec,
    });

    if (!resolved || resolved.source === "pending") return null;
    if (resolved.kgPerPiece != null && resolved.kgPerPiece > 0) {
      return Math.round(resolved.kgPerPiece * 1000) / 1000;
    }
    if (
      resolved.kgPerMeter != null &&
      resolved.kgPerMeter > 0 &&
      resolved.defaultLengthMeter != null &&
      resolved.defaultLengthMeter > 0
    ) {
      return Math.round(resolved.kgPerMeter * resolved.defaultLengthMeter * 1000) / 1000;
    }
  } catch {
    return null;
  }

  return null;
}

function mapOrderRow(row: LoadingOrderSqlRow) {
  return {
    id: Number(row.id),
    userId: Number(row.userId),
    holdOrderId: Number(row.holdOrderId),
    listId: row.listId == null ? null : Number(row.listId),
    listNameSnapshot: toNullableString(row.listNameSnapshot),
    factoryName: String(row.factoryName || "").trim(),
    companyName: toNullableString(row.companyName),
    pickupPerson: toNullableString(row.pickupPerson),
    truckPlate: toNullableString(row.truckPlate),
    itemCount: Number(row.itemCount || 0),
    totalWeightKg: normalizePositiveNumber(row.totalWeightKg),
    totalWeightTon: normalizePositiveNumber(row.totalWeightTon),
    remark: toNullableString(row.remark),
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  };
}

function mapOrderItemRow(row: LoadingOrderItemSqlRow): LoadingOrderItemDetail {
  return {
    id: Number(row.id),
    loadingOrderId: Number(row.loadingOrderId),
    productId: row.productId == null ? null : Number(row.productId),
    key: String(row.key || "").trim(),
    productNameSnapshot: String(row.productNameSnapshot || "").trim(),
    productType: toNullableString(row.productType),
    measurementMode: getMeasurementMode({
      measurementMode: row.measurementMode,
      productType: row.productType,
      productName: row.productNameSnapshot,
    }),
    specSnapshot: toNullableString(row.specSnapshot),
    warehouseSnapshot: toNullableString(row.warehouseSnapshot),
    packCountPerUnit: toNullableString(row.packCountPerUnit),
    quantityTon: normalizePositiveNumber(row.quantityTon),
    quantityCase: normalizePositiveNumber(row.quantityCase),
    quantityPiece: toNullableInt(row.quantityPiece),
    weightPerPieceKg: normalizePositiveNumber(row.weightPerPieceKg),
    lineWeightKg: normalizePositiveNumber(row.lineWeightKg),
    lineWeightTon: normalizePositiveNumber(row.lineWeightTon),
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  };
}

function enrichLoadingOrderItem(item: LoadingOrderItemDetail) {
  const derivedWeightPerPieceKg =
    normalizePositiveNumber(item.weightPerPieceKg) ??
    deriveWeightPerPieceKgFromItem({
      key: item.key,
      specSnapshot: item.specSnapshot,
    });

  const recalculated = calculateLoadingOrderItemWeight({
    quantityTon: item.quantityTon,
    quantityCase: item.quantityCase,
    quantityPiece: item.quantityPiece,
    packCountPerUnit: item.packCountPerUnit,
    weightPerPieceKg: derivedWeightPerPieceKg,
  });

  return {
    ...item,
    weightPerPieceKg: derivedWeightPerPieceKg,
    lineWeightKg: recalculated.lineWeightKg ?? item.lineWeightKg,
    lineWeightTon: recalculated.lineWeightTon ?? item.lineWeightTon,
  };
}

async function getLoadingOrderRowByHoldOrderId(userId: number, holdOrderId: number) {
  const rows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        id, userId, holdOrderId, listId, listNameSnapshot, factoryName, companyName,
        pickupPerson, truckPlate, itemCount, totalWeightKg, totalWeightTon, remark,
        createdAt, updatedAt
      FROM loading_orders
      WHERE holdOrderId = ?
        AND userId = ?
      LIMIT 1
    `,
    holdOrderId,
    userId
  )) as LoadingOrderSqlRow[];

  return rows[0] || null;
}

function normalizeUpdateItems(items: LoadingOrderItemQuantityInput[]) {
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

async function buildInitialLoadingItems(userId: number, holdOrderId: number) {
  const holdOrder = await getHoldOrderDetailById(userId, holdOrderId);
  if (!holdOrder) {
    throw new Error("来源留货单不存在");
  }

  const quoteMap = await getBestQuoteMapByKeys(
    holdOrder.items.map((item) => item.key).filter(Boolean),
    { canSeeNet: true }
  );

  const items: NormalizedLoadingItem[] = holdOrder.items.map((item) => {
    const quote = quoteMap[item.key];
    const derivedWeightPerPiece = deriveWeightPerPieceKgFromItem({
      key: item.key,
      specSnapshot: item.specSnapshot,
      fallbackWeightPerPieceKg: quote?.weightPerPiece,
      fallbackWeightPerMeter: quote?.weightPerMeter,
      fallbackPieceLengthM: quote?.pieceLengthM,
    });

    const lineWeight = calculateLoadingOrderItemWeight({
      quantityTon: item.quantityTon,
      quantityCase: item.quantityCase,
      quantityPiece: item.quantityPiece,
      packCountPerUnit: item.packCountPerUnit,
      weightPerPieceKg: derivedWeightPerPiece,
    });

    return {
      key: item.key,
      productId: item.productId,
      productNameSnapshot: item.productNameSnapshot,
      specSnapshot: item.specSnapshot,
      warehouseSnapshot: item.warehouseSnapshot,
      packCountPerUnit: item.packCountPerUnit,
      quantityTon: item.quantityTon,
      quantityCase: item.quantityCase,
      quantityPiece: item.quantityPiece,
      weightPerPieceKg: lineWeight.weightPerPieceKg,
      lineWeightKg: lineWeight.lineWeightKg,
      lineWeightTon: lineWeight.lineWeightTon,
    };
  });

  return { holdOrder, items };
}

function recalculateExistingItems(
  existingItems: LoadingOrderItemDetail[],
  updates: Array<{ key: string; quantityTon: number | null; quantityCase: number | null; quantityPiece: number | null }>
) {
  const updateMap = new Map(updates.map((item) => [item.key, item]));

  return existingItems.map((item) => {
    const patch = updateMap.get(item.key);
    const quantityTon = patch ? patch.quantityTon : item.quantityTon;
    const quantityCase = patch ? patch.quantityCase : item.quantityCase;
    const quantityPiece = patch ? patch.quantityPiece : item.quantityPiece;
    const lineWeight = calculateLoadingOrderItemWeight({
      quantityTon,
      quantityCase,
      quantityPiece,
      packCountPerUnit: item.packCountPerUnit,
      weightPerPieceKg: item.weightPerPieceKg,
    });

    return {
      ...item,
      quantityTon,
      quantityCase,
      quantityPiece,
      weightPerPieceKg: lineWeight.weightPerPieceKg,
      lineWeightKg: lineWeight.lineWeightKg,
      lineWeightTon: lineWeight.lineWeightTon,
    };
  });
}

export async function getLoadingOrderDetailById(userId: number, loadingOrderId: number) {
  const orderRows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        id, userId, holdOrderId, listId, listNameSnapshot, factoryName, companyName,
        pickupPerson, truckPlate, itemCount, totalWeightKg, totalWeightTon, remark,
        createdAt, updatedAt
      FROM loading_orders
      WHERE id = ?
        AND userId = ?
      LIMIT 1
    `,
    loadingOrderId,
    userId
  )) as LoadingOrderSqlRow[];

  const orderRow = orderRows[0];
  if (!orderRow) return null;

  const itemRows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        loi.id,
        loi.loadingOrderId,
        loi.productId,
        loi.\`key\`,
        loi.productNameSnapshot,
        p.productType AS productType,
        p.measurement_mode AS measurementMode,
        loi.specSnapshot,
        loi.warehouseSnapshot,
        loi.packCountPerUnit,
        loi.quantityTon,
        loi.quantityCase,
        loi.quantityPiece,
        loi.weightPerPieceKg,
        loi.lineWeightKg,
        loi.lineWeightTon,
        loi.createdAt,
        loi.updatedAt
      FROM loading_order_items loi
      LEFT JOIN product p ON p.id = loi.productId
      WHERE loadingOrderId = ?
      ORDER BY loi.id ASC
    `,
    loadingOrderId
  )) as LoadingOrderItemSqlRow[];

  const items = itemRows.map((row) => enrichLoadingOrderItem(mapOrderItemRow(row)));
  const baseOrder = mapOrderRow(orderRow);
  const totals = calculateLoadingOrderTotals(items);

  return {
    ...baseOrder,
    totalWeightKg: totals.totalWeightKg ?? baseOrder.totalWeightKg,
    totalWeightTon: totals.totalWeightTon ?? baseOrder.totalWeightTon,
    items,
  } satisfies LoadingOrderDetail;
}

export async function createOrGetLoadingOrderFromHoldOrder(userId: number, holdOrderId: number) {
  const existing = await getLoadingOrderRowByHoldOrderId(userId, holdOrderId);
  if (existing) {
    return getLoadingOrderDetailById(userId, Number(existing.id));
  }

  const { holdOrder, items } = await buildInitialLoadingItems(userId, holdOrderId);
  const totals = calculateLoadingOrderTotals(items);

  const loadingOrderId = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(
      `
        INSERT INTO loading_orders
          (
            userId, holdOrderId, listId, listNameSnapshot, factoryName,
            companyName, pickupPerson, truckPlate, itemCount,
            totalWeightKg, totalWeightTon, remark, createdAt, updatedAt
          )
        VALUES
          (?, ?, ?, ?, ?, NULL, NULL, NULL, ?, ?, ?, ?, NOW(), NOW())
      `,
      userId,
      holdOrder.id,
      holdOrder.listId,
      holdOrder.listNameSnapshot,
      holdOrder.factoryName,
      items.length,
      totals.totalWeightKg,
      totals.totalWeightTon,
      holdOrder.remark
    );

    const insertedRows = (await tx.$queryRawUnsafe(`SELECT LAST_INSERT_ID() AS id`)) as Array<{ id: number }>;
    const createdId = Number(insertedRows[0]?.id || 0);
    if (!createdId) {
      throw new Error("创建装车单失败");
    }

    for (const item of items) {
      await tx.$executeRawUnsafe(
        `
          INSERT INTO loading_order_items
            (
              loadingOrderId, productId, \`key\`, productNameSnapshot, specSnapshot, warehouseSnapshot,
              packCountPerUnit, quantityTon, quantityCase, quantityPiece, weightPerPieceKg,
              lineWeightKg, lineWeightTon, createdAt, updatedAt
            )
          VALUES
            (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
        `,
        createdId,
        item.productId,
        item.key,
        item.productNameSnapshot,
        item.specSnapshot,
        item.warehouseSnapshot,
        item.packCountPerUnit,
        item.quantityTon,
        item.quantityCase,
        item.quantityPiece,
        item.weightPerPieceKg,
        item.lineWeightKg,
        item.lineWeightTon
      );
    }

    return createdId;
  });

  return getLoadingOrderDetailById(userId, loadingOrderId);
}

export async function updateLoadingOrder(
  userId: number,
  loadingOrderId: number,
  payload: LoadingOrderUpdatePayload
) {
  const existing = await getLoadingOrderDetailById(userId, loadingOrderId);
  if (!existing) {
    throw new Error("装车单不存在");
  }

  const normalizedItems = Array.isArray(payload.items) ? normalizeUpdateItems(payload.items) : null;
  if (normalizedItems && normalizedItems.length === 0) {
    throw new Error("请至少保留一项商品");
  }

  const nextItems = normalizedItems ? recalculateExistingItems(existing.items, normalizedItems) : existing.items;
  const totals = calculateLoadingOrderTotals(nextItems);

  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(
      `
        UPDATE loading_orders
        SET companyName = ?, pickupPerson = ?, truckPlate = ?, remark = ?,
            totalWeightKg = ?, totalWeightTon = ?, updatedAt = NOW()
        WHERE id = ?
          AND userId = ?
      `,
      payload.companyName == null ? existing.companyName : toNullableString(payload.companyName),
      payload.pickupPerson == null ? existing.pickupPerson : toNullableString(payload.pickupPerson),
      payload.truckPlate == null ? existing.truckPlate : toNullableString(payload.truckPlate),
      payload.remark == null ? existing.remark : toNullableString(payload.remark),
      totals.totalWeightKg,
      totals.totalWeightTon,
      loadingOrderId,
      userId
    );

    if (normalizedItems) {
      const existingItemKeys = new Set(existing.items.map((item) => item.key));
      for (const item of normalizedItems) {
        if (!existingItemKeys.has(item.key)) {
          throw new Error("装车商品不存在");
        }
      }

      for (const item of nextItems) {
        await tx.$executeRawUnsafe(
          `
            UPDATE loading_order_items
            SET quantityTon = ?, quantityCase = ?, quantityPiece = ?, weightPerPieceKg = ?,
                lineWeightKg = ?, lineWeightTon = ?, updatedAt = NOW()
            WHERE loadingOrderId = ?
              AND \`key\` = ?
          `,
          item.quantityTon,
          item.quantityCase,
          item.quantityPiece,
          item.weightPerPieceKg,
          item.lineWeightKg,
          item.lineWeightTon,
          loadingOrderId,
          item.key
        );
      }
    }
  });

  return getLoadingOrderDetailById(userId, loadingOrderId);
}

export async function deleteLoadingOrder(userId: number, loadingOrderId: number) {
  const existing = await getLoadingOrderDetailById(userId, loadingOrderId);
  if (!existing) {
    throw new Error("装车单不存在");
  }

  await prisma.$executeRawUnsafe(
    `
      DELETE FROM loading_orders
      WHERE id = ?
        AND userId = ?
    `,
    loadingOrderId,
    userId
  );

  return {
    id: loadingOrderId,
    holdOrderId: existing.holdOrderId,
  };
}
