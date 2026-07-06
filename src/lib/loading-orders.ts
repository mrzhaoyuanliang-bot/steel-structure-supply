// src/lib/loading-orders.ts

import { toBusinessIsoString } from "@/lib/date";
import { normalizePackCountPerUnitText } from "@/lib/delivery-order-format";
import { prisma } from "@/lib/prisma";
import { getContractDetailById } from "@/lib/contracts";
import { getMeasurementMode } from "@/lib/measurement-mode";
import { getHoldOrderDetailById } from "@/lib/hold-orders";
import {
  calculateLoadingOrderItemWeight,
  calculateLoadingOrderTotals,
} from "@/lib/loading-order-weight";
import { splitUnifiedKey } from "@/lib/pricing/unifiedSnapshot";
import { getBestQuoteMapByKeys } from "@/lib/pricing/snapshotReader";
import { resolveSteelWeight } from "@/lib/steelWeight";
import type { Prisma } from "@prisma/client";
import type {
  LoadingOrderDetail,
  LoadingOrderItemDetail,
  LoadingOrderItemQuantityInput,
  LoadingOrderListRow,
  LoadingOrderSupplementHoldData,
  LoadingOrderUpdatePayload,
} from "@/types/loading-order";

type SqlDateValue = Date | string;

type LoadingOrderSqlRow = {
  id: number;
  userId: number;
  holdOrderId: number | null;
  listId: number | null;
  listNameSnapshot: string | null;
  contractOrderId: number | null;
  contractNoSnapshot: string | null;
  buyerNameSnapshot: string | null;
  factoryName: string;
  companyName: string | null;
  pickupPerson: string | null;
  truckPlate: string | null;
  itemCount: number;
  totalWeightKg: string | number | null;
  totalWeightTon: string | number | null;
  isDelivered: number | boolean | null;
  deliveryOrderId: number | null;
  remark: string | null;
  createdAt: SqlDateValue;
  updatedAt: SqlDateValue;
};

type LoadingOrderItemSqlRow = {
  id: number;
  loadingOrderId: number;
  productId: number | null;
  key: string;
  sourceInventoryId: number | null;
  sourceContractId: number | null;
  sourceContractNoSnapshot: string | null;
  sourceBuyerNameSnapshot: string | null;
  sourceSupplierNameSnapshot: string | null;
  holdOrderItemId: number | null;
  sourceItemKey: string | null;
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
  generatedPurchaseOrderId: number | null;
  createdAt: SqlDateValue;
  updatedAt: SqlDateValue;
};

