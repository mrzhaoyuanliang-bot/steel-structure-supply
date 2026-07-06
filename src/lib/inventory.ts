// src/lib/inventory.ts

import { toBusinessIsoString } from "@/lib/date";
import { getHoldOrderDetailById } from "@/lib/hold-orders";
import { prisma } from "@/lib/prisma";
import type {
  InventoryConvertPayload,
  InventoryConversionRow,
  InventoryDetail,
  InventoryLoadingOrderRef,
  InventoryRow,
  InventoryUpdatePayload,
} from "@/types/inventory";

type SqlDateValue = Date | string;
type SqlExecutor = {
  $queryRawUnsafe: (query: string, ...values: unknown[]) => Promise<unknown>;
  $executeRawUnsafe: (query: string, ...values: unknown[]) => Promise<unknown>;
};
type SqlQueryExecutor = Pick<SqlExecutor, "$queryRawUnsafe">;
type InventoryWriteOptions = {
  executor?: SqlExecutor;
};

type InventorySqlRow = {
  id: number;
  inventoryBatchNo?: string | null;
  userId: number;
  contractId: number | null;
  holdOrderId: number | null;
  holdOrderItemId?: number | null;
  sourceType: string;
  sourceId: number | null;
  sourceItemKey?: string | null;
  productName: string;
  productCategory: string | null;
  originalSpec: string | null;
  currentSpec: string | null;
  thickness: string | null;
  sourceQuantity?: string | number | null;
  availableQuantity?: string | number | null;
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

type InventoryLoadingOrderSqlRow = {
  id: number;
  contractNoSnapshot: string | null;
  factoryName: string | null;
  itemCount: number | null;
  totalWeightTon: string | number | null;
  isDelivered: number | boolean | null;
  deliveryOrderId: number | null;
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
  return toBusinessIsoString(value) || new Date().toISOString();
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

async function writeInventoryActionLog(
  userId: number,
  action: string,
  detail: string,
  executor: SqlExecutor = prisma
) {
  try {
    await executor.$executeRawUnsafe(
      `
        INSERT INTO operationlog (admin, action, detail, createdAt)
        VALUES (?, ?, ?, NOW())
      `,
      String(userId),
      action,
      detail
    );
  } catch {
    // ignore logging failures
  }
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
    inventoryBatchNo: toNullableString(row.inventoryBatchNo),
    userId: Number(row.userId),
    contractId: row.contractId == null ? null : Number(row.contractId),
    holdOrderId: row.holdOrderId == null ? null : Number(row.holdOrderId),
    holdOrderItemId: row.holdOrderItemId == null ? null : Number(row.holdOrderItemId),
    sourceType: String(row.sourceType || "").trim(),
    sourceId: row.sourceId == null ? null : Number(row.sourceId),
    sourceItemKey: toNullableString(row.sourceItemKey),
    productName: String(row.productName || "").trim(),
    productCategory: toNullableString(row.productCategory),
    originalSpec: toNullableString(row.originalSpec),
    currentSpec: toNullableString(row.currentSpec),
    thickness: toNullableString(row.thickness),
    sourceQuantity: toNullableNumber(row.sourceQuantity),
    availableQuantity: toNullableNumber(row.availableQuantity),
    quantity: round3(Number(row.quantity || 0)),
    unit: String(row.unit || "").trim(),
    weight: toNullableNumber(row.weight),
    pieceCount: row.pieceCount == null ? null : Number(row.pieceCount),
    isConverted: Boolean(row.isConverted),
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
    contractNoSnapshot: toNullableString(row.contractNoSnapshot),
    buyerNameSnapshot: toNullableString(row.buyerNameSnapshot),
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

function mapLoadingOrderRef(row: InventoryLoadingOrderSqlRow): InventoryLoadingOrderRef {
  return {
    id: Number(row.id),
    contractNoSnapshot: toNullableString(row.contractNoSnapshot),
    factoryName: toNullableString(row.factoryName),
    itemCount: Number(row.itemCount || 0),
    totalWeightTon: toNullableNumber(row.totalWeightTon),
    isDelivered: Boolean(row.isDelivered),
    deliveryOrderId: row.deliveryOrderId == null ? null : Number(row.deliveryOrderId),
    createdAt: toIsoString(row.createdAt),
  };
}

async function loadConversionRows(params: {
  field: "from_inventory_id" | "to_inventory_id";
  inventoryId: number;
  executor?: SqlQueryExecutor;
}) {
  try {
    const executor = params.executor ?? prisma;
    const rows = (await executor.$queryRawUnsafe(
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

async function loadLoadingOrderRefsByInventory(
  userId: number,
  inventoryId: number,
  executor: SqlQueryExecutor = prisma
): Promise<InventoryLoadingOrderRef[]> {
  try {
    const rows = (await executor.$queryRawUnsafe(
      `
        SELECT
          lo.id,
          lo.contract_no_snapshot AS contractNoSnapshot,
          lo.factoryName,
          lo.itemCount,
          lo.totalWeightTon,
          CASE WHEN MAX(dolo.delivery_order_id) IS NULL THEN 0 ELSE 1 END AS isDelivered,
          MAX(dolo.delivery_order_id) AS deliveryOrderId,
          lo.createdAt
        FROM loading_orders lo
        INNER JOIN loading_order_items loi ON loi.loadingOrderId = lo.id
        LEFT JOIN delivery_order_loading_orders dolo ON dolo.loading_order_id = lo.id
        WHERE lo.userId = ?
          AND loi.source_inventory_id = ?
        GROUP BY
          lo.id,
          lo.contract_no_snapshot,
          lo.factoryName,
          lo.itemCount,
          lo.totalWeightTon,
          lo.createdAt
        ORDER BY lo.createdAt DESC, lo.id DESC
      `,
      userId,
      inventoryId
    )) as InventoryLoadingOrderSqlRow[];

    return rows.map(mapLoadingOrderRef);
  } catch (error) {
    if (!isMissingColumnOrTable(error)) throw error;
    return [];
  }
}

async function loadPurchaseOrderIdByInventory(
  userId: number,
  inventoryId: number,
  executor: SqlQueryExecutor = prisma
) {
  try {
    const rows = (await executor.$queryRawUnsafe(
      `
        SELECT po.id
        FROM purchase_orders po
        LEFT JOIN purchase_order_items poi ON poi.purchase_order_id = po.id
        WHERE po.user_id = ?
          AND (po.inventory_id = ? OR poi.source_inventory_id = ?)
        ORDER BY id DESC
        LIMIT 1
      `,
      userId,
      inventoryId,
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

function mergeSourceType(current: string, incoming: string) {
  const currentType = String(current || "").trim();
  const incomingType = String(incoming || "").trim();
  if (!currentType) return incomingType || "inventory";
  if (!incomingType) return currentType;
  if (currentType === incomingType) return currentType;
  return "mixed_inventory";
}

export async function listInventories(
  userId: number,
  params?: { contractId?: number | null; holdOrderId?: number | null }
) {
  try {
    const isGeneralInventoryView = !params?.contractId && !params?.holdOrderId;
    const rows = (await prisma.$queryRawUnsafe(
      `
        SELECT
          i.id,
          i.inventory_batch_no AS inventoryBatchNo,
          i.user_id AS userId,
          i.contract_id AS contractId,
          i.hold_order_id AS holdOrderId,
          i.hold_order_item_id AS holdOrderItemId,
          i.source_type AS sourceType,
          i.source_id AS sourceId,
          i.source_item_key AS sourceItemKey,
          i.product_name AS productName,
          i.product_category AS productCategory,
          i.original_spec AS originalSpec,
          i.current_spec AS currentSpec,
          i.thickness,
          i.source_quantity AS sourceQuantity,
          i.available_quantity AS availableQuantity,
          i.quantity,
          i.unit,
          i.weight,
          i.piece_count AS pieceCount,
          i.is_converted AS isConverted,
          i.created_at AS createdAt,
          i.updated_at AS updatedAt,
          ho.contract_no_snapshot AS contractNoSnapshot,
          ho.buyer_name_snapshot AS buyerNameSnapshot
        FROM inventories i
        LEFT JOIN hold_orders ho ON ho.id = i.hold_order_id
        WHERE i.user_id = ?
          AND (? IS NULL OR i.contract_id = ?)
          AND (? IS NULL OR i.hold_order_id = ?)
          AND (
            ? = 0
            OR i.contract_id IS NULL
            OR NOT EXISTS (
              SELECT 1
              FROM contract_closures cc
              WHERE cc.contract_order_id = i.contract_id
            )
          )
        ORDER BY i.created_at DESC, i.id DESC
      `,
      userId,
      params?.contractId ?? null,
      params?.contractId ?? null,
      params?.holdOrderId ?? null,
      params?.holdOrderId ?? null,
      isGeneralInventoryView ? 1 : 0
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

export async function getInventoryById(
  userId: number,
  inventoryId: number,
  executor: SqlQueryExecutor = prisma
): Promise<InventoryDetail | null> {
  try {
    const hasSupplierColumn = await hasHoldOrderSupplierColumn();
    const rows = (await executor.$queryRawUnsafe(
      `
        SELECT
          i.id,
          i.inventory_batch_no AS inventoryBatchNo,
          i.user_id AS userId,
          i.contract_id AS contractId,
          i.hold_order_id AS holdOrderId,
          i.hold_order_item_id AS holdOrderItemId,
          i.source_type AS sourceType,
          i.source_id AS sourceId,
          i.source_item_key AS sourceItemKey,
          i.product_name AS productName,
          i.product_category AS productCategory,
          i.original_spec AS originalSpec,
          i.current_spec AS currentSpec,
          i.thickness,
          i.source_quantity AS sourceQuantity,
          i.available_quantity AS availableQuantity,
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
      purchaseOrderId: await loadPurchaseOrderIdByInventory(userId, inventoryId, executor),
      conversionsFrom: await loadConversionRows({
        field: "from_inventory_id",
        inventoryId,
        executor,
      }),
      conversionsTo: await loadConversionRows({
        field: "to_inventory_id",
        inventoryId,
        executor,
      }),
      loadingOrders: await loadLoadingOrderRefsByInventory(userId, inventoryId, executor),
    };
  } catch (error) {
    if (!isMissingColumnOrTable(error)) throw error;
    return null;
  }
}

export async function createInventoryFromHoldOrder(
  userId: number,
  holdOrderId: number,
  options: InventoryWriteOptions = {}
) {
  const executor = options.executor ?? prisma;
  const holdOrder = await getHoldOrderDetailById(userId, holdOrderId, executor);
  if (!holdOrder) {
    throw new Error("留货单不存在");
  }

  const runCreate = async (tx: SqlExecutor) => {
    const ids: number[] = [];
    let mergedCount = 0;
    for (const item of holdOrder.items) {
      if (!item.id || !item.key) continue;
      const unit =
        item.quantityTon != null
          ? "吨"
          : item.quantityPiece != null
            ? "支"
            : item.quantityCase != null
              ? "件"
              : "吨";
      const normalized = buildWeightAndPieceCount({
        unit,
        quantityTon: item.quantityTon,
        quantityPiece: item.quantityPiece,
        quantityCase: item.quantityCase,
      });
      if (normalized.quantity <= 0) continue;

      const exactRows = (await tx.$queryRawUnsafe(
        `
          SELECT id
          FROM inventories
          WHERE user_id = ?
            AND hold_order_id = ?
            AND hold_order_item_id = ?
          ORDER BY id DESC
          LIMIT 1
        `,
        userId,
        holdOrder.id,
        item.id
      )) as Array<{ id: number }>;

      const exactInventoryId = Number(exactRows[0]?.id || 0);
      if (exactInventoryId > 0) {
        ids.push(exactInventoryId);
        continue;
      }

      const originalSpec = item.originalSpecSnapshot || item.specSnapshot;
      const currentSpec = item.specSnapshot || item.originalSpecSnapshot;
      const thickness =
        item.thicknessSnapshot ||
        parseThicknessFromSpec(item.originalSpecSnapshot || item.specSnapshot);
      const sourceQuantity = normalized.quantity;
      const availableQuantity = normalized.quantity;
      const inventoryBatchNo = `H${holdOrder.id}-I${item.id}`;
      const existingRows = (await tx.$queryRawUnsafe(
        `
          SELECT
            id,
            source_type AS sourceType,
            current_spec AS currentSpec,
            source_quantity AS sourceQuantity,
            available_quantity AS availableQuantity,
            quantity,
            weight,
            piece_count AS pieceCount
          FROM inventories
          WHERE user_id = ?
            AND contract_id <=> ?
            AND source_item_key = ?
            AND product_name = ?
            AND unit = ?
            AND original_spec <=> ?
            AND current_spec <=> ?
            AND thickness <=> ?
          ORDER BY id DESC
          LIMIT 1
        `,
        userId,
        holdOrder.contractOrderId ?? null,
        item.key,
        item.productNameSnapshot,
        unit,
        originalSpec,
        currentSpec,
        thickness
      )) as Array<{
        id: number;
        sourceType: string;
        currentSpec: string | null;
        sourceQuantity: string | number | null;
        availableQuantity: string | number | null;
        quantity: string | number;
        weight: string | number | null;
        pieceCount: number | null;
      }>;

      const fallbackRows =
        existingRows.length > 0
          ? existingRows
          : ((await tx.$queryRawUnsafe(
              `
                SELECT
                  id,
                  source_type AS sourceType,
                  current_spec AS currentSpec,
                  source_quantity AS sourceQuantity,
                  available_quantity AS availableQuantity,
                  quantity,
                  weight,
                  piece_count AS pieceCount
                FROM inventories
                WHERE user_id = ?
                  AND contract_id <=> ?
                  AND source_item_key = ?
                  AND product_name = ?
                  AND unit = ?
                  AND original_spec <=> ?
                  AND thickness <=> ?
                ORDER BY id DESC
                LIMIT 1
              `,
              userId,
              holdOrder.contractOrderId ?? null,
              item.key,
              item.productNameSnapshot,
              unit,
              originalSpec,
              thickness
            )) as Array<{
              id: number;
              sourceType: string;
              currentSpec: string | null;
              sourceQuantity: string | number | null;
              availableQuantity: string | number | null;
              quantity: string | number;
              weight: string | number | null;
              pieceCount: number | null;
            }>);

      const matched = fallbackRows[0];
      if (matched?.id) {
        const nextQuantity = round3(Number(matched.quantity || 0) + normalized.quantity);
        const nextSourceQuantity = round3(
          Number((matched.sourceQuantity ?? matched.quantity) || 0) + sourceQuantity
        );
        const nextAvailableQuantity = round3(
          Number((matched.availableQuantity ?? matched.quantity) || 0) + normalized.quantity
        );
        const nextWeight =
          unit === "吨"
            ? nextQuantity
            : matched.weight == null && normalized.weight == null
              ? null
              : round3(Number(matched.weight || 0) + Number(normalized.weight || 0));
        const nextPieceCount =
          unit === "支"
            ? Math.max(
                0,
                Math.round(Number(matched.pieceCount || 0) + Number(normalized.pieceCount || 0))
              )
            : matched.pieceCount == null && normalized.pieceCount == null
              ? null
              : Math.max(
                  0,
                  Math.round(Number(matched.pieceCount || 0) + Number(normalized.pieceCount || 0))
                );

        const nextCurrentSpec = toNullableString(matched.currentSpec) || currentSpec;

        await tx.$executeRawUnsafe(
          `
            UPDATE inventories
            SET
              source_type = ?,
              contract_id = ?,
              source_item_key = ?,
              product_category = ?,
              original_spec = ?,
              current_spec = ?,
              thickness = ?,
              source_quantity = ?,
              available_quantity = ?,
              quantity = ?,
              weight = ?,
              piece_count = ?,
              updated_at = NOW()
            WHERE id = ? AND user_id = ?
          `,
          mergeSourceType(matched.sourceType, "hold_order"),
          holdOrder.contractOrderId ?? null,
          item.key,
          item.productCategorySnapshot || item.productNameSnapshot,
          originalSpec,
          nextCurrentSpec,
          thickness,
          nextSourceQuantity,
          nextAvailableQuantity,
          nextQuantity,
          nextWeight,
          nextPieceCount,
          matched.id,
          userId
        );

        ids.push(Number(matched.id));
        mergedCount += 1;
        await writeInventoryActionLog(
          userId,
          "inventory_supplement_merge",
          `留货单#${holdOrder.id} 明细#${item.id} 补差库存并入库存#${matched.id}，商品：${item.productNameSnapshot}，规格：${currentSpec || "—"}，数量增加 ${normalized.quantity}${unit}`,
          tx
        );
        continue;
      }

      await tx.$executeRawUnsafe(
        `
          INSERT INTO inventories (
            inventory_batch_no,
            user_id,
            contract_id,
            hold_order_id,
            hold_order_item_id,
            source_type,
            source_id,
            source_item_key,
            product_name,
            product_category,
            original_spec,
            current_spec,
            thickness,
            source_quantity,
            available_quantity,
            quantity,
            unit,
            weight,
            piece_count,
            is_converted,
            created_at,
            updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
        `,
        inventoryBatchNo,
        userId,
        holdOrder.contractOrderId ?? null,
        holdOrder.id,
        item.id,
        "hold_order",
        holdOrder.id,
        item.key,
        item.productNameSnapshot,
        item.productCategorySnapshot || item.productNameSnapshot,
        originalSpec,
        currentSpec,
        thickness,
        sourceQuantity,
        availableQuantity,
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
    return {
      inventoryIds: Array.from(new Set(ids.filter((id) => id > 0))),
      mergedCount,
    };
  };

  const result = options.executor
    ? await runCreate(options.executor)
    : await prisma.$transaction(runCreate);

  const createdIds = result.inventoryIds;
  if (!createdIds.length) {
    throw new Error("留货单没有可建立库存的数量");
  }

  const inventory = await getInventoryById(userId, createdIds[0], executor);
  if (!inventory) {
    throw new Error("库存建立失败");
  }

  return {
    inventory,
    inventoryIds: createdIds,
    createdCount: createdIds.length,
    reused: result.mergedCount > 0,
  };
}

export async function listInventoriesByHoldOrder(userId: number, holdOrderId: number) {
  return listInventories(userId, { holdOrderId });
}

export async function updateInventory(
  userId: number,
  inventoryId: number,
  payload: InventoryUpdatePayload,
  options: InventoryWriteOptions = {}
) {
  const executor = options.executor ?? prisma;
  const existing = await getInventoryById(userId, inventoryId, executor);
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

  await executor.$executeRawUnsafe(
    `
      UPDATE inventories
      SET current_spec = ?, available_quantity = ?, quantity = ?, weight = ?, piece_count = ?, updated_at = NOW()
      WHERE id = ? AND user_id = ?
    `,
    nextSpec,
    nextQuantity,
    nextQuantity,
    nextWeight,
    nextPieceCount,
    inventoryId,
    userId
  );

  return getInventoryById(userId, inventoryId, executor);
}

export async function deleteInventory(
  userId: number,
  inventoryId: number,
  options: InventoryWriteOptions = {}
) {
  const executor = options.executor ?? prisma;
  const existing = await getInventoryById(userId, inventoryId, executor);
  if (!existing) throw new Error("库存不存在");

  const [conversionRows, loadingRows, purchaseRows] = await Promise.all([
    executor.$queryRawUnsafe(
      `
        SELECT COUNT(*) AS total
        FROM inventory_conversions
        WHERE from_inventory_id = ? OR to_inventory_id = ?
      `,
      inventoryId,
      inventoryId
    ) as Promise<Array<{ total: bigint | number }>>,
    executor.$queryRawUnsafe(
      `
        SELECT COUNT(*) AS total
        FROM loading_order_items
        WHERE source_inventory_id = ?
      `,
      inventoryId
    ) as Promise<Array<{ total: bigint | number }>>,
    executor.$queryRawUnsafe(
      `
        SELECT COUNT(*) AS total
        FROM purchase_orders po
        LEFT JOIN purchase_order_items poi ON poi.purchase_order_id = po.id
        WHERE po.user_id = ?
          AND (po.inventory_id = ? OR poi.source_inventory_id = ?)
      `,
      userId,
      inventoryId,
      inventoryId
    ) as Promise<Array<{ total: bigint | number }>>,
  ]);

  if (Number(conversionRows[0]?.total || 0) > 0) {
    throw new Error("该库存已发生规格转换，请先在库存详情撤销规格转换后再撤销入库");
  }
  if (Number(loadingRows[0]?.total || 0) > 0) {
    throw new Error("该库存已进入装车流程，请先在库存详情查看并撤销相关装车单后再撤销入库");
  }
  if (Number(purchaseRows[0]?.total || 0) > 0) {
    throw new Error("该库存已生成进货单，请先处理进货单后再撤销入库");
  }

  const runDelete = async (tx: SqlExecutor) => {
    await tx.$executeRawUnsafe(
      `DELETE FROM inventories WHERE id = ? AND user_id = ?`,
      inventoryId,
      userId
    );
  };

  if (options.executor) {
    await runDelete(options.executor);
  } else {
    await prisma.$transaction(runDelete);
  }

  return { ok: true };
}

export async function revertInventoryConversion(
  userId: number,
  inventoryId: number,
  conversionId: number,
  options: InventoryWriteOptions = {}
) {
  const executor = options.executor ?? prisma;
  if (!Number.isInteger(conversionId) || conversionId <= 0) {
    throw new Error("转换记录 ID 无效");
  }

  const rows = (await executor.$queryRawUnsafe(
    `
      SELECT
        id,
        from_inventory_id AS fromInventoryId,
        to_inventory_id AS toInventoryId,
        convert_quantity AS convertQuantity,
        loss_quantity AS lossQuantity
      FROM inventory_conversions
      WHERE id = ?
      LIMIT 1
    `,
    conversionId
  )) as Array<{
    id: number;
    fromInventoryId: number;
    toInventoryId: number;
    convertQuantity: string | number;
    lossQuantity: string | number;
  }>;

  const conversion = rows[0];
  if (!conversion || Number(conversion.fromInventoryId) !== inventoryId) {
    throw new Error("规格转换记录不存在");
  }

  const [source, target] = await Promise.all([
    getInventoryById(userId, Number(conversion.fromInventoryId), executor),
    getInventoryById(userId, Number(conversion.toInventoryId), executor),
  ]);

  if (!source || !target) {
    throw new Error("转换关联库存不存在，不能撤销");
  }

  const targetInventoryId = target.id;
  const [loadingRows, purchaseRows, nestedConversionRows] = await Promise.all([
    executor.$queryRawUnsafe(
      `
        SELECT COUNT(*) AS total
        FROM loading_order_items
        WHERE source_inventory_id = ?
      `,
      targetInventoryId
    ) as Promise<Array<{ total: bigint | number }>>,
    executor.$queryRawUnsafe(
      `
        SELECT COUNT(*) AS total
        FROM purchase_orders po
        LEFT JOIN purchase_order_items poi ON poi.purchase_order_id = po.id
        WHERE po.user_id = ?
          AND (po.inventory_id = ? OR poi.source_inventory_id = ?)
      `,
      userId,
      targetInventoryId,
      targetInventoryId
    ) as Promise<Array<{ total: bigint | number }>>,
    executor.$queryRawUnsafe(
      `
        SELECT COUNT(*) AS total
        FROM inventory_conversions
        WHERE id <> ?
          AND from_inventory_id = ?
      `,
      conversionId,
      targetInventoryId
    ) as Promise<Array<{ total: bigint | number }>>,
  ]);

  if (Number(loadingRows[0]?.total || 0) > 0) {
    throw new Error("目标库存已进入装车流程，不能撤销该规格转换");
  }
  if (Number(purchaseRows[0]?.total || 0) > 0) {
    throw new Error("目标库存已生成进货单，不能撤销该规格转换");
  }
  if (Number(nestedConversionRows[0]?.total || 0) > 0) {
    throw new Error("目标库存已继续参与规格转换，不能撤销该规格转换");
  }

  const convertQuantity = round3(Number(conversion.convertQuantity || 0));
  const lossQuantity = round3(Number(conversion.lossQuantity || 0));
  const targetRollbackQuantity = round3(convertQuantity - lossQuantity);
  if (targetRollbackQuantity <= 0) {
    throw new Error("转换记录数量无效，不能撤销");
  }
  if ((target.availableQuantity ?? target.quantity) + 0.0001 < targetRollbackQuantity) {
    throw new Error("目标库存可用数量不足，不能撤销该规格转换");
  }

  const runRevert = async (tx: SqlExecutor) => {
    const sourceQuantity = round3(source.quantity + convertQuantity);
    const sourceAvailableQuantity = round3(
      (source.availableQuantity ?? source.quantity) + convertQuantity
    );
    const sourceWeight =
      source.weight == null ? null : round3(Number(source.weight || 0) + convertQuantity);
    const sourcePieceCount =
      source.pieceCount == null
        ? null
        : Math.max(
            0,
            Math.round(
              Number(source.pieceCount || 0) + (source.unit === "支" ? convertQuantity : 0)
            )
          );

    await tx.$executeRawUnsafe(
      `
        UPDATE inventories
        SET
          quantity = ?,
          available_quantity = ?,
          weight = ?,
          piece_count = ?,
          updated_at = NOW()
        WHERE id = ? AND user_id = ?
      `,
      sourceQuantity,
      sourceAvailableQuantity,
      sourceWeight,
      sourcePieceCount,
      source.id,
      userId
    );

    const targetQuantity = round3(target.quantity - targetRollbackQuantity);
    const targetAvailableQuantity = round3(
      (target.availableQuantity ?? target.quantity) - targetRollbackQuantity
    );
    const targetWeight =
      target.weight == null ? null : round3(Number(target.weight || 0) - targetRollbackQuantity);
    const targetPieceCount =
      target.pieceCount == null
        ? null
        : Math.max(
            0,
            Math.round(
              Number(target.pieceCount || 0) - (target.unit === "支" ? targetRollbackQuantity : 0)
            )
          );

    if (targetQuantity <= 0.0001 && targetAvailableQuantity <= 0.0001) {
      await tx.$executeRawUnsafe(
        `
          DELETE FROM inventories
          WHERE id = ? AND user_id = ?
        `,
        target.id,
        userId
      );
    } else {
      await tx.$executeRawUnsafe(
        `
          UPDATE inventories
          SET
            quantity = ?,
            available_quantity = ?,
            source_quantity = ?,
            weight = ?,
            piece_count = ?,
            updated_at = NOW()
          WHERE id = ? AND user_id = ?
        `,
        targetQuantity,
        targetAvailableQuantity,
        targetQuantity,
        targetWeight,
        targetPieceCount,
        target.id,
        userId
      );
    }

    await tx.$executeRawUnsafe(
      `
        DELETE FROM inventory_conversions
        WHERE id = ?
      `,
      conversionId
    );
  };

  if (options.executor) {
    await runRevert(options.executor);
  } else {
    await prisma.$transaction(runRevert);
  }

  return getInventoryById(userId, inventoryId, executor);
}

export async function convertInventory(
  userId: number,
  payload: InventoryConvertPayload,
  options: InventoryWriteOptions = {}
) {
  const executor = options.executor ?? prisma;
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

  const existing = await getInventoryById(userId, inventoryId, executor);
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

  const runConvert = async (tx: SqlExecutor) => {
    const sourceRemainingQuantity = round3(existing.quantity - convertQuantity);
    const sourceRemainingWeight =
      existing.weight == null ? null : round3(Math.max(0, existing.weight - convertQuantity));
    const sourceRemainingPieceCount =
      existing.pieceCount == null
        ? null
        : Math.max(
            0,
            Math.round(existing.pieceCount - (existing.unit === "支" ? convertQuantity : 0))
          );

    await tx.$executeRawUnsafe(
      `
        UPDATE inventories
        SET available_quantity = ?, quantity = ?, weight = ?, piece_count = ?, is_converted = 1, updated_at = NOW()
        WHERE id = ? AND user_id = ?
      `,
      sourceRemainingQuantity,
      sourceRemainingQuantity,
      sourceRemainingWeight,
      sourceRemainingPieceCount,
      inventoryId,
      userId
    );

    const targetRows = (await tx.$queryRawUnsafe(
      `
        SELECT
          id,
          source_type AS sourceType,
          source_quantity AS sourceQuantity,
          available_quantity AS availableQuantity,
          quantity,
          weight,
          piece_count AS pieceCount
        FROM inventories
        WHERE user_id = ?
          AND id <> ?
          AND (contract_id <=> ?)
          AND (hold_order_id <=> ?)
          AND product_name = ?
          AND unit = ?
          AND (current_spec <=> ?)
        ORDER BY id DESC
        LIMIT 1
      `,
      existing.userId,
      existing.id,
      existing.contractId,
      existing.holdOrderId,
      existing.productName,
      existing.unit,
      targetSpec
    )) as Array<{
      id: number;
      sourceType: string;
      sourceQuantity: string | number | null;
      availableQuantity: string | number | null;
      quantity: string | number;
      weight: string | number | null;
      pieceCount: number | null;
    }>;

    let toInventoryId = Number(targetRows[0]?.id || 0);
    const convertedWeight =
      existing.unit === "吨" ? nextQuantity : existing.weight == null ? null : nextQuantity;
    const convertedPieceCount = existing.unit === "支" ? Math.round(nextQuantity) : null;

    if (toInventoryId > 0) {
      const target = targetRows[0];
      const mergedQuantity = round3(Number(target.quantity || 0) + nextQuantity);
      const mergedSourceQuantity = round3(
        Number((target.sourceQuantity ?? target.quantity) || 0) + nextQuantity
      );
      const mergedAvailableQuantity = round3(
        Number((target.availableQuantity ?? target.quantity) || 0) + nextQuantity
      );
      const mergedWeight =
        existing.unit === "吨"
          ? mergedQuantity
          : target.weight == null && convertedWeight == null
            ? null
            : round3(Number(target.weight || 0) + Number(convertedWeight || 0));
      const mergedPieceCount =
        existing.unit === "支"
          ? Math.max(
              0,
              Math.round(Number(target.pieceCount || 0) + Number(convertedPieceCount || 0))
            )
          : target.pieceCount == null && convertedPieceCount == null
            ? null
            : Math.max(
                0,
                Math.round(Number(target.pieceCount || 0) + Number(convertedPieceCount || 0))
              );

      await tx.$executeRawUnsafe(
        `
          UPDATE inventories
          SET
            source_type = ?,
            source_id = ?,
            source_quantity = ?,
            available_quantity = ?,
            quantity = ?,
            weight = ?,
            piece_count = ?,
            is_converted = 1,
            updated_at = NOW()
          WHERE id = ? AND user_id = ?
        `,
        mergeSourceType(target.sourceType, "inventory_conversion"),
        existing.id,
        mergedSourceQuantity,
        mergedAvailableQuantity,
        mergedQuantity,
        mergedWeight,
        mergedPieceCount,
        toInventoryId,
        userId
      );
    } else {
      await tx.$executeRawUnsafe(
        `
          INSERT INTO inventories (
            inventory_batch_no,
            user_id,
            contract_id,
            hold_order_id,
            hold_order_item_id,
            source_type,
            source_id,
            source_item_key,
            product_name,
            product_category,
            original_spec,
            current_spec,
            thickness,
            source_quantity,
            available_quantity,
            quantity,
            unit,
            weight,
            piece_count,
            is_converted,
            created_at,
            updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, NOW(), NOW())
        `,
        existing.inventoryBatchNo ? `${existing.inventoryBatchNo}-C` : null,
        existing.userId,
        existing.contractId,
        existing.holdOrderId,
        existing.holdOrderItemId ?? null,
        "inventory_conversion",
        existing.id,
        existing.sourceItemKey ?? null,
        existing.productName,
        existing.productCategory,
        existing.originalSpec,
        targetSpec,
        existing.thickness,
        nextQuantity,
        nextQuantity,
        nextQuantity,
        existing.unit,
        convertedWeight,
        convertedPieceCount
      );

      const newRows = (await tx.$queryRawUnsafe(`SELECT LAST_INSERT_ID() AS id`)) as Array<{
        id: bigint | number;
      }>;
      toInventoryId = Number(newRows[0]?.id || 0);
    }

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
  };

  const result = options.executor
    ? await runConvert(options.executor)
    : await prisma.$transaction(runConvert);

  const inventory = await getInventoryById(userId, result, executor);
  if (!inventory) {
    throw new Error("型号转换失败");
  }
  return inventory;
}
