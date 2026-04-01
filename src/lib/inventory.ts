// src/lib/inventory.ts

import { getHoldOrderDetailById } from "@/lib/hold-orders";
import { prisma } from "@/lib/prisma";
import type {
  InventoryConvertPayload,
  InventoryConversionRow,
  InventoryDetail,
  InventoryRow,
  InventoryUpdatePayload,
} from "@/types/inventory";

type SqlDateValue = Date | string;

type InventorySqlRow = {
  id: number;
  userId: number;
  contractId: number | null;
  holdOrderId: number | null;
  sourceType: string;
  sourceId: number | null;
  productName: string;
  productCategory: string | null;
  originalSpec: string | null;
  currentSpec: string | null;
  thickness: string | null;
  quantity: string | number;
  unit: string;
  weight: string | number | null;
  pieceCount: number | null;
  isConverted: boolean | number;
  createdAt: SqlDateValue;
  updatedAt: SqlDateValue;
  contractNoSnapshot?: string | null;
  buyerNameSnapshot?: string | null;
  holdFactoryName?: string | null;
  supplierNameSnapshot?: string | null;
  purchaseOrderId?: number | null;
};

type InventoryConversionSqlRow = {
  id: number;
  fromInventoryId: number;
  toInventoryId: number;
  sourceSpec: string | null;
  targetSpec: string | null;
  convertQuantity: string | number;
  lossQuantity: string | number;
  createdAt: SqlDateValue;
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

let holdOrderSupplierColumnExistsCache: boolean | null = null;

async function hasHoldOrderSupplierColumn() {
  if (holdOrderSupplierColumnExistsCache != null) return holdOrderSupplierColumnExistsCache;
  try {
    const rows = (await prisma.$queryRawUnsafe(
      `SHOW COLUMNS FROM hold_orders LIKE 'supplier_name_snapshot'`
    )) as Array<{ Field?: string }>;
    holdOrderSupplierColumnExistsCache = rows.length > 0;
  } catch {
    holdOrderSupplierColumnExistsCache = false;
  }
  return holdOrderSupplierColumnExistsCache;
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

function parseThicknessFromSpec(spec: string | null) {
  const text = String(spec || "").trim();
  if (!text) return null;
  const matched = text.match(/[xX*×]([0-9]+(?:\.[0-9]+)?)/);
  return matched?.[1] || null;
}

function mapInventoryRow(row: InventorySqlRow): InventoryRow {
  return {
    id: Number(row.id),
    userId: Number(row.userId),
    contractId: row.contractId == null ? null : Number(row.contractId),
    holdOrderId: row.holdOrderId == null ? null : Number(row.holdOrderId),
    sourceType: String(row.sourceType || "").trim(),
    sourceId: row.sourceId == null ? null : Number(row.sourceId),
    productName: String(row.productName || "").trim(),
    productCategory: toNullableString(row.productCategory),
    originalSpec: toNullableString(row.originalSpec),
    currentSpec: toNullableString(row.currentSpec),
    thickness: toNullableString(row.thickness),
    quantity: round3(Number(row.quantity || 0)),
    unit: String(row.unit || "").trim(),
    weight: toNullableNumber(row.weight),
    pieceCount: row.pieceCount == null ? null : Number(row.pieceCount),
    isConverted: Boolean(row.isConverted),
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  };
}

function mapConversionRow(row: InventoryConversionSqlRow): InventoryConversionRow {
  return {
    id: Number(row.id),
    fromInventoryId: Number(row.fromInventoryId),
    toInventoryId: Number(row.toInventoryId),
    sourceSpec: toNullableString(row.sourceSpec),
    targetSpec: toNullableString(row.targetSpec),
    convertQuantity: round3(Number(row.convertQuantity || 0)),
    lossQuantity: round3(Number(row.lossQuantity || 0)),
    createdAt: toIsoString(row.createdAt),
  };
}

async function loadConversionRows(params: { field: "from_inventory_id" | "to_inventory_id"; inventoryId: number }) {
  try {
    const rows = (await prisma.$queryRawUnsafe(
      `
        SELECT
          id,
          from_inventory_id AS fromInventoryId,
          to_inventory_id AS toInventoryId,
          source_spec AS sourceSpec,
          target_spec AS targetSpec,
          convert_quantity AS convertQuantity,
          loss_quantity AS lossQuantity,
          created_at AS createdAt
        FROM inventory_conversions
        WHERE ${params.field} = ?
        ORDER BY id DESC
      `,
      params.inventoryId
    )) as InventoryConversionSqlRow[];

    return rows.map(mapConversionRow);
  } catch (error) {
    if (!isMissingColumnOrTable(error)) throw error;
    return [];
  }
}

async function loadPurchaseOrderIdByInventory(userId: number, inventoryId: number) {
  try {
    const rows = (await prisma.$queryRawUnsafe(
      `
        SELECT id
        FROM purchase_orders
        WHERE user_id = ? AND inventory_id = ?
        ORDER BY id DESC
        LIMIT 1
      `,
      userId,
      inventoryId
    )) as Array<{ id: number | null }>;

    return rows[0]?.id == null ? null : Number(rows[0].id);
  } catch (error) {
    if (!isMissingColumnOrTable(error)) throw error;
    return null;
  }
}

async function attachPurchaseOrderIds(userId: number, rows: InventoryRow[]) {
  return Promise.all(
    rows.map(async (row) => ({
      ...row,
      purchaseOrderId: await loadPurchaseOrderIdByInventory(userId, row.id),
    }))
  );
}

function buildWeightAndPieceCount(params: {
  unit: string;
  quantityTon: number | null;
  quantityPiece: number | null;
  quantityCase: number | null;
}) {
  const unit = params.unit;
  if (unit === "吨") {
    return {
      quantity: params.quantityTon || 0,
      weight: params.quantityTon,
      pieceCount: params.quantityPiece,
    };
  }
  if (unit === "支") {
    return {
      quantity: params.quantityPiece || 0,
      weight: params.quantityTon,
      pieceCount: params.quantityPiece,
    };
  }
  return {
    quantity: params.quantityCase || 0,
    weight: params.quantityTon,
    pieceCount: params.quantityPiece,
  };
}

export async function listInventories(userId: number, params?: { contractId?: number | null; holdOrderId?: number | null }) {
  try {
    const rows = (await prisma.$queryRawUnsafe(
      `
        SELECT
          id,
          user_id AS userId,
          contract_id AS contractId,
          hold_order_id AS holdOrderId,
          source_type AS sourceType,
          source_id AS sourceId,
          product_name AS productName,
          product_category AS productCategory,
          original_spec AS originalSpec,
          current_spec AS currentSpec,
          thickness,
          quantity,
          unit,
          weight,
          piece_count AS pieceCount,
          is_converted AS isConverted,
          created_at AS createdAt,
          updated_at AS updatedAt
        FROM inventories
        WHERE user_id = ?
          AND (? IS NULL OR contract_id = ?)
          AND (? IS NULL OR hold_order_id = ?)
        ORDER BY created_at DESC, id DESC
      `,
      userId,
      params?.contractId ?? null,
      params?.contractId ?? null,
      params?.holdOrderId ?? null,
      params?.holdOrderId ?? null
    )) as InventorySqlRow[];

    return attachPurchaseOrderIds(userId, rows.map(mapInventoryRow));
  } catch (error) {
    if (!isMissingColumnOrTable(error)) throw error;
    return [];
  }
}

export async function listInventoriesByContractId(userId: number, contractId?: number | null) {
  return listInventories(userId, { contractId });
}

export async function getInventoryById(userId: number, inventoryId: number): Promise<InventoryDetail | null> {
  try {
    const hasSupplierColumn = await hasHoldOrderSupplierColumn();
    const rows = (await prisma.$queryRawUnsafe(
      `
        SELECT
          i.id,
          i.user_id AS userId,
          i.contract_id AS contractId,
          i.hold_order_id AS holdOrderId,
          i.source_type AS sourceType,
          i.source_id AS sourceId,
          i.product_name AS productName,
          i.product_category AS productCategory,
          i.original_spec AS originalSpec,
          i.current_spec AS currentSpec,
          i.thickness,
          i.quantity,
          i.unit,
          i.weight,
          i.piece_count AS pieceCount,
          i.is_converted AS isConverted,
          i.created_at AS createdAt,
          i.updated_at AS updatedAt,
          ho.contract_no_snapshot AS contractNoSnapshot,
          ho.buyer_name_snapshot AS buyerNameSnapshot,
          ho.factoryName AS holdFactoryName,
          ${hasSupplierColumn ? "ho.supplier_name_snapshot" : "NULL"} AS supplierNameSnapshot
        FROM inventories i
        LEFT JOIN hold_orders ho ON ho.id = i.hold_order_id
        WHERE i.id = ? AND i.user_id = ?
        LIMIT 1
      `,
      inventoryId,
      userId
    )) as InventorySqlRow[];

    const row = rows[0];
    if (!row) return null;

    return {
      ...mapInventoryRow(row),
      contractNoSnapshot: toNullableString(row.contractNoSnapshot),
      buyerNameSnapshot: toNullableString(row.buyerNameSnapshot),
      holdFactoryName: toNullableString(row.holdFactoryName),
      supplierNameSnapshot: toNullableString(row.supplierNameSnapshot),
      purchaseOrderId: await loadPurchaseOrderIdByInventory(userId, inventoryId),
      conversionsFrom: await loadConversionRows({ field: "from_inventory_id", inventoryId }),
      conversionsTo: await loadConversionRows({ field: "to_inventory_id", inventoryId }),
    };
  } catch (error) {
    if (!isMissingColumnOrTable(error)) throw error;
    return null;
  }
}

export async function createInventoryFromHoldOrder(userId: number, holdOrderId: number) {
  const existing = await listInventoriesByHoldOrder(userId, holdOrderId);
  if (existing.length > 0) {
    return {
      inventory: existing[0],
      createdCount: 0,
      reused: true,
    };
  }

  const holdOrder = await getHoldOrderDetailById(userId, holdOrderId);
  if (!holdOrder) {
    throw new Error("留货单不存在");
  }
  if (!holdOrder.contractOrderId) {
    throw new Error("留货单缺少合同，不能建立库存");
  }

  const createdIds = await prisma.$transaction(async (tx) => {
    const ids: number[] = [];
    for (const item of holdOrder.items) {
      const unit = item.quantityTon != null ? "吨" : item.quantityPiece != null ? "支" : item.quantityCase != null ? "件" : "吨";
      const normalized = buildWeightAndPieceCount({
        unit,
        quantityTon: item.quantityTon,
        quantityPiece: item.quantityPiece,
        quantityCase: item.quantityCase,
      });
      if (normalized.quantity <= 0) continue;

      await tx.$executeRawUnsafe(
        `
          INSERT INTO inventories (
            user_id,
            contract_id,
            hold_order_id,
            source_type,
            source_id,
            product_name,
            product_category,
            original_spec,
            current_spec,
            thickness,
            quantity,
            unit,
            weight,
            piece_count,
            is_converted,
            created_at,
            updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
        `,
        userId,
        holdOrder.contractOrderId,
        holdOrder.id,
        "hold_order",
        holdOrder.id,
        item.productNameSnapshot,
        item.productCategorySnapshot || item.productNameSnapshot,
        item.originalSpecSnapshot || item.specSnapshot,
        item.specSnapshot || item.originalSpecSnapshot,
        item.thicknessSnapshot || parseThicknessFromSpec(item.originalSpecSnapshot || item.specSnapshot),
        normalized.quantity,
        unit,
        normalized.weight,
        normalized.pieceCount,
        0
      );

      const rows = (await tx.$queryRawUnsafe(`SELECT LAST_INSERT_ID() AS id`)) as Array<{
        id: bigint | number;
      }>;
      ids.push(Number(rows[0]?.id || 0));
    }
    return ids.filter((id) => id > 0);
  });

  if (!createdIds.length) {
    throw new Error("留货单没有可建立库存的数量");
  }

  const inventory = await getInventoryById(userId, createdIds[0]);
  if (!inventory) {
    throw new Error("库存建立失败");
  }

  return {
    inventory,
    inventoryIds: createdIds,
    createdCount: createdIds.length,
    reused: false,
  };
}

export async function listInventoriesByHoldOrder(userId: number, holdOrderId: number) {
  return listInventories(userId, { holdOrderId });
}

export async function updateInventory(userId: number, inventoryId: number, payload: InventoryUpdatePayload) {
  const existing = await getInventoryById(userId, inventoryId);
  if (!existing) throw new Error("库存不存在");

  const nextSpec =
    payload.currentSpec === undefined
      ? existing.currentSpec
      : toNullableString(payload.currentSpec) || existing.currentSpec;
  const nextQuantity =
    payload.quantity === undefined || payload.quantity == null
      ? existing.quantity
      : round3(Number(payload.quantity));

  if (!nextSpec) throw new Error("规格不能为空");
  if (!Number.isFinite(nextQuantity) || nextQuantity <= 0) {
    throw new Error("库存数量必须大于 0");
  }

  const nextWeight = existing.unit === "吨" ? nextQuantity : existing.weight;
  const nextPieceCount =
    existing.unit === "支" ? Math.max(0, Math.round(nextQuantity)) : existing.pieceCount;

  await prisma.$executeRawUnsafe(
    `
      UPDATE inventories
      SET current_spec = ?, quantity = ?, weight = ?, piece_count = ?, updated_at = NOW()
      WHERE id = ? AND user_id = ?
    `,
    nextSpec,
    nextQuantity,
    nextWeight,
    nextPieceCount,
    inventoryId,
    userId
  );

  return getInventoryById(userId, inventoryId);
}

export async function deleteInventory(userId: number, inventoryId: number) {
  const existing = await getInventoryById(userId, inventoryId);
  if (!existing) throw new Error("库存不存在");

  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(
      `DELETE FROM inventory_conversions WHERE from_inventory_id = ? OR to_inventory_id = ?`,
      inventoryId,
      inventoryId
    );
    await tx.$executeRawUnsafe(`DELETE FROM inventories WHERE id = ? AND user_id = ?`, inventoryId, userId);
  });

  return { ok: true };
}