type NormalizedLoadingItem = {
  key: string;
  productId: number | null;
  sourceInventoryId: number | null;
  holdOrderItemId: number | null;
  sourceItemKey: string | null;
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

type InventoryLoadingSourceRow = {
  id: number;
  contractId: number | null;
  holdOrderId: number | null;
  resolvedHoldOrderId: number | null;
  holdOrderItemId: number | null;
  sourceItemKey: string | null;
  productName: string;
  productCategory: string | null;
  originalSpec: string | null;
  currentSpec: string | null;
  thickness: string | null;
  availableQuantity: string | number | null;
  quantity: string | number;
  unit: string;
  weight: string | number | null;
  pieceCount: number | null;
  contractOrderId: number | null;
  contractNoSnapshot: string | null;
  buyerNameSnapshot: string | null;
  listId: number | null;
  listNameSnapshot: string | null;
  factoryName: string | null;
};

type InventoryAdjustmentRow = {
  id: number;
  userId: number;
  unit: string;
  availableQuantity: string | number | null;
  quantity: string | number;
  weight: string | number | null;
  pieceCount: number | null;
};

type HoldReservedQuantityRow = {
  itemKey: string | null;
  reservedTon: string | number | null;
  reservedCase: string | number | null;
  reservedPiece: number | null;
};

type LoadingOrderExecutor = Pick<typeof prisma, "$queryRawUnsafe" | "$executeRawUnsafe">;

type LoadingOrderMutationOptions = {
  executor?: Prisma.TransactionClient;
};

async function runLoadingOrderTransaction<T>(
  options: LoadingOrderMutationOptions | undefined,
  callback: (tx: Prisma.TransactionClient) => Promise<T>
) {
  if (options?.executor) return callback(options.executor);
  return prisma.$transaction(callback);
}

class SupplementHoldRequiredError extends Error {
  code = "NEED_SUPPLEMENT_HOLD" as const;
  data: LoadingOrderSupplementHoldData;

  constructor(message: string, data: LoadingOrderSupplementHoldData) {
    super(message);
    this.name = "SupplementHoldRequiredError";
    this.data = data;
  }
}

function toIsoString(value: SqlDateValue) {
  return toBusinessIsoString(value) || new Date().toISOString();
}

function toNullableString(value: unknown) {
  const text = String(value ?? "").trim();
  return text || null;
}

let holdOrderSupplierColumnExistsCache: boolean | null = null;
let purchaseOrderItemsTableExistsCache: boolean | null = null;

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

async function hasPurchaseOrderItemsTable() {
  if (purchaseOrderItemsTableExistsCache != null) return purchaseOrderItemsTableExistsCache;
  try {
    const rows = (await prisma.$queryRawUnsafe(`SHOW TABLES LIKE 'purchase_order_items'`)) as Array<
      Record<string, unknown>
    >;
    purchaseOrderItemsTableExistsCache = rows.length > 0;
  } catch {
    purchaseOrderItemsTableExistsCache = false;
  }
  return purchaseOrderItemsTableExistsCache;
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

function round3(value: number) {
  return Math.round(value * 1000) / 1000;
}

function isGreaterThan(left: number | null, right: number | null) {
  return round3((left || 0) - (right || 0)) > 0.0001;
}

function translateLoadingOrderDeleteError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error || "");
  if (
    message.includes("delivery_order_loading_orders") ||
    message.includes("fk_delivery_loading_loading_order") ||
    message.includes("Cannot delete or update a parent row")
  ) {
    return "该装车单已生成发货单，请先处理相关发货单后再撤销装车";
  }
  return null;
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

function resolveLoadingItemPackCountPerUnit(params: {
  currentPackCountPerUnit?: string | null;
  quotePack?: string | null;
  measurementMode?: string | null;
  productType?: string | null;
  productName?: string | null;
}) {
  const currentPack = normalizePackCountPerUnitText(params.currentPackCountPerUnit, params);
  if (currentPack) return currentPack;

  const quotePack = normalizePackCountPerUnitText(params.quotePack, params);
  if (quotePack) return quotePack;

  return null;
}

function normalizeDbSpec(input?: string | null) {
  return String(input || "")
    .trim()
    .replace(/[×xX]/g, "*")
    .replace(/\s+/g, "");
}

function inferPipeProductTypesByName(productName?: string | null) {
  const name = String(productName || "").trim();
  if (!name) return [] as string[];
  if (name.includes("方矩")) {
    return [
      "square_rect_pipe",
      "galvanized_square_rect_pipe",
      "strip_galvanized_square_rect_pipe",
      "zam_square_rect_pipe",
      "galvanized_square_pipe",
      "galvanized_rect_pipe",
    ];
  }
  if (
    name.includes("圆管") ||
    name.includes("焊管") ||
    name.includes("镀锌管") ||
    name.includes("钢管")
  ) {
    return ["pipe_black", "pipe_gi", "round_pipe", "galvanized_round_pipe"];
  }
  return [];
}

function inferProfileTypesByName(productName?: string | null) {
  const name = String(productName || "").trim();
  if (!name) return [] as string[];
  if (name.includes("角钢")) return ["angle_steel", "angle_steel_gi"];
  if (name.includes("槽钢")) return ["u_steel", "u_steel_gi"];
  if (name.includes("工字钢")) return ["i_beam", "i_beam_gi"];
  if (name.includes("H型钢")) return ["h_steel"];
  if (name.includes("扁钢")) return ["flat_bar", "flat_hot_steel", "flat_gi_steel"];
  if (name.includes("圆钢")) return ["round_steel", "round_gi_steel"];
  return [];
}

async function findPackCountPerUnitByProductAndSpec(
  executor: Pick<typeof prisma, "$queryRawUnsafe">,
  input: {
    productName?: string | null;
    productType?: string | null;
    specSnapshot?: string | null;
  }
) {
  const spec = normalizeDbSpec(input.specSnapshot);
  if (!spec) return null;

  const explicitProductType = String(input.productType || "")
    .trim()
    .toLowerCase();
  const pipeProductTypes = Array.from(
    new Set([
      ...inferPipeProductTypesByName(input.productName),
      ...(explicitProductType ? [explicitProductType] : []),
    ])
  );
  if (pipeProductTypes.length) {
    const rows = (await executor.$queryRawUnsafe(
      `
        SELECT pack
        FROM pipe_matrix
        WHERE product_type IN (${pipeProductTypes.map(() => "?").join(",")})
          AND pack IS NOT NULL
          AND TRIM(pack) <> ''
          AND REPLACE(REPLACE(REPLACE(spec_raw, '×', '*'), 'x', '*'), ' ', '') = ?
        ORDER BY updated_at DESC, id DESC
        LIMIT 1
      `,
      ...pipeProductTypes,
      spec
    )) as Array<{ pack?: string | null }>;
    const pack = normalizePackCountPerUnitText(rows[0]?.pack, input);
    if (pack) return pack;
  }

  const profileTypes = Array.from(
    new Set([
      ...inferProfileTypesByName(input.productName),
      ...(explicitProductType ? [explicitProductType] : []),
    ])
  );
  if (profileTypes.length) {
    const rows = (await executor.$queryRawUnsafe(
      `
        SELECT pack
        FROM steel_profile_price
        WHERE profileType IN (${profileTypes.map(() => "?").join(",")})
          AND pack IS NOT NULL
          AND TRIM(pack) <> ''
          AND REPLACE(REPLACE(REPLACE(spec, '×', '*'), 'x', '*'), ' ', '') = ?
        ORDER BY updatedAt DESC, id DESC
        LIMIT 1
      `,
      ...profileTypes,
      spec
    )) as Array<{ pack?: string | null }>;
    const pack = normalizePackCountPerUnitText(rows[0]?.pack, input);
    if (pack) return pack;
  }

  return null;
}

function getItemInventoryQuantity(item: {
  quantityTon?: number | null;
  quantityCase?: number | null;
  quantityPiece?: number | null;
}) {
  return (
    normalizePositiveNumber(item.quantityTon) ??
    normalizePositiveNumber(item.quantityCase) ??
    toNullableInt(item.quantityPiece) ??
    0
  );
}

function getItemWeightTon(item: { lineWeightTon?: number | null; quantityTon?: number | null }) {
  return (
    normalizePositiveNumber(item.lineWeightTon) ?? normalizePositiveNumber(item.quantityTon) ?? 0
  );
}

function getItemPieceCount(item: { quantityPiece?: number | null }) {
  return toNullableInt(item.quantityPiece) ?? 0;
}

async function loadInventoryAdjustmentsMap(
  tx: Pick<typeof prisma, "$queryRawUnsafe">,
  userId: number,
  inventoryIds: number[]
) {
  const uniqueIds = Array.from(
    new Set(inventoryIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))
  );
  if (!uniqueIds.length) {
    return new Map<number, InventoryAdjustmentRow>();
  }

  const rows = (await tx.$queryRawUnsafe(
    `
      SELECT
        id,
        user_id AS userId,
        unit,
        available_quantity AS availableQuantity,
        quantity,
        weight,
        piece_count AS pieceCount
      FROM inventories
      WHERE user_id = ?
        AND id IN (${uniqueIds.map(() => "?").join(",")})
      FOR UPDATE
    `,
    userId,
    ...uniqueIds
  )) as InventoryAdjustmentRow[];

  if (rows.length !== uniqueIds.length) {
    throw new Error("部分来源库存不存在");
  }

  return new Map(rows.map((row) => [Number(row.id), row]));
}

async function applyInventoryAdjustment(
  tx: Pick<typeof prisma, "$executeRawUnsafe">,
  userId: number,
  inventory: InventoryAdjustmentRow,
  deltaQuantity: number,
  deltaWeightTon: number,
  deltaPieceCount: number
) {
  if (!Number.isFinite(deltaQuantity) || Math.abs(deltaQuantity) < 0.0001) {
    return;
  }

  const currentAvailable =
    normalizePositiveNumber(inventory.availableQuantity ?? inventory.quantity) ?? 0;
  const nextAvailable = round3(currentAvailable + deltaQuantity);
  if (nextAvailable < -0.0001) {
    throw new Error(`来源库存 #${inventory.id} 可用数量不足`);
  }

  const safeAvailable = Math.max(0, nextAvailable);
  const unit = String(inventory.unit || "").trim();
  const currentWeight = normalizePositiveNumber(inventory.weight) ?? 0;
  const currentPieceCount = toNullableInt(inventory.pieceCount) ?? 0;

  let nextWeight = inventory.weight == null ? null : currentWeight;
  let nextPieceCount = inventory.pieceCount == null ? null : currentPieceCount;

  if (unit === "吨") {
    nextWeight = safeAvailable;
  } else if (inventory.weight != null) {
    nextWeight = Math.max(0, round3(currentWeight + deltaWeightTon));
  }

  if (unit === "支") {
    nextPieceCount = Math.max(0, Math.round(safeAvailable));
  } else if (inventory.pieceCount != null) {
    nextPieceCount = Math.max(0, Math.round(currentPieceCount + deltaPieceCount));
  }

  await tx.$executeRawUnsafe(
    `
      UPDATE inventories
      SET available_quantity = ?, quantity = ?, weight = ?, piece_count = ?, updated_at = NOW()
      WHERE id = ? AND user_id = ?
    `,
    safeAvailable,
    safeAvailable,
    nextWeight,
    nextPieceCount,
    inventory.id,
    userId
  );

  inventory.availableQuantity = safeAvailable;
  inventory.quantity = safeAvailable;
  inventory.weight = nextWeight;
  inventory.pieceCount = nextPieceCount;
}

