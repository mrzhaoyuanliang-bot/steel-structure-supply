// src/lib/purchase-orders.ts

import { toBusinessIsoString } from "@/lib/date";
import { getInventoryById } from "@/lib/inventory";
import { getLoadingOrderDetailById } from "@/lib/loading-orders";
import { prisma } from "@/lib/prisma";
import type {
  PurchaseOrderDetail,
  PurchaseOrderItemDetail,
  PurchaseOrderItemUpdatePayload,
  PurchaseOrderUpdatePayload,
} from "@/types/purchase-order";

type SqlDateValue = Date | string;

type PurchaseOrderSqlRow = {
  id: number;
  userId: number | null;
  contractId: number | null;
  holdOrderId: number | null;
  sourceLoadingOrderId: number | null;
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
  taxMode: string | null;
  taxRate: string | number | null;
  amountExclTax: string | number | null;
  taxAmount: string | number | null;
  amountInclTax: string | number | null;
  remark: string | null;
  status: string;
  createdAt: SqlDateValue;
  updatedAt: SqlDateValue;
};

type PurchaseOrderItemSqlRow = {
  id: number;
  purchaseOrderId: number;
  lineNo: number;
  sourceInventoryId: number | null;
  sourceHoldOrderId: number | null;
  sourceContractId: number | null;
  productName: string | null;
  productCategory: string | null;
  spec: string | null;
  thickness: string | null;
  width: string | number | null;
  length: string | number | null;
  quantity: string | number | null;
  settlementQuantity: string | number | null;
  unit: string | null;
  weight: string | number | null;
  pieceCount: number | null;
  unitPrice: string | number | null;
  taxMode: string | null;
  amount: string | number | null;
  originalSpec: string | null;
  currentSpec: string | null;
  isConvertedFromInventory: boolean | number;
  conversionId: number | null;
  remark: string | null;
  sortOrder: number | null;
  createdAt: SqlDateValue;
  updatedAt: SqlDateValue;
};

type PurchaseOrderColumns = {
  userId: boolean;
  contractId: boolean;
  holdOrderId: boolean;
  inventoryId: boolean;
  supplierNameSnapshot: boolean;
  remark: boolean;
};

let purchaseOrderColumnsCache: PurchaseOrderColumns | null = null;
let purchaseOrderItemsTableExistsCache: boolean | null = null;
let purchaseOrderItemSettlementColumnCache: boolean | null = null;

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

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

function buildPurchaseNo() {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `CG${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(
    now.getHours()
  )}${pad(now.getMinutes())}${pad(now.getSeconds())}${Math.floor(Math.random() * 90 + 10)}`;
}

function parseThicknessFromSpec(spec: string | null) {
  const text = String(spec || "").trim();
  if (!text) return null;
  const matched = text.match(/[xX*×]([0-9]+(?:\.[0-9]+)?)/);
  return matched?.[1] || null;
}

function resolvePurchaseOrderSpec(params: { originalSpec?: string | null; currentSpec?: string | null }) {
  return toNullableString(params.originalSpec) || toNullableString(params.currentSpec);
}

function resolveLoadingItemQuantity(item: {
  quantityTon?: number | null;
  quantityCase?: number | null;
  quantityPiece?: number | null;
}) {
  if (item.quantityTon != null) {
    return { quantity: round3(Number(item.quantityTon || 0)), unit: "吨" };
  }
  if (item.quantityPiece != null) {
    return { quantity: round3(Number(item.quantityPiece || 0)), unit: "支" };
  }
  if (item.quantityCase != null) {
    return { quantity: round3(Number(item.quantityCase || 0)), unit: "件" };
  }
  return { quantity: 0, unit: null as string | null };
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
      remark: fields.has("remark"),
    };
  } catch {
    purchaseOrderColumnsCache = {
      userId: false,
      contractId: false,
      holdOrderId: false,
      inventoryId: false,
      supplierNameSnapshot: false,
      remark: false,
    };
  }

  return purchaseOrderColumnsCache;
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