export async function convertInventory(userId: number, payload: InventoryConvertPayload) {
  const inventoryId = Number(payload.inventoryId);
  const convertQuantity = round3(Number(payload.convertQuantity || 0));
  const lossQuantity = round3(Number(payload.lossQuantity || 0));
  const targetSpec = String(payload.targetSpec || "").trim();

  if (!Number.isInteger(inventoryId) || inventoryId <= 0) {
    throw new Error("库存 ID 无效");
  }
  if (!targetSpec) {
    throw new Error("目标规格不能为空");
  }
  if (!Number.isFinite(convertQuantity) || convertQuantity <= 0) {
    throw new Error("转换数量必须大于 0");
  }
  if (!Number.isFinite(lossQuantity) || lossQuantity < 0) {
    throw new Error("损耗数量不能小于 0");
  }

  const existing = await getInventoryById(userId, inventoryId);
  if (!existing) {
    throw new Error("库存不存在");
  }
  if (convertQuantity > existing.quantity + 0.0001) {
    throw new Error("转换数量不能大于当前库存");
  }
  const nextQuantity = round3(convertQuantity - lossQuantity);
  if (nextQuantity <= 0) {
    throw new Error("转换后库存必须大于 0");
  }

  const result = await prisma.$transaction(async (tx) => {
    const sourceRemainingQuantity = round3(existing.quantity - convertQuantity);
    const sourceRemainingWeight =
      existing.weight == null ? null : round3(Math.max(0, existing.weight - convertQuantity));
    const sourceRemainingPieceCount =
      existing.pieceCount == null
        ? null
        : Math.max(0, Math.round(existing.pieceCount - (existing.unit === "支" ? convertQuantity : 0)));

    await tx.$executeRawUnsafe(
      `
        UPDATE inventories
        SET quantity = ?, weight = ?, piece_count = ?, is_converted = 1, updated_at = NOW()
        WHERE id = ? AND user_id = ?
      `,
      sourceRemainingQuantity,
      sourceRemainingWeight,
      sourceRemainingPieceCount,
      inventoryId,
      userId
    );

    const convertedWeight = existing.unit === "吨" ? nextQuantity : existing.weight == null ? null : nextQuantity;
    const convertedPieceCount = existing.unit === "支" ? Math.round(nextQuantity) : null;
    await tx.$executeRawUnsafe(
      `
        INSERT INTO inventories (
          user_id,
          contract_id,
          hold_order_id,
          source_type,
          source_id,
          product_name,
          product_category,
          original_spec,
          current_spec,
          thickness,
          quantity,
          unit,
          weight,
          piece_count,
          is_converted,
          created_at,
          updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, NOW(), NOW())
      `,
      existing.userId,
      existing.contractId,
      existing.holdOrderId,
      "inventory_conversion",
      existing.id,
      existing.productName,
      existing.productCategory,
      existing.originalSpec,
      targetSpec,
      existing.thickness,
      nextQuantity,
      existing.unit,
      convertedWeight,
      convertedPieceCount
    );

    const newRows = (await tx.$queryRawUnsafe(`SELECT LAST_INSERT_ID() AS id`)) as Array<{
      id: bigint | number;
    }>;
    const toInventoryId = Number(newRows[0]?.id || 0);

    await tx.$executeRawUnsafe(
      `
        INSERT INTO inventory_conversions (
          from_inventory_id,
          to_inventory_id,
          source_spec,
          target_spec,
          convert_quantity,
          loss_quantity,
          created_at
        ) VALUES (?, ?, ?, ?, ?, ?, NOW())
      `,
      existing.id,
      toInventoryId,
      existing.currentSpec,
      targetSpec,
      convertQuantity,
      lossQuantity
    );

    return toInventoryId;
  });

  const inventory = await getInventoryById(userId, result);
  if (!inventory) {
    throw new Error("型号转换失败");
  }
  return inventory;
}