async function loadReservedQuantityMapByKeys(
  userId: number,
  contractOrderId: number,
  itemKeys: string[],
  executor: LoadingOrderExecutor = prisma
) {
  const uniqueKeys = Array.from(
    new Set(itemKeys.map((item) => String(item || "").trim()).filter(Boolean))
  );
  if (!uniqueKeys.length) {
    return new Map<string, HoldReservedQuantityRow>();
  }

  const rows = (await executor.$queryRawUnsafe(
    `
      SELECT
        hoi.\`key\` AS itemKey,
        SUM(COALESCE(hoi.quantityTon, 0)) AS reservedTon,
        SUM(COALESCE(hoi.quantityCase, 0)) AS reservedCase,
        SUM(COALESCE(hoi.quantityPiece, 0)) AS reservedPiece
      FROM hold_order_items hoi
      INNER JOIN hold_orders ho ON ho.id = hoi.holdOrderId
      WHERE ho.userId = ?
        AND ho.contract_order_id = ?
        AND (ho.status IS NULL OR UPPER(ho.status) <> 'VOID')
        AND hoi.\`key\` IN (${uniqueKeys.map(() => "?").join(",")})
      GROUP BY hoi.\`key\`
    `,
    userId,
    contractOrderId,
    ...uniqueKeys
  )) as HoldReservedQuantityRow[];

  return new Map(rows.map((row) => [String(row.itemKey || "").trim(), row]));
}

async function buildSupplementHoldRequirement(
  userId: number,
  loadingOrderId: number,
  existing: LoadingOrderDetail,
  nextItems: LoadingOrderItemDetail[],
  executor: LoadingOrderExecutor = prisma
) {
  if (!existing.contractOrderId) return null;

  const itemKeys = nextItems.map((item) => item.sourceItemKey || item.key);
  const reservedMap = await loadReservedQuantityMapByKeys(
    userId,
    existing.contractOrderId,
    itemKeys,
    executor
  );

  for (const item of nextItems) {
    const itemKey = String(item.sourceItemKey || item.key || "").trim();
    if (!itemKey) continue;
    const reserved = reservedMap.get(itemKey);
    if (!reserved) continue;

    const reservedTon = normalizePositiveNumber(reserved.reservedTon);
    const reservedCase = normalizePositiveNumber(reserved.reservedCase);
    const reservedPiece = toNullableInt(reserved.reservedPiece);
    const actualTon = normalizePositiveNumber(item.quantityTon);
    const actualCase = normalizePositiveNumber(item.quantityCase);
    const actualPiece = toNullableInt(item.quantityPiece);

    if (
      !isGreaterThan(actualTon, reservedTon) &&
      !isGreaterThan(actualCase, reservedCase) &&
      !isGreaterThan(actualPiece, reservedPiece == null ? null : Number(reservedPiece))
    ) {
      continue;
    }

    const diffTon = isGreaterThan(actualTon, reservedTon)
      ? round3((actualTon || 0) - (reservedTon || 0))
      : null;
    const diffCase = isGreaterThan(actualCase, reservedCase)
      ? round3((actualCase || 0) - (reservedCase || 0))
      : null;
    const diffPiece =
      actualPiece != null && actualPiece > (reservedPiece || 0)
        ? actualPiece - (reservedPiece || 0)
        : null;

    const diffParts = [
      diffTon != null ? `${diffTon} 吨` : null,
      diffCase != null ? `${diffCase} 件` : null,
      diffPiece != null ? `${diffPiece} 支` : null,
    ].filter(Boolean);

    const reservedText =
      reservedTon != null
        ? `${reservedTon} 吨`
        : reservedCase != null
          ? `${reservedCase} 件`
          : reservedPiece != null
            ? `${reservedPiece} 支`
            : "0";
    const actualText =
      actualTon != null
        ? `${actualTon} 吨`
        : actualCase != null
          ? `${actualCase} 件`
          : actualPiece != null
            ? `${actualPiece} 支`
            : "0";

    return new SupplementHoldRequiredError(
      `当前装车 ${actualText}，超出留货 ${reservedText}，差额 ${diffParts.join(" / ")}。请先补留货并建立库存。`,
      {
        loadingOrderId,
        holdOrderId: existing.holdOrderId,
        contractOrderId: existing.contractOrderId,
        itemId: item.id,
        itemKey,
        productNameSnapshot: item.productNameSnapshot,
        specSnapshot: item.specSnapshot,
        warehouseSnapshot: item.warehouseSnapshot,
        reservedTon,
        actualTon,
        diffTon,
        reservedCase,
        actualCase,
        diffCase,
        reservedPiece: reservedPiece == null ? null : Number(reservedPiece),
        actualPiece: actualPiece == null ? null : Number(actualPiece),
        diffPiece: diffPiece == null ? null : Number(diffPiece),
      }
    );
  }

  return null;
}

function mapOrderRow(row: LoadingOrderSqlRow) {
  return {
    id: Number(row.id),
    userId: Number(row.userId),
    holdOrderId: row.holdOrderId == null ? null : Number(row.holdOrderId),
    listId: row.listId == null ? null : Number(row.listId),
    listNameSnapshot: toNullableString(row.listNameSnapshot),
    contractOrderId: row.contractOrderId == null ? null : Number(row.contractOrderId),
    contractNoSnapshot: toNullableString(row.contractNoSnapshot),
    buyerNameSnapshot: toNullableString(row.buyerNameSnapshot),
    factoryName: String(row.factoryName || "").trim(),
    companyName: toNullableString(row.companyName),
    pickupPerson: toNullableString(row.pickupPerson),
    truckPlate: toNullableString(row.truckPlate),
    itemCount: Number(row.itemCount || 0),
    totalWeightKg: normalizePositiveNumber(row.totalWeightKg),
    totalWeightTon: normalizePositiveNumber(row.totalWeightTon),
    isDelivered: Boolean(Number(row.isDelivered || 0)),
    deliveryOrderId: row.deliveryOrderId == null ? null : Number(row.deliveryOrderId),
    remark: toNullableString(row.remark),
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  } satisfies LoadingOrderListRow;
}