async function hasPurchaseOrderItemSettlementQuantityColumn() {
  if (purchaseOrderItemSettlementColumnCache != null) return purchaseOrderItemSettlementColumnCache;
  try {
    const rows = (await prisma.$queryRawUnsafe(`SHOW COLUMNS FROM purchase_order_items`)) as Array<{
      Field: string;
    }>;
    purchaseOrderItemSettlementColumnCache = rows.some(
      (row) => String(row.Field || "") === "settlement_quantity"
    );
  } catch {
    purchaseOrderItemSettlementColumnCache = false;
  }
  return purchaseOrderItemSettlementColumnCache;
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

function mapOrderRow(row: PurchaseOrderSqlRow): PurchaseOrderDetail {
  return {
    id: Number(row.id),
    userId: row.userId == null ? 0 : Number(row.userId),
    contractId: row.contractId == null ? null : Number(row.contractId),
    holdOrderId: row.holdOrderId == null ? null : Number(row.holdOrderId),
    sourceLoadingOrderId:
      row.sourceLoadingOrderId == null ? null : Number(row.sourceLoadingOrderId),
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
    taxMode: toNullableString(row.taxMode),
    taxRate: toNullableNumber(row.taxRate),
    amountExclTax: toNullableNumber(row.amountExclTax),
    taxAmount: toNullableNumber(row.taxAmount),
    amountInclTax: toNullableNumber(row.amountInclTax),
    totalAmount: toNullableNumber(row.amountInclTax) ?? toNullableNumber(row.amountExclTax),
    remark: toNullableString(row.remark),
    status: String(row.status || "DRAFT").trim() || "DRAFT",
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  };
}

function mapItemRow(row: PurchaseOrderItemSqlRow): PurchaseOrderItemDetail {
  const quantity = toNullableNumber(row.quantity);
  const settlementQuantity = toNullableNumber(row.settlementQuantity) ?? quantity;
  return {
    id: Number(row.id),
    purchaseOrderId: Number(row.purchaseOrderId),
    lineNo: Number(row.lineNo),
    sourceInventoryId: row.sourceInventoryId == null ? null : Number(row.sourceInventoryId),
    sourceHoldOrderId: row.sourceHoldOrderId == null ? null : Number(row.sourceHoldOrderId),
    sourceContractId: row.sourceContractId == null ? null : Number(row.sourceContractId),
    productName: toNullableString(row.productName) || "—",
    productCategory: toNullableString(row.productCategory),
    spec: toNullableString(row.spec),
    thickness: toNullableString(row.thickness),
    width: toNullableNumber(row.width),
    length: toNullableNumber(row.length),
    quantity,
    settlementQuantity,
    unit: toNullableString(row.unit),
    weight: toNullableNumber(row.weight),
    pieceCount: row.pieceCount == null ? null : Number(row.pieceCount),
    unitPrice: toNullableNumber(row.unitPrice),
    taxMode: toNullableString(row.taxMode),
    amount: toNullableNumber(row.amount),
    originalSpec: toNullableString(row.originalSpec),
    currentSpec: toNullableString(row.currentSpec),
    isConvertedFromInventory: Boolean(row.isConvertedFromInventory),
    conversionId: row.conversionId == null ? null : Number(row.conversionId),
    remark: toNullableString(row.remark),
    sortOrder: Number(row.sortOrder || 0),
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  };
}

function buildLegacyItem(order: PurchaseOrderDetail): PurchaseOrderItemDetail {
  return {
    id: 0,
    purchaseOrderId: order.id,
    lineNo: 1,
    sourceInventoryId: order.inventoryId,
    sourceHoldOrderId: order.holdOrderId,
    sourceContractId: order.contractId,
    productName: order.productName || "—",
    productCategory: null,
    spec: order.spec,
    thickness: parseThicknessFromSpec(order.spec),
    width: null,
    length: null,
    quantity: order.quantity,
    settlementQuantity: order.quantity,
    unit: order.unit || null,
    weight: order.realWeight,
    pieceCount: null,
    unitPrice: order.unitPrice,
    taxMode: order.taxMode,
    amount: order.totalAmount,
    originalSpec: order.spec,
    currentSpec: order.spec,
    isConvertedFromInventory: false,
    conversionId: null,
    remark: order.remark,
    sortOrder: 0,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

async function listPurchaseOrderItems(purchaseOrderId: number) {
  if (!(await hasPurchaseOrderItemsTable())) return [];
  const hasSettlementQuantity = await hasPurchaseOrderItemSettlementQuantityColumn();
  try {
    const rows = (await prisma.$queryRawUnsafe(
      `
        SELECT
          id,
          purchase_order_id AS purchaseOrderId,
          line_no AS lineNo,
          source_inventory_id AS sourceInventoryId,
          source_hold_order_id AS sourceHoldOrderId,
          source_contract_id AS sourceContractId,
          product_name AS productName,
          product_category AS productCategory,
          spec,
          thickness,
          width,
          length,
          quantity,
          ${hasSettlementQuantity ? "settlement_quantity" : "quantity"} AS settlementQuantity,
          unit,
          weight,
          piece_count AS pieceCount,
          unit_price AS unitPrice,
          tax_mode AS taxMode,
          amount,
          original_spec AS originalSpec,
          current_spec AS currentSpec,
          is_converted_from_inventory AS isConvertedFromInventory,
          conversion_id AS conversionId,
          remark,
          sort_order AS sortOrder,
          created_at AS createdAt,
          updated_at AS updatedAt
        FROM purchase_order_items
        WHERE purchase_order_id = ?
        ORDER BY sort_order ASC, line_no ASC, id ASC
      `,
      purchaseOrderId
    )) as PurchaseOrderItemSqlRow[];

    return rows.map(mapItemRow);
  } catch (error) {
    if (!isMissingColumnOrTable(error)) throw error;
    return [];
  }
}

function summarizeItems(items: PurchaseOrderItemDetail[], fallbackTaxMode: string | null) {
  const totalQuantity = round3(
    items.reduce((sum, item) => sum + Number((item.settlementQuantity ?? item.quantity) || 0), 0)
  );
  const totalAmount = round2(items.reduce((sum, item) => sum + Number(item.amount || 0), 0));
  const totalWeight = round3(items.reduce((sum, item) => sum + Number(item.weight || 0), 0));
  const units = Array.from(new Set(items.map((item) => toNullableString(item.unit)).filter(Boolean))) as string[];
  const taxModes = Array.from(
    new Set(items.map((item) => toNullableString(item.taxMode)).filter(Boolean))
  ) as string[];
  return {
    totalQuantity,
    totalAmount,
    totalWeight,
    unit: units.length === 1 ? units[0] : units[0] || null,
    taxMode: taxModes.length === 1 ? taxModes[0] : fallbackTaxMode || "incl_tax",
  };
}

function normalizeItemPayload(
  item: PurchaseOrderItemUpdatePayload,
  index: number
): PurchaseOrderItemUpdatePayload {
  const quantity = toNullableNumber(item.quantity);
  const settlementQuantity = toNullableNumber(item.settlementQuantity) ?? quantity;
  const unitPrice = toNullableNumber(item.unitPrice);
  const amount = round2(Number(settlementQuantity || 0) * Number(unitPrice || 0));
  return {
    id: item.id == null ? null : Number(item.id),
    lineNo: item.lineNo == null ? index + 1 : Number(item.lineNo),
    sourceInventoryId: item.sourceInventoryId == null ? null : Number(item.sourceInventoryId),
    sourceHoldOrderId: item.sourceHoldOrderId == null ? null : Number(item.sourceHoldOrderId),
    sourceContractId: item.sourceContractId == null ? null : Number(item.sourceContractId),
    productName: toNullableString(item.productName),
    productCategory: toNullableString(item.productCategory),
    spec: toNullableString(item.spec),
    thickness: toNullableString(item.thickness),
    width: toNullableNumber(item.width),
    length: toNullableNumber(item.length),
    quantity,
    settlementQuantity,
    unit: toNullableString(item.unit),
    weight: toNullableNumber(item.weight),
    pieceCount: item.pieceCount == null ? null : Number(item.pieceCount),
    unitPrice,
    taxMode: toNullableString(item.taxMode) || "incl_tax",
    amount,
    originalSpec: toNullableString(item.originalSpec),
    currentSpec: toNullableString(item.currentSpec),
    isConvertedFromInventory: Boolean(item.isConvertedFromInventory),
    conversionId: item.conversionId == null ? null : Number(item.conversionId),
    remark: toNullableString(item.remark),
    sortOrder: item.sortOrder == null ? index : Number(item.sortOrder),
  };
}

async function validateSourceInventories(
  userId: number,
  items: PurchaseOrderItemUpdatePayload[],
  existingItems: PurchaseOrderItemDetail[] = []
) {
  const requestedByInventory = new Map<number, number>();
  for (const item of items) {
    if (!item.sourceInventoryId) continue;
    const inventoryId = Number(item.sourceInventoryId);
    const nextQuantity = round3((requestedByInventory.get(inventoryId) || 0) + Number(item.quantity || 0));
    requestedByInventory.set(inventoryId, nextQuantity);
  }

  const existingByInventory = new Map<number, number>();
  for (const item of existingItems) {
    if (!item.sourceInventoryId) continue;
    const inventoryId = Number(item.sourceInventoryId);
    const nextQuantity = round3((existingByInventory.get(inventoryId) || 0) + Number(item.quantity || 0));
    existingByInventory.set(inventoryId, nextQuantity);
  }

  for (const [inventoryId, requestedQuantity] of requestedByInventory.entries()) {
    const inventory = await getInventoryById(userId, inventoryId);
    if (!inventory) {
      throw new Error(`来源库存 #${inventoryId} 不存在`);
    }

    const availableQuantity = Number((inventory.availableQuantity ?? inventory.quantity) || 0);
    const existingQuantity = Number(existingByInventory.get(inventoryId) || 0);
    const allowedQuantity = round3(availableQuantity + existingQuantity);

    if (requestedQuantity - allowedQuantity > 0.0001) {
      throw new Error(`明细数量不能超过来源库存可用量，库存 #${inventoryId} 最多 ${allowedQuantity}`);
    }
  }

  for (const item of items) {
    const sourceQuantity = Number(item.quantity || 0);
    const settlementQuantity = Number((item.settlementQuantity ?? item.quantity) || 0);
    if (settlementQuantity + 0.0001 < sourceQuantity) {
      throw new Error("结算数量不能小于来源数量");
    }
  }
}

async function syncOrderSummaryFromItems(
  userId: number,
  purchaseOrderId: number,
  options?: {
    supplierNameSnapshot?: string | null;
    remark?: string | null;
    status?: string | null;
  }
) {
  const existing = await getPurchaseOrderById(userId, purchaseOrderId);
  if (!existing) throw new Error("进货单不存在");

  const items = await listPurchaseOrderItems(purchaseOrderId);
  const summary = summarizeItems(items, existing.taxMode);
  const supplierName =
    toNullableString(options?.supplierNameSnapshot) ||
    existing.supplierNameSnapshot ||
    "待填写供应商";
  const supplierId = await ensureSupplierIdByName(supplierName);
  const primaryItem = items[0] || null;

  await prisma.$executeRawUnsafe(
    `
      UPDATE purchase_orders
      SET supplier_id = ?,
          supplier_name_snapshot = ?,
          contract_id = ?,
          hold_order_id = ?,
          inventory_id = ?,
          product_name = ?,
          spec = ?,
          qty = ?,
          weight = ?,
          unit = ?,
          unit_price = ?,
          tax_mode = ?,
          amount_excl_tax = ?,
          amount_incl_tax = ?,
          remark = ?,
          status = ?,
          updated_at = NOW()
      WHERE id = ? AND user_id = ?
    `,
    supplierId,
    supplierName,
    primaryItem?.sourceContractId ?? existing.contractId,
    primaryItem?.sourceHoldOrderId ?? existing.holdOrderId,
    primaryItem?.sourceInventoryId ?? existing.inventoryId,
    primaryItem?.productName ?? existing.productName,
    primaryItem?.spec ?? existing.spec,
    summary.totalQuantity,
    summary.totalWeight || null,
    summary.unit,
    items.length === 1 ? primaryItem?.unitPrice ?? existing.unitPrice : null,
    summary.taxMode,
    summary.taxMode === "excl_tax" ? summary.totalAmount : null,
    summary.taxMode === "incl_tax" ? summary.totalAmount : null,
    toNullableString(options?.remark) ?? existing.remark,
    toNullableString(options?.status) || existing.status,
    purchaseOrderId,
    userId
  );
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
          po.source_loading_order_id AS sourceLoadingOrderId,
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
          po.tax_mode AS taxMode,
          po.tax_rate AS taxRate,
          po.amount_excl_tax AS amountExclTax,
          po.tax_amount AS taxAmount,
          po.amount_incl_tax AS amountInclTax,
          ${columns.remark ? "po.remark" : "NULL"} AS remark,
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

    return rows[0] ? mapOrderRow(rows[0]) : null;
  } catch (error) {
    if (!isMissingColumnOrTable(error)) throw error;
    return null;
  }
}

export async function getPurchaseOrderDetail(userId: number, purchaseOrderId: number) {
  const order = await getPurchaseOrderById(userId, purchaseOrderId);
  if (!order) return null;
  const items = await listPurchaseOrderItems(purchaseOrderId);
  return {
    order,
    items: items.length > 0 ? items : [buildLegacyItem(order)],
  };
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
  const hasSettlementQuantity = await hasPurchaseOrderItemSettlementQuantityColumn();
  const purchaseSpec = resolvePurchaseOrderSpec({
    originalSpec: inventory.originalSpec,
    currentSpec: inventory.currentSpec,
  });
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
      purchaseSpec,
      qty,
      inventory.weight,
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
    const nextId = Number(rows[0]?.id || 0);

    if (await hasPurchaseOrderItemsTable()) {
      if (hasSettlementQuantity) {
        await tx.$executeRawUnsafe(
          `
            INSERT INTO purchase_order_items (
              purchase_order_id,
              line_no,
              source_inventory_id,
              source_hold_order_id,
              source_contract_id,
              product_name,
              product_category,
              spec,
              thickness,
              quantity,
              settlement_quantity,
              unit,
              weight,
              piece_count,
              unit_price,
              tax_mode,
              amount,
              original_spec,
              current_spec,
              is_converted_from_inventory,
              conversion_id,
              remark,
              sort_order,
              created_at,
              updated_at
            ) VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'incl_tax', 0, ?, ?, ?, NULL, NULL, 0, NOW(), NOW())
          `,
          nextId,
          inventory.id,
          inventory.holdOrderId,
          inventory.contractId,
          inventory.productName,
          inventory.productCategory,
          purchaseSpec,
          inventory.thickness || parseThicknessFromSpec(purchaseSpec),
          inventory.quantity,
          inventory.quantity,
          inventory.unit,
          inventory.weight,
          inventory.pieceCount,
          inventory.originalSpec,
          inventory.currentSpec,
          inventory.isConverted
        );
      } else {
        await tx.$executeRawUnsafe(
          `
            INSERT INTO purchase_order_items (
              purchase_order_id,
              line_no,
              source_inventory_id,
              source_hold_order_id,
              source_contract_id,
              product_name,
              product_category,
              spec,
              thickness,
              quantity,
              unit,
              weight,
              piece_count,
              unit_price,
              tax_mode,
              amount,
              original_spec,
              current_spec,
              is_converted_from_inventory,
              conversion_id,
              remark,
              sort_order,
              created_at,
              updated_at
            ) VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'incl_tax', 0, ?, ?, ?, NULL, NULL, 0, NOW(), NOW())
          `,
          nextId,
          inventory.id,
          inventory.holdOrderId,
          inventory.contractId,
          inventory.productName,
          inventory.productCategory,
          purchaseSpec,
          inventory.thickness || parseThicknessFromSpec(purchaseSpec),
          inventory.quantity,
          inventory.unit,
          inventory.weight,
          inventory.pieceCount,
          inventory.originalSpec,
          inventory.currentSpec,
          inventory.isConverted
        );
      }
    }

    return nextId;
  });

  const purchaseOrder = await getPurchaseOrderById(userId, createdId);
  if (!purchaseOrder) throw new Error("生成进货单失败");
  return purchaseOrder;
}

