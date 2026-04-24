// src/lib/purchase-orders.ts

import { toBusinessIsoString } from "@/lib/date";
import { getInventoryById } from "@/lib/inventory";
import { getLoadingOrderDetailById } from "@/lib/loading-orders";
import { prisma } from "@/lib/prisma";
import type {
  PurchaseOrderDetail,
  PurchaseOrderFeeDetail,
  PurchaseOrderFeeInput,
  PurchaseOrderPaymentAdjustmentDetail,
  PurchaseOrderItemDetail,
  PurchaseOrderItemUpdatePayload,
  PurchaseOrderUpdatePayload,
} from "@/types/purchase-order";
import type { LoadingOrderItemDetail } from "@/types/loading-order";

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
  sourceQuantity?: string | number | null;
  sourceUnit?: string | null;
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

type PurchaseOrderFeeSqlRow = {
  id: number;
  purchaseOrderId: number;
  feeType: string;
  amount: string | number | null;
  remark: string | null;
  sortOrder: number | null;
  createdAt: SqlDateValue;
  updatedAt: SqlDateValue;
};

type PurchaseOrderPaymentAdjustmentSqlRow = {
  id: number;
  purchaseOrderId: number;
  acceptedShortfallAmount: string | number | null;
  remark: string | null;
  closedAt: SqlDateValue | null;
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
let purchaseOrderFeesTableExistsCache: boolean | null = null;
let purchasePaymentRecordsTableExistsCache: boolean | null = null;
let purchaseOrderPaymentAdjustmentsTableExistsCache: boolean | null = null;
let purchaseInvoiceRecordsTableExistsCache: boolean | null = null;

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

function normalizeFeeType(value: unknown): PurchaseOrderFeeInput["feeType"] {
  const normalized = String(value || "")
    .trim()
    .toUpperCase();
  if (
    normalized === "FREIGHT" ||
    normalized === "UNPACKING" ||
    normalized === "HOISTING" ||
    normalized === "WEIGHING" ||
    normalized === "PACKAGING"
  ) {
    return normalized;
  }
  return "OTHER";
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

function resolvePurchaseOrderSpec(params: {
  originalSpec?: string | null;
  currentSpec?: string | null;
}) {
  return toNullableString(params.originalSpec) || toNullableString(params.currentSpec);
}

function resolveHoldMappedSourceQuantity(item: {
  reservedQuantityTon?: number | null;
  reservedQuantityCase?: number | null;
  reservedQuantityPiece?: number | null;
  quantityTon?: number | null;
  quantityCase?: number | null;
  quantityPiece?: number | null;
}) {
  if (item.reservedQuantityPiece != null && Number(item.reservedQuantityPiece) > 0) {
    return {
      quantity: Math.round(Number(item.reservedQuantityPiece)),
      unit: "支",
    };
  }
  if (item.reservedQuantityTon != null && Number(item.reservedQuantityTon) > 0) {
    return {
      quantity: round3(Number(item.reservedQuantityTon)),
      unit: "吨",
    };
  }
  if (item.reservedQuantityCase != null && Number(item.reservedQuantityCase) > 0) {
    return {
      quantity: round3(Number(item.reservedQuantityCase)),
      unit: "件",
    };
  }
  if (item.quantityPiece != null && Number(item.quantityPiece) > 0) {
    return {
      quantity: Math.round(Number(item.quantityPiece)),
      unit: "支",
    };
  }
  if (item.quantityTon != null && Number(item.quantityTon) > 0) {
    return {
      quantity: round3(Number(item.quantityTon)),
      unit: "吨",
    };
  }
  if (item.quantityCase != null && Number(item.quantityCase) > 0) {
    return {
      quantity: round3(Number(item.quantityCase)),
      unit: "件",
    };
  }
  return { quantity: 0, unit: null as string | null };
}

function resolveLoadingReservedSourceQuantity(item: LoadingOrderItemDetail) {
  if (item.reservedQuantityPiece != null && Number(item.reservedQuantityPiece) > 0) {
    return {
      quantity: Math.round(Number(item.reservedQuantityPiece)),
      unit: "支",
    };
  }
  if (item.reservedQuantityTon != null && Number(item.reservedQuantityTon) > 0) {
    return {
      quantity: round3(Number(item.reservedQuantityTon)),
      unit: "吨",
    };
  }
  if (item.reservedQuantityCase != null && Number(item.reservedQuantityCase) > 0) {
    return {
      quantity: round3(Number(item.reservedQuantityCase)),
      unit: "件",
    };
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

async function hasPurchaseOrderFeesTable() {
  if (purchaseOrderFeesTableExistsCache != null) return purchaseOrderFeesTableExistsCache;
  try {
    await prisma.$queryRawUnsafe(`SELECT 1 FROM purchase_order_fees LIMIT 1`);
    purchaseOrderFeesTableExistsCache = true;
  } catch (error) {
    if (isMissingColumnOrTable(error)) {
      purchaseOrderFeesTableExistsCache = false;
    } else {
      throw error;
    }
  }
  return purchaseOrderFeesTableExistsCache;
}

async function hasPurchasePaymentRecordsTable() {
  if (purchasePaymentRecordsTableExistsCache != null) return purchasePaymentRecordsTableExistsCache;
  try {
    await prisma.$queryRawUnsafe(`SELECT 1 FROM purchase_payment_records LIMIT 1`);
    purchasePaymentRecordsTableExistsCache = true;
  } catch (error) {
    if (isMissingColumnOrTable(error)) {
      purchasePaymentRecordsTableExistsCache = false;
    } else {
      throw error;
    }
  }
  return purchasePaymentRecordsTableExistsCache;
}

async function hasPurchaseOrderPaymentAdjustmentsTable() {
  if (purchaseOrderPaymentAdjustmentsTableExistsCache != null) {
    return purchaseOrderPaymentAdjustmentsTableExistsCache;
  }
  try {
    await prisma.$queryRawUnsafe(`SELECT 1 FROM purchase_order_payment_adjustments LIMIT 1`);
    purchaseOrderPaymentAdjustmentsTableExistsCache = true;
  } catch (error) {
    if (isMissingColumnOrTable(error)) {
      purchaseOrderPaymentAdjustmentsTableExistsCache = false;
    } else {
      throw error;
    }
  }
  return purchaseOrderPaymentAdjustmentsTableExistsCache;
}

async function hasPurchaseInvoiceRecordsTable() {
  if (purchaseInvoiceRecordsTableExistsCache != null) {
    return purchaseInvoiceRecordsTableExistsCache;
  }
  try {
    await prisma.$queryRawUnsafe(`SELECT 1 FROM purchase_invoice_records LIMIT 1`);
    purchaseInvoiceRecordsTableExistsCache = true;
  } catch (error) {
    if (isMissingColumnOrTable(error)) {
      purchaseInvoiceRecordsTableExistsCache = false;
    } else {
      throw error;
    }
  }
  return purchaseInvoiceRecordsTableExistsCache;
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
    loadingPlace: null,
    remark: toNullableString(row.remark),
    status: String(row.status || "DRAFT").trim() || "DRAFT",
    fees: [],
    paymentAdjustment: null,
    paidAmount: 0,
    effectivePaidAmount: 0,
    pendingAmount: 0,
    unpaidAmount: 0,
    paymentProgress: 0,
    paymentStatus: "UNPAID",
    acceptedShortfallAmount: 0,
    shortfallRemark: null,
    shortfallClosedAt: null,
    isOverpaid: false,
    overpaidAmount: 0,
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
    sourceQuantity: quantity,
    sourceUnit: toNullableString(row.unit),
    weight: toNullableNumber(row.weight),
    pieceCount: row.pieceCount == null ? null : Number(row.pieceCount),
    unitPrice: toNullableNumber(row.unitPrice),
    taxMode: toNullableString(row.taxMode),
    amount: toNullableNumber(row.amount),
    originalSpec: toNullableString(row.originalSpec),
    currentSpec: toNullableString(row.currentSpec),
    isConvertedFromInventory: Boolean(row.isConvertedFromInventory),
    conversionId: row.conversionId == null ? null : Number(row.conversionId),
    loadingPlace: null,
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
    sourceQuantity: order.quantity,
    sourceUnit: order.unit || null,
    weight: order.realWeight,
    pieceCount: null,
    unitPrice: order.unitPrice,
    taxMode: order.taxMode,
    amount: order.totalAmount,
    originalSpec: order.spec,
    currentSpec: order.spec,
    isConvertedFromInventory: false,
    conversionId: null,
    loadingPlace: null,
    remark: order.remark,
    sortOrder: 0,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

function mapFeeRow(row: PurchaseOrderFeeSqlRow): PurchaseOrderFeeDetail {
  return {
    id: Number(row.id),
    purchaseOrderId: Number(row.purchaseOrderId),
    feeType: normalizeFeeType(row.feeType),
    amount: toNullableNumber(row.amount),
    remark: toNullableString(row.remark),
    sortOrder: Number(row.sortOrder || 0),
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  };
}

function mapPaymentAdjustmentRow(
  row: PurchaseOrderPaymentAdjustmentSqlRow
): PurchaseOrderPaymentAdjustmentDetail {
  return {
    id: Number(row.id),
    purchaseOrderId: Number(row.purchaseOrderId),
    acceptedShortfallAmount: round2(Number(row.acceptedShortfallAmount || 0)),
    remark: toNullableString(row.remark),
    closedAt: row.closedAt ? toIsoString(row.closedAt) : null,
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  };
}

async function listPurchaseOrderItems(purchaseOrderId: number) {
  if (!(await hasPurchaseOrderItemsTable())) return [];
  const hasSettlementQuantity = await hasPurchaseOrderItemSettlementQuantityColumn();
  try {
    const rows = (await prisma.$queryRawUnsafe(
      `
        SELECT
          poi.id,
          poi.purchase_order_id AS purchaseOrderId,
          poi.line_no AS lineNo,
          poi.source_inventory_id AS sourceInventoryId,
          poi.source_hold_order_id AS sourceHoldOrderId,
          poi.source_contract_id AS sourceContractId,
          poi.product_name AS productName,
          poi.product_category AS productCategory,
          poi.spec,
          poi.thickness,
          poi.width,
          poi.length,
          poi.quantity,
          poi.${hasSettlementQuantity ? "settlement_quantity" : "quantity"} AS settlementQuantity,
          poi.unit,
          poi.quantity AS sourceQuantity,
          poi.unit AS sourceUnit,
          poi.weight,
          poi.piece_count AS pieceCount,
          poi.unit_price AS unitPrice,
          poi.tax_mode AS taxMode,
          poi.amount,
          poi.original_spec AS originalSpec,
          poi.current_spec AS currentSpec,
          poi.is_converted_from_inventory AS isConvertedFromInventory,
          poi.conversion_id AS conversionId,
          poi.remark,
          poi.sort_order AS sortOrder,
          poi.created_at AS createdAt,
          poi.updated_at AS updatedAt
        FROM purchase_order_items poi
        LEFT JOIN inventories i ON i.id = poi.source_inventory_id
        WHERE poi.purchase_order_id = ?
        ORDER BY poi.sort_order ASC, poi.line_no ASC, poi.id ASC
      `,
      purchaseOrderId
    )) as PurchaseOrderItemSqlRow[];

    return rows.map(mapItemRow);
  } catch (error) {
    if (!isMissingColumnOrTable(error)) throw error;
    return [];
  }
}

async function listPurchaseOrderFees(purchaseOrderId: number) {
  if (!(await hasPurchaseOrderFeesTable())) return [];
  try {
    const rows = (await prisma.$queryRawUnsafe(
      `
        SELECT
          id,
          purchase_order_id AS purchaseOrderId,
          fee_type AS feeType,
          amount,
          remark,
          sort_order AS sortOrder,
          created_at AS createdAt,
          updated_at AS updatedAt
        FROM purchase_order_fees
        WHERE purchase_order_id = ?
        ORDER BY sort_order ASC, id ASC
      `,
      purchaseOrderId
    )) as PurchaseOrderFeeSqlRow[];

    return rows.map(mapFeeRow);
  } catch (error) {
    if (!isMissingColumnOrTable(error)) throw error;
    return [];
  }
}

async function getPurchaseOrderPaymentAdjustment(purchaseOrderId: number) {
  if (!(await hasPurchaseOrderPaymentAdjustmentsTable())) return null;
  try {
    const rows = (await prisma.$queryRawUnsafe(
      `
        SELECT
          id,
          purchase_order_id AS purchaseOrderId,
          accepted_shortfall_amount AS acceptedShortfallAmount,
          remark,
          closed_at AS closedAt,
          created_at AS createdAt,
          updated_at AS updatedAt
        FROM purchase_order_payment_adjustments
        WHERE purchase_order_id = ?
        LIMIT 1
      `,
      purchaseOrderId
    )) as PurchaseOrderPaymentAdjustmentSqlRow[];

    return rows[0] ? mapPaymentAdjustmentRow(rows[0]) : null;
  } catch (error) {
    if (!isMissingColumnOrTable(error)) throw error;
    return null;
  }
}

function summarizeItems(items: PurchaseOrderItemDetail[], fallbackTaxMode: string | null) {
  const totalQuantity = round3(
    items.reduce((sum, item) => sum + Number((item.settlementQuantity ?? item.quantity) || 0), 0)
  );
  const totalAmount = round2(items.reduce((sum, item) => sum + Number(item.amount || 0), 0));
  const totalWeight = round3(items.reduce((sum, item) => sum + Number(item.weight || 0), 0));
  const units = Array.from(
    new Set(items.map((item) => toNullableString(item.unit)).filter(Boolean))
  ) as string[];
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

async function getPurchaseOrderPaymentAggregate(purchaseOrderId: number) {
  if (!(await hasPurchasePaymentRecordsTable())) {
    return { paidAmount: 0 };
  }
  try {
    const rows = (await prisma.$queryRawUnsafe(
      `
        SELECT
          COALESCE(SUM(CASE WHEN status = 'POSTED' THEN amount ELSE 0 END), 0) AS paidAmount
        FROM purchase_payment_records
        WHERE purchase_order_id = ?
      `,
      purchaseOrderId
    )) as Array<{ paidAmount: string | number | null }>;

    return {
      paidAmount: round2(Number(rows[0]?.paidAmount || 0)),
    };
  } catch (error) {
    if (!isMissingColumnOrTable(error)) throw error;
    return { paidAmount: 0 };
  }
}

function computePurchaseOrderPaymentSummary(params: {
  cargoAmount: number;
  feeAmount: number;
  paidAmount: number;
  acceptedShortfallAmount?: number;
}) {
  const payableTotalAmount = round2(params.cargoAmount + params.feeAmount);
  const acceptedShortfallAmount = Math.max(0, round2(Number(params.acceptedShortfallAmount || 0)));
  const effectivePaidAmount = round2(params.paidAmount + acceptedShortfallAmount);
  const pendingAmount = round2(Math.max(0, payableTotalAmount - params.paidAmount));
  const unpaidAmount = round2(Math.max(0, payableTotalAmount - effectivePaidAmount));
  const overpaidAmount =
    params.paidAmount > payableTotalAmount ? round2(params.paidAmount - payableTotalAmount) : 0;
  const paymentProgress =
    payableTotalAmount > 0
      ? Math.min(100, round2((effectivePaidAmount / payableTotalAmount) * 100))
      : 0;
  const paymentStatus =
    effectivePaidAmount <= 0
      ? "UNPAID"
      : effectivePaidAmount < payableTotalAmount
        ? "PARTIAL"
        : "PAID";

  return {
    effectivePaidAmount,
    pendingAmount,
    unpaidAmount,
    overpaidAmount,
    paymentProgress,
    paymentStatus,
  } as const;
}

function normalizeItemPayload(
  item: PurchaseOrderItemUpdatePayload,
  index: number
): PurchaseOrderItemUpdatePayload {
  const quantity = toNullableNumber(item.quantity);
  const settlementQuantity = quantity;
  const weight = toNullableNumber(item.weight);
  const unitPrice = toNullableNumber(item.unitPrice);
  const amount = round2(Number(weight || 0) * Number(unitPrice || 0));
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
    weight,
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

function normalizeFeeInput(input: PurchaseOrderFeeInput, index: number): PurchaseOrderFeeInput {
  return {
    id: input.id,
    feeType: normalizeFeeType(input.feeType),
    amount: toNullableNumber(input.amount),
    remark: toNullableString(input.remark),
    sortOrder: Number.isInteger(input.sortOrder) ? Number(input.sortOrder) : index,
  };
}

function normalizePaymentAdjustmentInput(input: PurchaseOrderUpdatePayload["paymentAdjustment"]) {
  const acceptedShortfallAmount = Math.max(
    0,
    round2(Number(toNullableNumber(input?.acceptedShortfallAmount) || 0))
  );
  const remark = toNullableString(input?.remark);
  const closedAtText = toNullableString(input?.closedAt);
  const parsedClosedAt = closedAtText ? new Date(closedAtText) : null;
  return {
    acceptedShortfallAmount,
    remark,
    closedAt:
      acceptedShortfallAmount > 0
        ? parsedClosedAt && Number.isFinite(parsedClosedAt.getTime())
          ? parsedClosedAt
          : new Date()
        : null,
  };
}

function buildFeeTotals(fees: PurchaseOrderFeeInput[]) {
  const normalized = fees.map(normalizeFeeInput);
  const totalFeesRaw = normalized.reduce((sum, fee) => sum + (fee.amount || 0), 0);
  return {
    fees: normalized,
    totalFees: totalFeesRaw > 0 ? round2(totalFeesRaw) : 0,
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
    const nextQuantity = round3(
      (requestedByInventory.get(inventoryId) || 0) + Number(item.quantity || 0)
    );
    requestedByInventory.set(inventoryId, nextQuantity);
  }

  const existingByInventory = new Map<number, number>();
  for (const item of existingItems) {
    if (!item.sourceInventoryId) continue;
    const inventoryId = Number(item.sourceInventoryId);
    const nextQuantity = round3(
      (existingByInventory.get(inventoryId) || 0) + Number(item.quantity || 0)
    );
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
      throw new Error(
        `明细数量不能超过来源库存可用量，库存 #${inventoryId} 最多 ${allowedQuantity}`
      );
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
    items.length === 1 ? (primaryItem?.unitPrice ?? existing.unitPrice) : null,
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

export async function listPurchaseOrdersByUser(
  userId: number,
  params?: { contractId?: number | null }
) {
  const columns = await getPurchaseOrderColumns();
  if (!columns.userId || !columns.inventoryId) return [] as PurchaseOrderDetail[];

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
        WHERE po.user_id = ?
          AND (? IS NULL OR po.contract_id = ?)
        ORDER BY po.created_at DESC, po.id DESC
      `,
      userId,
      params?.contractId ?? null,
      params?.contractId ?? null
    )) as PurchaseOrderSqlRow[];

    return rows.map(mapOrderRow);
  } catch (error) {
    if (!isMissingColumnOrTable(error)) throw error;
    return [] as PurchaseOrderDetail[];
  }
}

export async function getPurchaseOrderDetail(userId: number, purchaseOrderId: number) {
  const order = await getPurchaseOrderById(userId, purchaseOrderId);
  if (!order) return null;
  let items = await listPurchaseOrderItems(purchaseOrderId);
  if (order.sourceLoadingOrderId) {
    const loadingOrder = await getLoadingOrderDetailById(userId, order.sourceLoadingOrderId);
    if (loadingOrder) {
      const loadingItemByInventoryId = new Map(
        loadingOrder.items
          .filter((item) => item.sourceInventoryId != null)
          .map((item) => [Number(item.sourceInventoryId), item] as const)
      );

      items = items.map((item) => {
        const currentSourceQuantity = Number(item.sourceQuantity || 0);
        if (currentSourceQuantity > 0) return item;
        if (!item.sourceInventoryId) return item;

        const matched = loadingItemByInventoryId.get(item.sourceInventoryId);
        if (!matched) return item;

        const fallback = resolveLoadingReservedSourceQuantity(matched);
        if (fallback.quantity <= 0) return item;

        return {
          ...item,
          sourceQuantity: fallback.quantity,
          sourceUnit: fallback.unit || item.sourceUnit || item.unit,
        };
      });
    }
  }
  const fees = await listPurchaseOrderFees(purchaseOrderId);
  const paymentAdjustment = await getPurchaseOrderPaymentAdjustment(purchaseOrderId);
  const aggregate = await getPurchaseOrderPaymentAggregate(purchaseOrderId);
  const cargoAmount = round2(Number(order.totalAmount || 0));
  const feeAmount = round2(fees.reduce((sum, fee) => sum + Number(fee.amount || 0), 0));
  const paymentSummary = computePurchaseOrderPaymentSummary({
    cargoAmount,
    feeAmount,
    paidAmount: aggregate.paidAmount,
    acceptedShortfallAmount: paymentAdjustment?.acceptedShortfallAmount || 0,
  });
  return {
    order: {
      ...order,
      fees,
      paymentAdjustment,
      paidAmount: aggregate.paidAmount,
      effectivePaidAmount: paymentSummary.effectivePaidAmount,
      pendingAmount: paymentSummary.pendingAmount,
      unpaidAmount: paymentSummary.unpaidAmount,
      paymentProgress: paymentSummary.paymentProgress,
      paymentStatus: paymentSummary.paymentStatus,
      acceptedShortfallAmount: paymentAdjustment?.acceptedShortfallAmount || 0,
      shortfallRemark: paymentAdjustment?.remark || null,
      shortfallClosedAt: paymentAdjustment?.closedAt || null,
      isOverpaid: paymentSummary.overpaidAmount > 0,
      overpaidAmount: paymentSummary.overpaidAmount,
    },
    items: items.length > 0 ? items : [buildLegacyItem(order)],
  };
}

export async function createPurchaseOrderFromInventory(userId: number, inventoryId: number) {
  const columns = await getPurchaseOrderColumns();
  if (!columns.userId || !columns.inventoryId || !columns.contractId || !columns.holdOrderId) {
    throw new Error(
      "当前数据库中的 purchase_orders 仍是旧结构，请先补齐库存链路字段后再生成进货单"
    );
  }

  const existingRows = (await prisma
    .$queryRawUnsafe(
      `
      SELECT id
      FROM purchase_orders
      WHERE user_id = ? AND inventory_id = ?
      ORDER BY id DESC
      LIMIT 1
    `,
      userId,
      inventoryId
    )
    .catch((error) => {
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

export async function createPurchaseOrderFromLoadingOrder(
  userId: number,
  loadingOrderId: number,
  options?: { itemIds?: number[] }
) {
  const columns = await getPurchaseOrderColumns();
  if (!columns.userId || !columns.inventoryId || !columns.contractId || !columns.holdOrderId) {
    throw new Error(
      "当前数据库中的 purchase_orders 仍是旧结构，请先补齐库存链路字段后再生成进货单"
    );
  }

  const selectedItemIds = Array.from(
    new Set(
      (options?.itemIds || [])
        .map((id) => Number(id))
        .filter((id) => Number.isInteger(id) && id > 0)
    )
  );
  const useSelectedItems = selectedItemIds.length > 0;

  const loadingOrder = await getLoadingOrderDetailById(userId, loadingOrderId);
  if (!loadingOrder) throw new Error("装车单不存在");
  const rawLoadingItems = useSelectedItems
    ? loadingOrder.items.filter((item) => selectedItemIds.includes(item.id))
    : loadingOrder.items;
  if (!rawLoadingItems.length) throw new Error("装车单没有可生成进货单的明细");

  const sourceInventoryIds = Array.from(
    new Set(
      rawLoadingItems
        .map((item) => Number(item.sourceInventoryId || 0))
        .filter((id) => Number.isInteger(id) && id > 0)
    )
  );
  const generatedInventoryIds = new Set<number>();

  if (sourceInventoryIds.length > 0 && (await hasPurchaseOrderItemsTable())) {
    const rows = (await prisma.$queryRawUnsafe(
      `
        SELECT DISTINCT poi.source_inventory_id AS sourceInventoryId
        FROM purchase_order_items poi
        INNER JOIN purchase_orders po ON po.id = poi.purchase_order_id
        WHERE po.user_id = ?
          AND po.source_loading_order_id = ?
          AND poi.source_inventory_id IS NOT NULL
      `,
      userId,
      loadingOrderId
    )) as Array<{ sourceInventoryId: number | null }>;
    for (const row of rows) {
      const inventoryId = Number(row.sourceInventoryId || 0);
      if (Number.isInteger(inventoryId) && inventoryId > 0) {
        generatedInventoryIds.add(inventoryId);
      }
    }
  }

  const loadingItems = rawLoadingItems.filter((item) => {
    const inventoryId = Number(item.sourceInventoryId || 0);
    if (!Number.isInteger(inventoryId) || inventoryId <= 0) return true;
    return !generatedInventoryIds.has(inventoryId);
  });
  if (!loadingItems.length) {
    throw new Error(
      useSelectedItems
        ? "所选商品已生成进货单，请不要重复生成"
        : "该装车单商品已全部生成进货单"
    );
  }

  const inventoryRows = await Promise.all(
    loadingItems.map(async (item) => {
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

  const supplierNames = Array.from(
    new Set(
      inventoryRows
        .map((entry) => String(entry.inventory.supplierNameSnapshot || "").trim())
        .filter(Boolean)
    )
  );
  if (supplierNames.length > 1) {
    throw new Error("请选择同一个供应商的商品生成进货单");
  }

  const contractIds = Array.from(
    new Set(
      inventoryRows
        .map((entry) => entry.inventory.contractId)
        .filter((value): value is number => Number.isInteger(value) && value > 0)
    )
  );
  if (contractIds.length > 1) {
    throw new Error("请选择同一个合同下的商品生成进货单");
  }

  const primary = inventoryRows[0];
  const supplierName =
    supplierNames[0] ||
    primary.inventory.supplierNameSnapshot ||
    loadingOrder.factoryName ||
    "待填写供应商";
  const supplierId = await ensureSupplierIdByName(supplierName);
  const hasSettlementQuantity = await hasPurchaseOrderItemSettlementQuantityColumn();
  const totalSelectedWeightTon = inventoryRows.reduce(
    (sum, entry) => sum + Number(entry.item.lineWeightTon || 0),
    0
  );
  const holdOrderIds = Array.from(
    new Set(
      inventoryRows
        .map((entry) => entry.inventory.holdOrderId)
        .filter((value): value is number => Number.isInteger(value) && value > 0)
    )
  );
  const createdId = await prisma.$transaction(async (tx) => {
    const primarySpec = toNullableString(primary.inventory.originalSpec)
      || resolvePurchaseOrderSpec({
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
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'incl_tax', ?, ?, ?, ?, 0, NULL, NULL, 'DRAFT', ?, NOW(), NOW())
      `,
      buildPurchaseNo(),
      supplierId,
      loadingOrder.id,
      userId,
      contractIds.length === 1 ? contractIds[0] : primary.inventory.contractId,
      holdOrderIds.length === 1 ? holdOrderIds[0] : primary.inventory.holdOrderId,
      primary.inventory.id,
      columns.supplierNameSnapshot ? supplierName : null,
      primary.inventory.productName,
      primarySpec,
      totalSelectedWeightTon || null,
      totalSelectedWeightTon || null,
      "吨",
      null,
      null,
      null,
      null,
      null,
      toNullableString(primary.inventory.holdFactoryName) ||
        toNullableString(loadingOrder.factoryName) ||
        supplierName
    );

    const rows = (await tx.$queryRawUnsafe(`SELECT LAST_INSERT_ID() AS id`)) as Array<{
      id: bigint | number;
    }>;
    const nextId = Number(rows[0]?.id || 0);

    if (await hasPurchaseOrderItemsTable()) {
      for (const [index, entry] of inventoryRows.entries()) {
        const purchaseProductName =
          toNullableString(entry.item.productNameSnapshot) || entry.inventory.productName;
        const purchaseSpec =
          toNullableString(entry.inventory.originalSpec) ||
          resolvePurchaseOrderSpec({
            originalSpec: entry.inventory.originalSpec,
            currentSpec: entry.inventory.currentSpec,
          }) ||
          toNullableString(entry.item.specSnapshot);
        const sourceQuantity = resolveHoldMappedSourceQuantity(entry.item);
        const defaultRemark =
          toNullableString(entry.inventory.holdFactoryName) ||
          toNullableString(loadingOrder.factoryName) ||
          supplierName;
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
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'incl_tax', 0, ?, ?, ?, NULL, ?, ?, NOW(), NOW())
            `,
            nextId,
            index + 1,
            entry.inventory.id,
            entry.inventory.holdOrderId,
            entry.inventory.contractId,
            purchaseProductName,
            entry.inventory.productCategory,
            purchaseSpec,
            entry.inventory.thickness || parseThicknessFromSpec(purchaseSpec),
            sourceQuantity.quantity,
            sourceQuantity.quantity,
            sourceQuantity.unit || entry.inventory.unit,
            entry.item.lineWeightTon,
            sourceQuantity.unit === "支"
              ? Math.max(0, Math.round(Number(entry.item.quantityPiece || 0)))
              : entry.inventory.pieceCount,
            entry.inventory.originalSpec,
            entry.inventory.currentSpec,
            entry.inventory.isConverted,
            defaultRemark,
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
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'incl_tax', 0, ?, ?, ?, NULL, ?, ?, NOW(), NOW())
            `,
            nextId,
            index + 1,
            entry.inventory.id,
            entry.inventory.holdOrderId,
            entry.inventory.contractId,
            purchaseProductName,
            entry.inventory.productCategory,
            purchaseSpec,
            entry.inventory.thickness || parseThicknessFromSpec(purchaseSpec),
            sourceQuantity.quantity,
            sourceQuantity.unit || entry.inventory.unit,
            entry.item.lineWeightTon,
            sourceQuantity.unit === "支"
              ? Math.max(0, Math.round(Number(entry.item.quantityPiece || 0)))
              : entry.inventory.pieceCount,
            entry.inventory.originalSpec,
            entry.inventory.currentSpec,
            entry.inventory.isConverted,
            defaultRemark,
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
    new Set(inventoryIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))
  );
  if (uniqueInventoryIds.length === 0) {
    throw new Error("请选择要导入的库存");
  }

  const currentItems = await listPurchaseOrderItems(purchaseOrderId);
  const importedInventoryIds = new Set(
    currentItems.map((item) => item.sourceInventoryId).filter((id): id is number => id != null)
  );

  const inventories = await Promise.all(
    uniqueInventoryIds.map(async (inventoryId) => {
      const inventory = await getInventoryById(userId, inventoryId);
      if (!inventory) throw new Error(`库存 #${inventoryId} 不存在`);
      return inventory;
    })
  );

  const appendInventories = inventories.filter(
    (inventory) => !importedInventoryIds.has(inventory.id)
  );
  if (appendInventories.length === 0) {
    return getPurchaseOrderDetail(userId, purchaseOrderId);
  }

  const nextLineBase = currentItems.reduce((max, item) => Math.max(max, item.lineNo), 0) || 0;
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
    throw new Error(
      "当前数据库中的 purchase_orders 仍是旧结构，请先补齐库存链路字段后再编辑进货单"
    );
  }

  const existingDetail = await getPurchaseOrderDetail(userId, purchaseOrderId);
  if (!existingDetail) throw new Error("进货单不存在");
  const existing = existingDetail.order;

  const hasItemsTable = await hasPurchaseOrderItemsTable();
  const nextStatus = toNullableString(payload.status) || existing.status;
  const nextRemark =
    payload.remark === undefined ? existing.remark : toNullableString(payload.remark);
  const hasFeesTable = await hasPurchaseOrderFeesTable();
  if (payload.fees !== undefined && !hasFeesTable) {
    throw new Error("当前数据库缺少 purchase_order_fees 表，请先执行采购应付费用 DDL");
  }
  const hasPaymentAdjustmentsTable = await hasPurchaseOrderPaymentAdjustmentsTable();
  if (payload.paymentAdjustment !== undefined && !hasPaymentAdjustmentsTable) {
    throw new Error(
      "当前数据库缺少 purchase_order_payment_adjustments 表，请先执行采购结清调整 DDL"
    );
  }
  const nextFeesSource =
    payload.fees === undefined
      ? existing.fees.map((fee) => ({
          id: fee.id,
          feeType: fee.feeType,
          amount: fee.amount,
          remark: fee.remark,
          sortOrder: fee.sortOrder,
        }))
      : payload.fees || [];
  const { fees: nextFees } = buildFeeTotals(nextFeesSource);
  const nextPaymentAdjustment =
    payload.paymentAdjustment === undefined
      ? existing.paymentAdjustment
        ? {
            acceptedShortfallAmount: existing.paymentAdjustment.acceptedShortfallAmount,
            remark: existing.paymentAdjustment.remark,
            closedAt: existing.paymentAdjustment.closedAt,
          }
        : null
      : normalizePaymentAdjustmentInput(payload.paymentAdjustment);

  if (hasItemsTable && Array.isArray(payload.items)) {
    const normalizedItems = payload.items
      .map(normalizeItemPayload)
      .filter((item) => item.productName);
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

      if (hasFeesTable) {
        await tx.$executeRawUnsafe(
          `DELETE FROM purchase_order_fees WHERE purchase_order_id = ?`,
          purchaseOrderId
        );
        for (const fee of nextFees) {
          await tx.$executeRawUnsafe(
            `
              INSERT INTO purchase_order_fees (
                purchase_order_id,
                fee_type,
                amount,
                remark,
                sort_order,
                created_at,
                updated_at
              ) VALUES (?, ?, ?, ?, ?, NOW(), NOW())
            `,
            purchaseOrderId,
            fee.feeType,
            fee.amount,
            fee.remark,
            fee.sortOrder ?? 0
          );
        }
      }

      if (hasPaymentAdjustmentsTable && payload.paymentAdjustment !== undefined) {
        await tx.$executeRawUnsafe(
          `DELETE FROM purchase_order_payment_adjustments WHERE purchase_order_id = ?`,
          purchaseOrderId
        );
        if (nextPaymentAdjustment && nextPaymentAdjustment.acceptedShortfallAmount > 0) {
          await tx.$executeRawUnsafe(
            `
              INSERT INTO purchase_order_payment_adjustments (
                purchase_order_id,
                accepted_shortfall_amount,
                remark,
                closed_at,
                created_at,
                updated_at
              ) VALUES (?, ?, ?, ?, NOW(), NOW())
            `,
            purchaseOrderId,
            nextPaymentAdjustment.acceptedShortfallAmount,
            nextPaymentAdjustment.remark,
            nextPaymentAdjustment.closedAt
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
  const quantity = payload.quantity == null ? existing.quantity : round3(Number(payload.quantity));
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

  if (payload.fees !== undefined && hasFeesTable) {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        `DELETE FROM purchase_order_fees WHERE purchase_order_id = ?`,
        purchaseOrderId
      );
      for (const fee of nextFees) {
        await tx.$executeRawUnsafe(
          `
            INSERT INTO purchase_order_fees (
              purchase_order_id,
              fee_type,
              amount,
              remark,
              sort_order,
              created_at,
              updated_at
            ) VALUES (?, ?, ?, ?, ?, NOW(), NOW())
          `,
          purchaseOrderId,
          fee.feeType,
          fee.amount,
          fee.remark,
          fee.sortOrder ?? 0
        );
      }

      if (hasPaymentAdjustmentsTable && payload.paymentAdjustment !== undefined) {
        await tx.$executeRawUnsafe(
          `DELETE FROM purchase_order_payment_adjustments WHERE purchase_order_id = ?`,
          purchaseOrderId
        );
        if (nextPaymentAdjustment && nextPaymentAdjustment.acceptedShortfallAmount > 0) {
          await tx.$executeRawUnsafe(
            `
              INSERT INTO purchase_order_payment_adjustments (
                purchase_order_id,
                accepted_shortfall_amount,
                remark,
                closed_at,
                created_at,
                updated_at
              ) VALUES (?, ?, ?, ?, NOW(), NOW())
            `,
            purchaseOrderId,
            nextPaymentAdjustment.acceptedShortfallAmount,
            nextPaymentAdjustment.remark,
            nextPaymentAdjustment.closedAt
          );
        }
      }
    });
  } else if (payload.paymentAdjustment !== undefined && hasPaymentAdjustmentsTable) {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        `DELETE FROM purchase_order_payment_adjustments WHERE purchase_order_id = ?`,
        purchaseOrderId
      );
      if (nextPaymentAdjustment && nextPaymentAdjustment.acceptedShortfallAmount > 0) {
        await tx.$executeRawUnsafe(
          `
            INSERT INTO purchase_order_payment_adjustments (
              purchase_order_id,
              accepted_shortfall_amount,
              remark,
              closed_at,
              created_at,
              updated_at
            ) VALUES (?, ?, ?, ?, NOW(), NOW())
          `,
          purchaseOrderId,
          nextPaymentAdjustment.acceptedShortfallAmount,
          nextPaymentAdjustment.remark,
          nextPaymentAdjustment.closedAt
        );
      }
    });
  }

  return getPurchaseOrderDetail(userId, purchaseOrderId);
}

export async function deletePurchaseOrder(userId: number, purchaseOrderId: number) {
  const existing = await getPurchaseOrderById(userId, purchaseOrderId);
  if (!existing) {
    throw new Error("进货单不存在");
  }
  if (
    String(existing.status || "")
      .trim()
      .toUpperCase() !== "DRAFT"
  ) {
    throw new Error("仅草稿进货单允许删除");
  }

  const [paymentRows, invoiceRows] = await Promise.all([
    hasPurchasePaymentRecordsTable()
      ? (prisma.$queryRawUnsafe(
          `
            SELECT COUNT(*) AS total
            FROM purchase_payment_records
            WHERE purchase_order_id = ?
          `,
          purchaseOrderId
        ) as Promise<Array<{ total: bigint | number }>>)
      : Promise.resolve([{ total: 0 }]),
    hasPurchaseInvoiceRecordsTable()
      ? (prisma.$queryRawUnsafe(
          `
            SELECT COUNT(*) AS total
            FROM purchase_invoice_records
            WHERE purchase_order_id = ?
          `,
          purchaseOrderId
        ) as Promise<Array<{ total: bigint | number }>>)
      : Promise.resolve([{ total: 0 }]),
  ]);

  if (Number(paymentRows[0]?.total || 0) > 0) {
    throw new Error("该进货单已有付款记录，不能删除");
  }
  if (Number(invoiceRows[0]?.total || 0) > 0) {
    throw new Error("该进货单已有发票记录，不能删除");
  }

  await prisma.$transaction(async (tx) => {
    if (await hasPurchaseOrderItemsTable()) {
      await tx.$executeRawUnsafe(
        `
          DELETE FROM purchase_order_items
          WHERE purchase_order_id = ?
        `,
        purchaseOrderId
      );
    }

    if (await hasPurchaseOrderFeesTable()) {
      await tx.$executeRawUnsafe(
        `
          DELETE FROM purchase_order_fees
          WHERE purchase_order_id = ?
        `,
        purchaseOrderId
      );
    }

    if (await hasPurchaseOrderPaymentAdjustmentsTable()) {
      await tx.$executeRawUnsafe(
        `
          DELETE FROM purchase_order_payment_adjustments
          WHERE purchase_order_id = ?
        `,
        purchaseOrderId
      );
    }

    await tx.$executeRawUnsafe(
      `
        DELETE FROM purchase_orders
        WHERE id = ? AND user_id = ?
      `,
      purchaseOrderId,
      userId
    );
  });

  return { ok: true };
}