function mapOrderItemRow(row: LoadingOrderItemSqlRow): LoadingOrderItemDetail {
  return {
    id: Number(row.id),
    loadingOrderId: Number(row.loadingOrderId),
    productId: row.productId == null ? null : Number(row.productId),
    key: String(row.key || "").trim(),
    sourceInventoryId: row.sourceInventoryId == null ? null : Number(row.sourceInventoryId),
    sourceContractId: row.sourceContractId == null ? null : Number(row.sourceContractId),
    sourceContractNoSnapshot: toNullableString(row.sourceContractNoSnapshot),
    sourceBuyerNameSnapshot: toNullableString(row.sourceBuyerNameSnapshot),
    sourceSupplierNameSnapshot: toNullableString(row.sourceSupplierNameSnapshot),
    holdOrderItemId: row.holdOrderItemId == null ? null : Number(row.holdOrderItemId),
    sourceItemKey: toNullableString(row.sourceItemKey),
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
    reservedQuantityTon: null,
    reservedQuantityCase: null,
    reservedQuantityPiece: null,
    weightPerPieceKg: normalizePositiveNumber(row.weightPerPieceKg),
    lineWeightKg: normalizePositiveNumber(row.lineWeightKg),
    lineWeightTon: normalizePositiveNumber(row.lineWeightTon),
    generatedPurchaseOrderId:
      row.generatedPurchaseOrderId == null ? null : Number(row.generatedPurchaseOrderId),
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
    lineWeightKg: item.lineWeightKg ?? recalculated.lineWeightKg,
    lineWeightTon: item.lineWeightTon ?? recalculated.lineWeightTon,
  };
}