export async function createPurchaseOrderFromLoadingOrder(userId: number, loadingOrderId: number) {
  const columns = await getPurchaseOrderColumns();
  if (!columns.userId || !columns.inventoryId || !columns.contractId || !columns.holdOrderId) {
    throw new Error("当前数据库中的 purchase_orders 仍是旧结构，请先补齐库存链路字段后再生成进货单");
  }

  const existingRows = (await prisma.$queryRawUnsafe(
    `
      SELECT id
      FROM purchase_orders
      WHERE user_id = ? AND source_loading_order_id = ?
      ORDER BY id DESC
      LIMIT 1
    `,
    userId,
    loadingOrderId
  ).catch((error) => {
    if (isMissingColumnOrTable(error)) return [] as Array<{ id: number }>;
    throw error;
  })) as Array<{ id: number }>;

  if (existingRows[0]?.id) {
    const existing = await getPurchaseOrderById(userId, Number(existingRows[0].id));
    if (!existing) throw new Error("进货单不存在");
    return existing;
  }

  const loadingOrder = await getLoadingOrderDetailById(userId, loadingOrderId);
  if (!loadingOrder) throw new Error("装车单不存在");
  if (!loadingOrder.items.length) throw new Error("装车单没有可生成进货单的明细");

  const inventoryRows = await Promise.all(
    loadingOrder.items.map(async (item) => {
      if (!item.sourceInventoryId) {
        throw new Error("装车明细缺少来源库存，不能生成进货单");
      }
      const inventory = await getInventoryById(userId, Number(item.sourceInventoryId));
      if (!inventory) {
        throw new Error(`来源库存 #${item.sourceInventoryId} 不存在`);
      }
      return { item, inventory };
    })
  );

  const primary = inventoryRows[0];
  const supplierName = primary.inventory.supplierNameSnapshot || loadingOrder.factoryName || "待填写供应商";
  const supplierId = await ensureSupplierIdByName(supplierName);
  const hasSettlementQuantity = await hasPurchaseOrderItemSettlementQuantityColumn();
  const createdId = await prisma.$transaction(async (tx) => {
    const primarySpec = resolvePurchaseOrderSpec({
      originalSpec: primary.inventory.originalSpec,
      currentSpec: primary.inventory.currentSpec,
    });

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
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'incl_tax', ?, ?, ?, ?, 0, NULL, NULL, 'DRAFT', NULL, NOW(), NOW())
      `,
      buildPurchaseNo(),
      supplierId,
      loadingOrder.id,
      userId,
      primary.inventory.contractId,
      primary.inventory.holdOrderId,
      primary.inventory.id,
      columns.supplierNameSnapshot ? supplierName : null,
      primary.inventory.productName,
      primarySpec,
      loadingOrder.totalWeightTon,
      loadingOrder.totalWeightTon,
      "吨",
      null,
      null,
      null,
      null,
      null
    );

    const rows = (await tx.$queryRawUnsafe(`SELECT LAST_INSERT_ID() AS id`)) as Array<{
      id: bigint | number;
    }>;
    const nextId = Number(rows[0]?.id || 0);

    if (await hasPurchaseOrderItemsTable()) {
      for (const [index, entry] of inventoryRows.entries()) {
        const purchaseSpec = resolvePurchaseOrderSpec({
          originalSpec: entry.inventory.originalSpec,
          currentSpec: entry.inventory.currentSpec,
        });
        const loadingQuantity = resolveLoadingItemQuantity(entry.item);
        if (hasSettlementQuantity) {
          await tx.$executeRawUnsafe(
            `
              INSERT INTO purchase_order_items (
                purchase_order_id,
                line_no,
                source_inventory_id,
                source_hold_order_id,
                source_contract_id,
                product_name,
                product_category,
                spec,
                thickness,
                quantity,
                settlement_quantity,
                unit,
                weight,
                piece_count,
                unit_price,
                tax_mode,
                amount,
                original_spec,
                current_spec,
                is_converted_from_inventory,
                conversion_id,
                remark,
                sort_order,
                created_at,
                updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'incl_tax', 0, ?, ?, ?, NULL, NULL, ?, NOW(), NOW())
            `,
            nextId,
            index + 1,
            entry.inventory.id,
            entry.inventory.holdOrderId,
            entry.inventory.contractId,
            entry.inventory.productName,
            entry.inventory.productCategory,
            purchaseSpec,
            entry.inventory.thickness || parseThicknessFromSpec(purchaseSpec),
            loadingQuantity.quantity,
            loadingQuantity.quantity,
            loadingQuantity.unit || entry.inventory.unit,
            entry.item.lineWeightTon,
            loadingQuantity.unit === "支"
              ? Math.max(0, Math.round(Number(entry.item.quantityPiece || 0)))
              : entry.inventory.pieceCount,
            entry.inventory.originalSpec,
            entry.inventory.currentSpec,
            entry.inventory.isConverted,
            index
          );
        } else {
          await tx.$executeRawUnsafe(
            `
              INSERT INTO purchase_order_items (
                purchase_order_id,
                line_no,
                source_inventory_id,
                source_hold_order_id,
                source_contract_id,
                product_name,
                product_category,
                spec,
                thickness,
                quantity,
                unit,
                weight,
                piece_count,
                unit_price,
                tax_mode,
                amount,
                original_spec,
                current_spec,
                is_converted_from_inventory,
                conversion_id,
                remark,
                sort_order,
                created_at,
                updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'incl_tax', 0, ?, ?, ?, NULL, NULL, ?, NOW(), NOW())
            `,
            nextId,
            index + 1,
            entry.inventory.id,
            entry.inventory.holdOrderId,
            entry.inventory.contractId,
            entry.inventory.productName,
            entry.inventory.productCategory,
            purchaseSpec,
            entry.inventory.thickness || parseThicknessFromSpec(purchaseSpec),
            loadingQuantity.quantity,
            loadingQuantity.unit || entry.inventory.unit,
            entry.item.lineWeightTon,
            loadingQuantity.unit === "支"
              ? Math.max(0, Math.round(Number(entry.item.quantityPiece || 0)))
              : entry.inventory.pieceCount,
            entry.inventory.originalSpec,
            entry.inventory.currentSpec,
            entry.inventory.isConverted,
            index
          );
        }
      }
    }

    return nextId;
  });

  const purchaseOrder = await getPurchaseOrderById(userId, createdId);
  if (!purchaseOrder) throw new Error("生成进货单失败");
  return purchaseOrder;
}

export async function importInventoriesToPurchaseOrder(
  userId: number,
  purchaseOrderId: number,
  inventoryIds: number[]
) {
  if (!(await hasPurchaseOrderItemsTable())) {
    throw new Error("当前数据库尚未创建 purchase_order_items，请先执行本轮 DDL");
  }

  const existing = await getPurchaseOrderById(userId, purchaseOrderId);
  if (!existing) throw new Error("进货单不存在");

  const uniqueInventoryIds = Array.from(
    new Set(
      inventoryIds
        .map((id) => Number(id))
        .filter((id) => Number.isInteger(id) && id > 0)
    )
  );
  if (uniqueInventoryIds.length === 0) {
    throw new Error("请选择要导入的库存");
  }

  const currentItems = await listPurchaseOrderItems(purchaseOrderId);
  const importedInventoryIds = new Set(
    currentItems
      .map((item) => item.sourceInventoryId)
      .filter((id): id is number => id != null)
  );

  const inventories = await Promise.all(
    uniqueInventoryIds.map(async (inventoryId) => {
      const inventory = await getInventoryById(userId, inventoryId);
      if (!inventory) throw new Error(`库存 #${inventoryId} 不存在`);
      return inventory;
    })
  );

  const appendInventories = inventories.filter((inventory) => !importedInventoryIds.has(inventory.id));
  if (appendInventories.length === 0) {
    return getPurchaseOrderDetail(userId, purchaseOrderId);
  }

  const nextLineBase =
    currentItems.reduce((max, item) => Math.max(max, item.lineNo), 0) || 0;
  const hasSettlementQuantity = await hasPurchaseOrderItemSettlementQuantityColumn();

  await prisma.$transaction(async (tx) => {
    for (const [index, inventory] of appendInventories.entries()) {
      const lineNo = nextLineBase + index + 1;
      const purchaseSpec = resolvePurchaseOrderSpec({
        originalSpec: inventory.originalSpec,
        currentSpec: inventory.currentSpec,
      });
      if (hasSettlementQuantity) {
        await tx.$executeRawUnsafe(
          `
            INSERT INTO purchase_order_items (
              purchase_order_id,
              line_no,
              source_inventory_id,
              source_hold_order_id,
              source_contract_id,
              product_name,
              product_category,
              spec,
              thickness,
              quantity,
              settlement_quantity,
              unit,
              weight,
              piece_count,
              unit_price,
              tax_mode,
              amount,
              original_spec,
              current_spec,
              is_converted_from_inventory,
              conversion_id,
              remark,
              sort_order,
              created_at,
              updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, NOW(), NOW())
          `,
          purchaseOrderId,
          lineNo,
          inventory.id,
          inventory.holdOrderId,
          inventory.contractId,
          inventory.productName,
          inventory.productCategory,
          purchaseSpec,
          inventory.thickness || parseThicknessFromSpec(purchaseSpec),
          inventory.quantity,
          inventory.quantity,
          inventory.unit,
          inventory.weight,
          inventory.pieceCount,
          null,
          existing.taxMode || "incl_tax",
          0,
          inventory.originalSpec,
          inventory.currentSpec,
          inventory.isConverted,
          lineNo
        );
      } else {
        await tx.$executeRawUnsafe(
          `
            INSERT INTO purchase_order_items (
              purchase_order_id,
              line_no,
              source_inventory_id,
              source_hold_order_id,
              source_contract_id,
              product_name,
              product_category,
              spec,
              thickness,
              quantity,
              unit,
              weight,
              piece_count,
              unit_price,
              tax_mode,
              amount,
              original_spec,
              current_spec,
              is_converted_from_inventory,
              conversion_id,
              remark,
              sort_order,
              created_at,
              updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, NOW(), NOW())
          `,
          purchaseOrderId,
          lineNo,
          inventory.id,
          inventory.holdOrderId,
          inventory.contractId,
          inventory.productName,
          inventory.productCategory,
          purchaseSpec,
          inventory.thickness || parseThicknessFromSpec(purchaseSpec),
          inventory.quantity,
          inventory.unit,
          inventory.weight,
          inventory.pieceCount,
          null,
          existing.taxMode || "incl_tax",
          0,
          inventory.originalSpec,
          inventory.currentSpec,
          inventory.isConverted,
          lineNo
        );
      }
    }
  });

  await syncOrderSummaryFromItems(userId, purchaseOrderId, {
    supplierNameSnapshot: existing.supplierNameSnapshot,
    status: existing.status,
    remark: existing.remark,
  });

  return getPurchaseOrderDetail(userId, purchaseOrderId);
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

  const hasItemsTable = await hasPurchaseOrderItemsTable();
  const nextStatus = toNullableString(payload.status) || existing.status;
  const nextRemark =
    payload.remark === undefined ? existing.remark : toNullableString(payload.remark);

  if (hasItemsTable && Array.isArray(payload.items)) {
    const normalizedItems = payload.items.map(normalizeItemPayload).filter((item) => item.productName);
    if (normalizedItems.length === 0) {
      throw new Error("进货单至少保留一条明细");
    }

    const existingItems = await listPurchaseOrderItems(purchaseOrderId);
    await validateSourceInventories(userId, normalizedItems, existingItems);
    const hasSettlementQuantity = await hasPurchaseOrderItemSettlementQuantityColumn();

    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        `DELETE FROM purchase_order_items WHERE purchase_order_id = ?`,
        purchaseOrderId
      );

      for (const [index, item] of normalizedItems.entries()) {
        if (hasSettlementQuantity) {
          await tx.$executeRawUnsafe(
            `
              INSERT INTO purchase_order_items (
                purchase_order_id,
                line_no,
                source_inventory_id,
                source_hold_order_id,
                source_contract_id,
                product_name,
                product_category,
                spec,
                thickness,
                width,
                length,
                quantity,
                settlement_quantity,
                unit,
                weight,
                piece_count,
                unit_price,
                tax_mode,
                amount,
                original_spec,
                current_spec,
                is_converted_from_inventory,
                conversion_id,
                remark,
                sort_order,
                created_at,
                updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
            `,
            purchaseOrderId,
            item.lineNo ?? index + 1,
            item.sourceInventoryId,
            item.sourceHoldOrderId,
            item.sourceContractId,
            item.productName,
            item.productCategory,
            item.spec,
            item.thickness,
            item.width,
            item.length,
            item.quantity,
            item.settlementQuantity ?? item.quantity,
            item.unit,
            item.weight,
            item.pieceCount,
            item.unitPrice,
            item.taxMode,
            item.amount,
            item.originalSpec,
            item.currentSpec,
            item.isConvertedFromInventory ? 1 : 0,
            item.conversionId,
            item.remark,
            item.sortOrder ?? index
          );
        } else {
          await tx.$executeRawUnsafe(
            `
              INSERT INTO purchase_order_items (
                purchase_order_id,
                line_no,
                source_inventory_id,
                source_hold_order_id,
                source_contract_id,
                product_name,
                product_category,
                spec,
                thickness,
                width,
                length,
                quantity,
                unit,
                weight,
                piece_count,
                unit_price,
                tax_mode,
                amount,
                original_spec,
                current_spec,
                is_converted_from_inventory,
                conversion_id,
                remark,
                sort_order,
                created_at,
                updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
            `,
            purchaseOrderId,
            item.lineNo ?? index + 1,
            item.sourceInventoryId,
            item.sourceHoldOrderId,
            item.sourceContractId,
            item.productName,
            item.productCategory,
            item.spec,
            item.thickness,
            item.width,
            item.length,
            item.quantity,
            item.unit,
            item.weight,
            item.pieceCount,
            item.unitPrice,
            item.taxMode,
            item.amount,
            item.originalSpec,
            item.currentSpec,
            item.isConvertedFromInventory ? 1 : 0,
            item.conversionId,
            item.remark,
            item.sortOrder ?? index
          );
        }
      }
    });

    await syncOrderSummaryFromItems(userId, purchaseOrderId, {
      supplierNameSnapshot:
        payload.supplierNameSnapshot === undefined
          ? existing.supplierNameSnapshot
          : payload.supplierNameSnapshot,
      remark: nextRemark,
      status: nextStatus,
    });

    return getPurchaseOrderDetail(userId, purchaseOrderId);
  }

  const supplierName =
    toNullableString(payload.supplierNameSnapshot) ||
    existing.supplierNameSnapshot ||
    "待填写供应商";
  const supplierId = await ensureSupplierIdByName(supplierName);
  const quantity =
    payload.quantity == null ? existing.quantity : round3(Number(payload.quantity));
  const unit = toNullableString(payload.unit) || existing.unit;
  const realWeight =
    payload.realWeight === undefined ? existing.realWeight : toNullableNumber(payload.realWeight);
  const unitPrice =
    payload.unitPrice === undefined ? existing.unitPrice : toNullableNumber(payload.unitPrice);
  const taxMode =
    payload.taxMode === undefined
      ? existing.taxMode || "incl_tax"
      : toNullableString(payload.taxMode) || "incl_tax";
  const amount =
    payload.amountInclTax !== undefined
      ? toNullableNumber(payload.amountInclTax)
      : payload.amountExclTax !== undefined
        ? toNullableNumber(payload.amountExclTax)
        : round2(Number(quantity || 0) * Number(unitPrice || 0));

  await prisma.$executeRawUnsafe(
    `
      UPDATE purchase_orders
      SET supplier_id = ?,
          supplier_name_snapshot = ?,
          qty = ?,
          unit = ?,
          weight = ?,
          unit_price = ?,
          tax_mode = ?,
          amount_excl_tax = ?,
          amount_incl_tax = ?,
          remark = ?,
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
    taxMode,
    taxMode === "excl_tax" ? amount : null,
    taxMode === "incl_tax" ? amount : null,
    nextRemark,
    nextStatus,
    purchaseOrderId,
    userId
  );

  return getPurchaseOrderDetail(userId, purchaseOrderId);
}