async function getLoadingOrderRowByHoldOrderId(userId: number, holdOrderId: number) {
  const rows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        id, userId, holdOrderId, listId, listNameSnapshot,
        contract_order_id AS contractOrderId,
        contract_no_snapshot AS contractNoSnapshot,
        buyer_name_snapshot AS buyerNameSnapshot,
        factoryName, companyName,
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

async function getLoadingOrderRowByContractId(userId: number, contractOrderId: number) {
  const rows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        id, userId, holdOrderId, listId, listNameSnapshot,
        contract_order_id AS contractOrderId,
        contract_no_snapshot AS contractNoSnapshot,
        buyer_name_snapshot AS buyerNameSnapshot,
        factoryName, companyName,
        pickupPerson, truckPlate, itemCount, totalWeightKg, totalWeightTon, remark,
        createdAt, updatedAt
      FROM loading_orders
      WHERE contract_order_id = ?
        AND userId = ?
        AND holdOrderId IS NULL
      LIMIT 1
    `,
    contractOrderId,
    userId
  )) as LoadingOrderSqlRow[];

  return rows[0] || null;
}

function normalizeUpdateItems(items: LoadingOrderItemQuantityInput[]) {
  return items
    .map((item) => ({
      id: Number(item.id || 0),
      quantityTon: normalizePositiveNumber(item.quantityTon),
      quantityCase: normalizePositiveNumber(item.quantityCase),
      quantityPiece: toNullableInt(item.quantityPiece),
      packCountPerUnit: toNullableString(item.packCountPerUnit),
      lineWeightTon: normalizePositiveNumber(item.lineWeightTon),
    }))
    .filter(
      (item) =>
        Number.isInteger(item.id) &&
        item.id > 0 &&
        (item.quantityTon != null ||
          item.quantityCase != null ||
          item.quantityPiece != null ||
          item.packCountPerUnit != null ||
          item.lineWeightTon != null)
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

  const items: NormalizedLoadingItem[] = [];
  for (const item of holdOrder.items) {
    const quote = quoteMap[item.key];
    const dbPack = await findPackCountPerUnitByProductAndSpec(prisma, {
      productName: item.productNameSnapshot,
      productType: item.productCategorySnapshot,
      specSnapshot: item.specSnapshot,
    });
    const packCountPerUnit = resolveLoadingItemPackCountPerUnit({
      currentPackCountPerUnit: item.packCountPerUnit ?? dbPack,
      quotePack: quote?.pack,
      productType: item.productCategorySnapshot,
      productName: item.productNameSnapshot,
    });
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
      packCountPerUnit,
      weightPerPieceKg: derivedWeightPerPiece,
    });

    items.push({
      key: item.key,
      productId: item.productId,
      sourceInventoryId: null,
      holdOrderItemId: item.id,
      sourceItemKey: item.key,
      productNameSnapshot: item.productNameSnapshot,
      specSnapshot: item.specSnapshot,
      warehouseSnapshot: item.warehouseSnapshot,
      packCountPerUnit,
      quantityTon: item.quantityTon,
      quantityCase: item.quantityCase,
      quantityPiece: item.quantityPiece,
      weightPerPieceKg: lineWeight.weightPerPieceKg,
      lineWeightKg: null,
      lineWeightTon: null,
    });
  }

  return { holdOrder, items };
}

async function buildInitialLoadingItemsFromContract(userId: number, contractOrderId: number) {
  const contract = await getContractDetailById(userId, contractOrderId);
  if (!contract) {
    throw new Error("来源合同不存在");
  }
  if (contract.status !== "CONFIRMED" || !contract.isPriceLocked) {
    throw new Error("请先确认合同后再生成装车单");
  }
  if (!contract.items.length) {
    throw new Error("合同明细不能为空");
  }

  const quoteMap = await getBestQuoteMapByKeys(
    contract.items.map((item) => String(item.key || "")).filter(Boolean),
    { canSeeNet: true }
  );

  const items: NormalizedLoadingItem[] = [];
  for (const item of contract.items) {
    const quantityText = String(item.quantityText || "").trim();
    const pieceMatch = quantityText.match(/共\s*(\d+)\s*支/);
    const caseMatch = quantityText.match(/(\d+)\s*件(?!\s*\+)/);
    const directCaseMatch = quantityText.match(/^(\d+)\s*件$/);
    const quantityPiece = pieceMatch ? Number(pieceMatch[1]) : null;
    const quantityCase = directCaseMatch
      ? Number(directCaseMatch[1])
      : caseMatch
        ? Number(caseMatch[1])
        : null;
    const lineWeightTon = normalizePositiveNumber(item.weight);
    const itemKey = String(item.key || `contract-${contract.id}-${item.id}`);
    const quote = quoteMap[itemKey];
    const textPack =
      quantityText.includes("支/件") || quantityText.includes("卷")
        ? String(quantityText.split("，")[0]).trim()
        : quantityCase != null
          ? `${quantityCase}件`
          : null;
    const dbPack = await findPackCountPerUnitByProductAndSpec(prisma, {
      productName: item.productName,
      productType: null,
      specSnapshot: item.specDisplay || item.spec,
    });
    const packCountPerUnit = resolveLoadingItemPackCountPerUnit({
      currentPackCountPerUnit: textPack ?? dbPack,
      quotePack: quote?.pack,
      productType: null,
      productName: item.productName,
    });

    items.push({
      key: itemKey,
      productId: item.productId,
      sourceInventoryId: null,
      holdOrderItemId: null,
      sourceItemKey: itemKey,
      productNameSnapshot: item.productName,
      specSnapshot: item.specDisplay || item.spec,
      warehouseSnapshot: null,
      packCountPerUnit,
      quantityTon: quantityCase == null && quantityPiece == null ? lineWeightTon : null,
      quantityCase: quantityCase != null ? quantityCase : null,
      quantityPiece: quantityPiece != null ? quantityPiece : null,
      weightPerPieceKg: null,
      lineWeightKg: null,
      lineWeightTon: null,
    });
  }

  return { contract, items };
}

async function loadInventoryLoadingSources(
  userId: number,
  inventoryIds: number[],
  executor: LoadingOrderExecutor = prisma
) {
  const uniqueIds = Array.from(
    new Set(inventoryIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))
  );
  if (uniqueIds.length === 0) {
    throw new Error("请先选择库存");
  }

  const rows = (await executor.$queryRawUnsafe(
    `
      SELECT
        i.id,
        i.contract_id AS contractId,
        i.hold_order_id AS holdOrderId,
        ho.id AS resolvedHoldOrderId,
        i.hold_order_item_id AS holdOrderItemId,
        i.source_item_key AS sourceItemKey,
        i.product_name AS productName,
        i.product_category AS productCategory,
        i.original_spec AS originalSpec,
        i.current_spec AS currentSpec,
        i.thickness,
        i.available_quantity AS availableQuantity,
        i.quantity,
        i.unit,
        i.weight,
        i.piece_count AS pieceCount,
        ho.contract_order_id AS contractOrderId,
        ho.contract_no_snapshot AS contractNoSnapshot,
        ho.buyer_name_snapshot AS buyerNameSnapshot,
        ho.listId,
        ho.listNameSnapshot,
        ho.factoryName
      FROM inventories i
      LEFT JOIN hold_orders ho ON ho.id = i.hold_order_id
      WHERE i.user_id = ?
        AND i.id IN (${uniqueIds.map(() => "?").join(",")})
      ORDER BY i.id ASC
    `,
    userId,
    ...uniqueIds
  )) as InventoryLoadingSourceRow[];

  if (rows.length !== uniqueIds.length) {
    throw new Error("部分库存不存在或无权访问");
  }

  return rows;
}

async function buildInitialLoadingItemsFromInventories(
  userId: number,
  inventoryIds: number[],
  executor: LoadingOrderExecutor = prisma
) {
  const rows = await loadInventoryLoadingSources(userId, inventoryIds, executor);
  const quoteMap = await getBestQuoteMapByKeys(
    rows.map((row) => String(row.sourceItemKey || "")).filter(Boolean),
    { canSeeNet: true }
  );

  const items: NormalizedLoadingItem[] = [];
  for (const row of rows) {
    const availableQuantity = normalizePositiveNumber(row.availableQuantity ?? row.quantity);
    if (availableQuantity == null || availableQuantity <= 0) {
      throw new Error(`库存 #${row.id} 当前无可装数量`);
    }

    const unit = String(row.unit || "").trim() || "吨";
    const quantityTon = unit === "吨" ? availableQuantity : null;
    const quantityCase = unit === "件" ? availableQuantity : null;
    const quantityPiece =
      unit === "支" ? Math.max(1, Math.round(Number(row.pieceCount || availableQuantity))) : null;
    const fallbackWeightTon = normalizePositiveNumber(row.weight);
    const weightPerPieceKg =
      unit === "支" && quantityPiece != null && quantityPiece > 0 && fallbackWeightTon != null
        ? Math.round(((fallbackWeightTon * 1000) / quantityPiece) * 1000) / 1000
        : deriveWeightPerPieceKgFromItem({
            key: String(row.sourceItemKey || `inventory-${row.id}`),
            specSnapshot: row.currentSpec || row.originalSpec,
          });
    const quote = quoteMap[String(row.sourceItemKey || "")];
    const dbPack = await findPackCountPerUnitByProductAndSpec(executor, {
      productName: row.productName,
      productType: row.productCategory,
      specSnapshot: row.currentSpec || row.originalSpec,
    });
    const packCountPerUnit = resolveLoadingItemPackCountPerUnit({
      currentPackCountPerUnit: dbPack,
      quotePack: quote?.pack,
      productType: row.productCategory,
      productName: row.productName,
    });
    const lineWeight = calculateLoadingOrderItemWeight({
      quantityTon,
      quantityCase,
      quantityPiece,
      packCountPerUnit,
      weightPerPieceKg,
    });
    const sourceItemKey = toNullableString(row.sourceItemKey);
    const loadingItemKey = sourceItemKey
      ? `inventory-${row.id}:${sourceItemKey}`
      : `inventory-${row.id}`;
    items.push({
      key: loadingItemKey,
      productId: null,
      sourceInventoryId: Number(row.id),
      holdOrderItemId: row.holdOrderItemId == null ? null : Number(row.holdOrderItemId),
      sourceItemKey,
      productNameSnapshot: String(row.productName || "").trim() || `库存#${row.id}`,
      specSnapshot: toNullableString(row.currentSpec) || toNullableString(row.originalSpec),
      warehouseSnapshot: null,
      packCountPerUnit,
      quantityTon,
      quantityCase,
      quantityPiece,
      weightPerPieceKg: lineWeight.weightPerPieceKg,
      lineWeightKg: null,
      lineWeightTon: null,
    });
  }

  const contractIds = Array.from(
    new Set(
      rows.map((row) => Number(row.contractOrderId || row.contractId || 0)).filter((id) => id > 0)
    )
  );
  if (contractIds.length > 1) {
    throw new Error("总库存进入装车时，请按同一合同分批选择，不能跨合同混装");
  }
  const holdOrderIds = Array.from(
    new Set(rows.map((row) => Number(row.resolvedHoldOrderId || 0)).filter((id) => id > 0))
  );
  const listIds = Array.from(
    new Set(rows.map((row) => Number(row.listId || 0)).filter((id) => id > 0))
  );

  const headerContractId = contractIds.length === 1 ? contractIds[0] : null;
  const headerHoldOrderId = holdOrderIds.length === 1 ? holdOrderIds[0] : null;
  const headerListId = listIds.length === 1 ? listIds[0] : null;
  const baseRow = rows[0];

  return {
    items,
    header: {
      holdOrderId: headerHoldOrderId,
      listId: headerListId,
      listNameSnapshot:
        listIds.length === 1 ? toNullableString(baseRow?.listNameSnapshot) : "多来源库存",
      contractOrderId: headerContractId,
      contractNoSnapshot:
        contractIds.length === 1 ? toNullableString(baseRow?.contractNoSnapshot) : "多合同来源",
      buyerNameSnapshot:
        contractIds.length === 1 ? toNullableString(baseRow?.buyerNameSnapshot) : "多合同来源",
      factoryName:
        rows.length === 1 ? String(baseRow?.factoryName || "").trim() || "待填写" : "多库存来源",
    },
  };
}

function recalculateExistingItems(
  existingItems: LoadingOrderItemDetail[],
  updates: Array<{
    id: number;
    quantityTon: number | null;
    quantityCase: number | null;
    quantityPiece: number | null;
    packCountPerUnit: string | null;
    lineWeightTon: number | null;
  }>
) {
  const updateMap = new Map(updates.map((item) => [item.id, item]));

  return existingItems.map((item) => {
    const patch = updateMap.get(item.id);
    const quantityTon = patch ? patch.quantityTon : item.quantityTon;
    const quantityCase = patch ? patch.quantityCase : item.quantityCase;
    const quantityPiece = patch ? patch.quantityPiece : item.quantityPiece;
    const packCountPerUnit = patch ? patch.packCountPerUnit : item.packCountPerUnit;
    const manualLineWeightTon = patch ? patch.lineWeightTon : item.lineWeightTon;
    const lineWeight = calculateLoadingOrderItemWeight({
      quantityTon,
      quantityCase,
      quantityPiece,
      packCountPerUnit,
      weightPerPieceKg: item.weightPerPieceKg,
    });
    const lineWeightTon = manualLineWeightTon ?? null;
    const lineWeightKg = lineWeightTon != null ? round3(lineWeightTon * 1000) : null;

    return {
      ...item,
      quantityTon,
      quantityCase,
      quantityPiece,
      packCountPerUnit,
      weightPerPieceKg: lineWeight.weightPerPieceKg,
      lineWeightKg,
      lineWeightTon,
    };
  });
}

export async function getLoadingOrderDetailById(
  userId: number,
  loadingOrderId: number,
  executor: LoadingOrderExecutor = prisma
) {
  const orderRows = (await executor.$queryRawUnsafe(
    `
      SELECT
        id, userId, holdOrderId, listId, listNameSnapshot,
        contract_order_id AS contractOrderId,
        contract_no_snapshot AS contractNoSnapshot,
        buyer_name_snapshot AS buyerNameSnapshot,
        factoryName, companyName,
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

  const hasSupplierColumn = await hasHoldOrderSupplierColumn();
  const hasPurchaseOrderItems = await hasPurchaseOrderItemsTable();
  const linkedPurchaseSelect = hasPurchaseOrderItems
    ? "linkedPurchase.generatedPurchaseOrderId"
    : "NULL AS generatedPurchaseOrderId";
  const linkedPurchaseJoin = hasPurchaseOrderItems
    ? `
      LEFT JOIN (
        SELECT
          poi.source_inventory_id AS sourceInventoryId,
          MAX(poi.purchase_order_id) AS generatedPurchaseOrderId
        FROM purchase_order_items poi
        INNER JOIN purchase_orders po ON po.id = poi.purchase_order_id
        WHERE po.user_id = ?
          AND po.source_loading_order_id = ?
          AND poi.source_inventory_id IS NOT NULL
        GROUP BY poi.source_inventory_id
      ) linkedPurchase ON linkedPurchase.sourceInventoryId = loi.source_inventory_id
    `
    : "";
  const itemRows = (await executor.$queryRawUnsafe(
    `
      SELECT
        loi.id,
        loi.loadingOrderId,
        loi.productId,
        loi.\`key\`,
        loi.source_inventory_id AS sourceInventoryId,
        i.contract_id AS sourceContractId,
        co.contract_no AS sourceContractNoSnapshot,
        COALESCE(co.buyer_name, co.customer_name) AS sourceBuyerNameSnapshot,
        ${hasSupplierColumn ? "ho.supplier_name_snapshot" : "NULL"} AS sourceSupplierNameSnapshot,
        loi.hold_order_item_id AS holdOrderItemId,
        loi.source_item_key AS sourceItemKey,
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
        ${linkedPurchaseSelect},
        loi.createdAt,
        loi.updatedAt
      FROM loading_order_items loi
      LEFT JOIN product p ON p.id = loi.productId
      LEFT JOIN inventories i ON i.id = loi.source_inventory_id
      LEFT JOIN contract_orders co ON co.id = i.contract_id
      LEFT JOIN hold_orders ho ON ho.id = i.hold_order_id
      ${linkedPurchaseJoin}
      WHERE loadingOrderId = ?
      ORDER BY loi.id ASC
    `,
    ...(hasPurchaseOrderItems ? [userId, loadingOrderId] : []),
    loadingOrderId
  )) as LoadingOrderItemSqlRow[];
  const baseItems = itemRows.map((row) => enrichLoadingOrderItem(mapOrderItemRow(row)));
  const quoteMap = await getBestQuoteMapByKeys(
    baseItems.map((item) => String(item.sourceItemKey || item.key || "")).filter(Boolean),
    { canSeeNet: true }
  );
  const items = await Promise.all(
    baseItems.map(async (item) => {
      const quote = quoteMap[String(item.sourceItemKey || item.key || "")];
      const dbPack = await findPackCountPerUnitByProductAndSpec(executor, {
        productName: item.productNameSnapshot,
        productType: item.productType,
        specSnapshot: item.specSnapshot,
      });
      const packCountPerUnit = resolveLoadingItemPackCountPerUnit({
        currentPackCountPerUnit: item.packCountPerUnit ?? dbPack,
        quotePack: quote?.pack,
        measurementMode: item.measurementMode,
        productType: item.productType,
        productName: item.productNameSnapshot,
      });
      return packCountPerUnit && packCountPerUnit !== item.packCountPerUnit
        ? { ...item, packCountPerUnit }
        : item;
    })
  );
  const baseOrder = mapOrderRow(orderRow);
  const reservedMap =
    baseOrder.contractOrderId != null
      ? await loadReservedQuantityMapByKeys(
          userId,
          baseOrder.contractOrderId,
          items.map((item) => item.sourceItemKey || item.key),
          executor
        )
      : new Map<string, HoldReservedQuantityRow>();
  const itemsWithReserved = items.map((item) => {
    const reserved = reservedMap.get(String(item.sourceItemKey || item.key || "").trim());
    return {
      ...item,
      reservedQuantityTon: normalizePositiveNumber(reserved?.reservedTon),
      reservedQuantityCase: normalizePositiveNumber(reserved?.reservedCase),
      reservedQuantityPiece: toNullableInt(reserved?.reservedPiece),
    };
  });
  const totals = calculateLoadingOrderTotals(itemsWithReserved);

  return {
    ...baseOrder,
    totalWeightKg: totals.totalWeightKg ?? baseOrder.totalWeightKg,
    totalWeightTon: totals.totalWeightTon ?? baseOrder.totalWeightTon,
    items: itemsWithReserved,
  } satisfies LoadingOrderDetail;
}

export async function listLoadingOrdersByUser(
  userId: number,
  params?: { contractId?: number | null }
) {
  const rows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        lo.id,
        lo.userId,
        lo.holdOrderId,
        lo.listId,
        lo.listNameSnapshot,
        lo.contract_order_id AS contractOrderId,
        lo.contract_no_snapshot AS contractNoSnapshot,
        lo.buyer_name_snapshot AS buyerNameSnapshot,
        lo.factoryName,
        lo.companyName,
        lo.pickupPerson,
        lo.truckPlate,
        lo.itemCount,
        lo.totalWeightKg,
        lo.totalWeightTon,
        IF(link.deliveryOrderId IS NULL, 0, 1) AS isDelivered,
        link.deliveryOrderId AS deliveryOrderId,
        lo.remark,
        lo.createdAt,
        lo.updatedAt
      FROM loading_orders lo
      LEFT JOIN (
        SELECT
          loi.loadingOrderId,
          MAX(doi.delivery_order_id) AS deliveryOrderId
        FROM loading_order_items loi
        INNER JOIN delivery_order_items doi
          ON doi.source_loading_order_item_id = loi.id
        GROUP BY loi.loadingOrderId
      ) link ON link.loadingOrderId = lo.id
      WHERE lo.userId = ?
        AND (? IS NULL OR lo.contract_order_id = ?)
      ORDER BY createdAt DESC, id DESC
    `,
    userId,
    params?.contractId ?? null,
    params?.contractId ?? null
  )) as LoadingOrderSqlRow[];

  return rows.map(mapOrderRow);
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
            userId, holdOrderId, listId, listNameSnapshot, contract_order_id, contract_no_snapshot,
            buyer_name_snapshot, factoryName,
            companyName, pickupPerson, truckPlate, itemCount,
            totalWeightKg, totalWeightTon, remark, createdAt, updatedAt
          )
        VALUES
          (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?, ?, ?, ?, NOW(), NOW())
      `,
      userId,
      holdOrder.id,
      holdOrder.listId,
      holdOrder.listNameSnapshot,
      holdOrder.contractOrderId,
      holdOrder.contractNoSnapshot,
      holdOrder.buyerNameSnapshot,
      holdOrder.factoryName,
      items.length,
      totals.totalWeightKg,
      totals.totalWeightTon,
      holdOrder.remark
    );

    const insertedRows = (await tx.$queryRawUnsafe(`SELECT LAST_INSERT_ID() AS id`)) as Array<{
      id: number;
    }>;
    const createdId = Number(insertedRows[0]?.id || 0);
    if (!createdId) {
      throw new Error("创建装车单失败");
    }

    for (const item of items) {
      await tx.$executeRawUnsafe(
        `
          INSERT INTO loading_order_items
            (
              loadingOrderId, productId, \`key\`, source_inventory_id, hold_order_item_id, source_item_key,
              productNameSnapshot, specSnapshot, warehouseSnapshot, packCountPerUnit, quantityTon, quantityCase, quantityPiece, weightPerPieceKg,
              lineWeightKg, lineWeightTon, createdAt, updatedAt
            )
          VALUES
            (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
        `,
        createdId,
        item.productId,
        item.key,
        item.sourceInventoryId,
        item.holdOrderItemId,
        item.sourceItemKey,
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

export async function createOrGetLoadingOrderFromContract(userId: number, contractOrderId: number) {
  const existing = await getLoadingOrderRowByContractId(userId, contractOrderId);
  if (existing) {
    return getLoadingOrderDetailById(userId, Number(existing.id));
  }

  const { contract, items } = await buildInitialLoadingItemsFromContract(userId, contractOrderId);
  const totals = calculateLoadingOrderTotals(items);
  const factoryName = String(contract.sellerName || "").trim() || "待填写";

  const loadingOrderId = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(
      `
        INSERT INTO loading_orders
          (
            userId, holdOrderId, listId, listNameSnapshot, contract_order_id, contract_no_snapshot,
            buyer_name_snapshot, factoryName,
            companyName, pickupPerson, truckPlate, itemCount,
            totalWeightKg, totalWeightTon, remark, createdAt, updatedAt
          )
        VALUES
          (?, NULL, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?, ?, ?, ?, NOW(), NOW())
      `,
      userId,
      contract.sourceFavoriteListId,
      contract.listNameSnapshot,
      contract.id,
      contract.contractNo,
      contract.buyerName || contract.customerName,
      factoryName,
      items.length,
      totals.totalWeightKg,
      totals.totalWeightTon,
      contract.remark
    );

    const insertedRows = (await tx.$queryRawUnsafe(`SELECT LAST_INSERT_ID() AS id`)) as Array<{
      id: number;
    }>;
    const createdId = Number(insertedRows[0]?.id || 0);
    if (!createdId) {
      throw new Error("创建装车单失败");
    }

    for (const item of items) {
      await tx.$executeRawUnsafe(
        `
          INSERT INTO loading_order_items
            (
              loadingOrderId, productId, \`key\`, source_inventory_id, hold_order_item_id, source_item_key,
              productNameSnapshot, specSnapshot, warehouseSnapshot, packCountPerUnit, quantityTon, quantityCase, quantityPiece, weightPerPieceKg,
              lineWeightKg, lineWeightTon, createdAt, updatedAt
            )
          VALUES
            (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
        `,
        createdId,
        item.productId,
        item.key,
        item.sourceInventoryId,
        item.holdOrderItemId,
        item.sourceItemKey,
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

export async function createLoadingOrderFromInventoryIds(
  userId: number,
  inventoryIds: number[],
  options?: LoadingOrderMutationOptions
) {
  const { header, items } = await buildInitialLoadingItemsFromInventories(
    userId,
    inventoryIds,
    options?.executor
  );
  if (!items.length) {
    throw new Error("未找到可装车的库存明细");
  }

  const totals = calculateLoadingOrderTotals(items);

  const loadingOrderId = await runLoadingOrderTransaction(options, async (tx) => {
    const inventoryMap = await loadInventoryAdjustmentsMap(
      tx,
      userId,
      items.map((item) => Number(item.sourceInventoryId || 0))
    );

    await tx.$executeRawUnsafe(
      `
        INSERT INTO loading_orders
          (
            userId, holdOrderId, listId, listNameSnapshot, contract_order_id, contract_no_snapshot,
            buyer_name_snapshot, factoryName,
            companyName, pickupPerson, truckPlate, itemCount,
            totalWeightKg, totalWeightTon, remark, createdAt, updatedAt
          )
        VALUES
          (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?, ?, ?, ?, NOW(), NOW())
      `,
      userId,
      header.holdOrderId,
      header.listId,
      header.listNameSnapshot,
      header.contractOrderId,
      header.contractNoSnapshot,
      header.buyerNameSnapshot,
      header.factoryName,
      items.length,
      totals.totalWeightKg,
      totals.totalWeightTon,
      "库存装车创建"
    );

    const insertedRows = (await tx.$queryRawUnsafe(`SELECT LAST_INSERT_ID() AS id`)) as Array<{
      id: number;
    }>;
    const createdId = Number(insertedRows[0]?.id || 0);
    if (!createdId) {
      throw new Error("创建装车单失败");
    }

    for (const item of items) {
      await tx.$executeRawUnsafe(
        `
          INSERT INTO loading_order_items
            (
              loadingOrderId, productId, \`key\`, source_inventory_id, hold_order_item_id, source_item_key,
              productNameSnapshot, specSnapshot, warehouseSnapshot, packCountPerUnit, quantityTon, quantityCase, quantityPiece, weightPerPieceKg,
              lineWeightKg, lineWeightTon, createdAt, updatedAt
            )
          VALUES
            (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
        `,
        createdId,
        item.productId,
        item.key,
        item.sourceInventoryId,
        item.holdOrderItemId,
        item.sourceItemKey,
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

      if (item.sourceInventoryId) {
        const inventory = inventoryMap.get(Number(item.sourceInventoryId));
        if (!inventory) {
          throw new Error(`来源库存 #${item.sourceInventoryId} 不存在`);
        }

        await applyInventoryAdjustment(
          tx,
          userId,
          inventory,
          -getItemInventoryQuantity(item),
          -getItemWeightTon(item),
          -getItemPieceCount(item)
        );
      }
    }

    return createdId;
  });

  return getLoadingOrderDetailById(userId, loadingOrderId, options?.executor);
}

export async function updateLoadingOrder(
  userId: number,
  loadingOrderId: number,
  payload: LoadingOrderUpdatePayload,
  options?: LoadingOrderMutationOptions
) {
  const existing = await getLoadingOrderDetailById(userId, loadingOrderId, options?.executor);
  if (!existing) {
    throw new Error("装车单不存在");
  }

  const normalizedItems = Array.isArray(payload.items) ? normalizeUpdateItems(payload.items) : null;
  if (normalizedItems && normalizedItems.length === 0) {
    throw new Error("请至少保留一项商品");
  }

  const nextItems = normalizedItems
    ? recalculateExistingItems(existing.items, normalizedItems)
    : existing.items;
  const totals = calculateLoadingOrderTotals(nextItems);
  const supplementRequirement = await buildSupplementHoldRequirement(
    userId,
    loadingOrderId,
    existing,
    nextItems,
    options?.executor
  );
  if (supplementRequirement) {
    throw supplementRequirement;
  }

  await runLoadingOrderTransaction(options, async (tx) => {
    const sourceInventoryIds = existing.items
      .map((item) => Number(item.sourceInventoryId || 0))
      .filter((id) => id > 0);
    const inventoryMap = await loadInventoryAdjustmentsMap(tx, userId, sourceInventoryIds);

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
      const existingItemIds = new Set(existing.items.map((item) => item.id));
      for (const item of normalizedItems) {
        if (!existingItemIds.has(item.id)) {
          throw new Error("装车商品不存在");
        }
      }

      const existingItemMap = new Map(existing.items.map((item) => [item.id, item]));

      for (const item of nextItems) {
        const previous = existingItemMap.get(item.id);
        if (!previous) {
          throw new Error("装车商品不存在");
        }

        if (item.sourceInventoryId) {
          const inventory = inventoryMap.get(Number(item.sourceInventoryId));
          if (!inventory) {
            throw new Error(`来源库存 #${item.sourceInventoryId} 不存在`);
          }

          const deltaQuantity = round3(
            getItemInventoryQuantity(previous) - getItemInventoryQuantity(item)
          );
          const deltaWeightTon = round3(getItemWeightTon(previous) - getItemWeightTon(item));
          const deltaPieceCount = getItemPieceCount(previous) - getItemPieceCount(item);

          await applyInventoryAdjustment(
            tx,
            userId,
            inventory,
            deltaQuantity,
            deltaWeightTon,
            deltaPieceCount
          );
        }

        await tx.$executeRawUnsafe(
          `
            UPDATE loading_order_items
            SET quantityTon = ?, quantityCase = ?, quantityPiece = ?, packCountPerUnit = ?, weightPerPieceKg = ?,
                lineWeightKg = ?, lineWeightTon = ?, updatedAt = NOW()
            WHERE loadingOrderId = ?
              AND id = ?
          `,
          item.quantityTon,
          item.quantityCase,
          item.quantityPiece,
          item.packCountPerUnit,
          item.weightPerPieceKg,
          item.lineWeightKg,
          item.lineWeightTon,
          loadingOrderId,
          item.id
        );
      }
    }
  });

  return getLoadingOrderDetailById(userId, loadingOrderId, options?.executor);
}

export async function deleteLoadingOrder(
  userId: number,
  loadingOrderId: number,
  options?: LoadingOrderMutationOptions
) {
  const existing = await getLoadingOrderDetailById(userId, loadingOrderId, options?.executor);
  if (!existing) {
    throw new Error("装车单不存在");
  }

  try {
    await runLoadingOrderTransaction(options, async (tx) => {
      const sourceInventoryIds = existing.items
        .map((item) => Number(item.sourceInventoryId || 0))
        .filter((id) => id > 0);
      const inventoryMap = await loadInventoryAdjustmentsMap(tx, userId, sourceInventoryIds);

      for (const item of existing.items) {
        if (!item.sourceInventoryId) continue;
        const inventory = inventoryMap.get(Number(item.sourceInventoryId));
        if (!inventory) {
          throw new Error(`来源库存 #${item.sourceInventoryId} 不存在`);
        }

        await applyInventoryAdjustment(
          tx,
          userId,
          inventory,
          getItemInventoryQuantity(item),
          getItemWeightTon(item),
          getItemPieceCount(item)
        );
      }

      await tx.$executeRawUnsafe(
        `
          DELETE FROM loading_orders
          WHERE id = ?
            AND userId = ?
        `,
        loadingOrderId,
        userId
      );
    });
  } catch (error) {
    const translatedMessage = translateLoadingOrderDeleteError(error);
    if (translatedMessage) {
      throw new Error(translatedMessage);
    }
    throw error;
  }

  return {
    id: loadingOrderId,
    holdOrderId: existing.holdOrderId,
  };
}
