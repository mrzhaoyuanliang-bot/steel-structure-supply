// src/lib/delivery-orders.ts

import { parseBusinessDate, toBusinessIsoString } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import { getContractDetailById } from "@/lib/contracts";
import { getMeasurementMode } from "@/lib/measurement-mode";
import type {
  DeliveryOrderCreateItemInput,
  DeliveryOrderCreatePayload,
  DeliveryOrderDetail,
  DeliveryOrderItemDetail,
  DeliveryOrderListResult,
  DeliveryOrderListRow,
  DeliveryOrderLoadingOrderRef,
  DeliveryOrderStatus,
  DeliveryTransportProfile,
  DeliveryOrderUpdatePayload,
} from "@/types/delivery-order";

type SqlDateValue = Date | string;

type DeliveryOrderSqlRow = {
  id: number;
  deliveryNo: string;
  userId: number;
  contractOrderId: number | null;
  contractNoSnapshot: string | null;
  buyerNameSnapshot: string | null;
  holdOrderId: number | null;
  customerId: number | null;
  customerNameSnapshot: string | null;
  shipperName: string;
  consigneeName: string;
  consigneePhone: string;
  consigneeAddress: string | null;
  driverName: string | null;
  driverPhone: string;
  truckPlate: string;
  deliveryDate: SqlDateValue;
  status: string;
  itemCount: number;
  totalQuantityTon: string | number | null;
  totalQuantityCase: string | number | null;
  totalQuantityPiece: number | null;
  totalWeightKg: string | number | null;
  totalWeightTon: string | number | null;
  remark: string | null;
  createdAt: SqlDateValue;
  updatedAt: SqlDateValue;
};

const DEFAULT_DELIVERY_REMARK = null;

type DeliveryOrderItemSqlRow = {
  id: number;
  deliveryOrderId: number;
  sourceLoadingOrderItemId: number | null;
  productId: number | null;
  sourceContractId: number | null;
  sourceContractNoSnapshot: string | null;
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
  sortOrder: number | null;
  remark: string | null;
  createdAt: SqlDateValue;
  updatedAt: SqlDateValue;
};

type DeliveryOrderLoadingSqlRow = {
  id: number;
  deliveryOrderId: number;
  loadingOrderId: number;
  loadingOrderNoSnapshot: string | null;
  createdAt: SqlDateValue;
};

type LoadingOrderSourceRow = {
  id: number;
  userId: number;
  holdOrderId: number | null;
  contractOrderId: number | null;
  contractNoSnapshot: string | null;
  buyerNameSnapshot: string | null;
  factoryName: string;
};

type LoadingOrderSourceItemRow = {
  id: number;
  loadingOrderId: number;
  productId: number | null;
  key: string;
  productNameSnapshot: string;
  specSnapshot: string | null;
  warehouseSnapshot: string | null;
  packCountPerUnit: string | null;
  quantityTon: string | number | null;
  quantityCase: string | number | null;
  quantityPiece: number | null;
  weightPerPieceKg: string | number | null;
  lineWeightKg: string | number | null;
};

type DeliveryItemInput = {
  id?: number;
  sourceLoadingOrderItemId?: number | null;
  productId?: number | null;
  sourceContractId?: number | null;
  sourceContractNoSnapshot?: string | null;
  sourceBuyerNameSnapshot?: string | null;
  key: string;
  productNameSnapshot: string;
  specSnapshot?: string | null;
  warehouseSnapshot?: string | null;
  packCountPerUnit?: string | null;
  quantityTon?: number | null;
  quantityCase?: number | null;
  quantityPiece?: number | null;
  weightPerPieceKg?: number | null;
  lineWeightTon?: number | null;
  lineWeightKg?: number | null;
  remark?: string | null;
  sortOrder?: number | null;
};

function toIsoString(value: SqlDateValue) {
  return toBusinessIsoString(value) || new Date().toISOString();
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

function toPositiveNumber(value: unknown) {
  const num = toNullableNumber(value);
  return num != null && num > 0 ? Math.round(num * 1000) / 1000 : null;
}

function toPositiveInt(value: unknown) {
  const num = toNullableNumber(value);
  if (num == null) return null;
  const next = Math.round(num);
  return next > 0 ? next : null;
}

function round3(value: number) {
  return Math.round(value * 1000) / 1000;
}

function translateDeliveryOrderDeleteError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error || "");
  if (
    message.includes("settlement_orders") ||
    message.includes("uq_settlement_orders_delivery_order") ||
    message.includes("Cannot delete or update a parent row")
  ) {
    return "该发货单已生成结算单，请先处理相关结算单后再作废发货";
  }
  return null;
}

function assertDecimalWithinRange(
  value: number | null,
  integerDigits: number,
  scale: number,
  label: string
) {
  if (value == null) return;
  const max = Math.pow(10, integerDigits) - Math.pow(10, -scale);
  if (Math.abs(value) > max) {
    throw new Error(`${label}超出可保存范围`);
  }
}

function normalizeStatus(value: unknown): DeliveryOrderStatus {
  return value === "confirmed" || value === "shipped" ? value : "draft";
}

function toDateOrNow(value?: string | null) {
  return parseBusinessDate(value) || new Date();
}

function getUniquePositiveIds(values: Array<number | null | undefined>) {
  return Array.from(
    new Set(values.filter((value): value is number => Number.isInteger(value) && value > 0))
  );
}

function joinSnapshots(values: Array<string | null | undefined>, fallback: string | null = null) {
  const unique = Array.from(
    new Set(values.map((value) => String(value || "").trim()).filter(Boolean))
  );
  if (unique.length === 0) return fallback;
  return unique.join("、");
}

function formatDatePrefix(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}${month}${day}`;
}

function mapOrderRow(
  row: DeliveryOrderSqlRow
): DeliveryOrderListRow & { consigneeAddress: string | null } {
  return {
    id: Number(row.id),
    deliveryNo: String(row.deliveryNo || "").trim(),
    contractOrderId: row.contractOrderId == null ? null : Number(row.contractOrderId),
    contractNoSnapshot: toNullableString(row.contractNoSnapshot),
    buyerNameSnapshot: toNullableString(row.buyerNameSnapshot),
    holdOrderId: row.holdOrderId == null ? null : Number(row.holdOrderId),
    customerId: row.customerId == null ? null : Number(row.customerId),
    customerNameSnapshot: toNullableString(row.customerNameSnapshot),
    shipperName: String(row.shipperName || "").trim() || "天津市钢信通",
    consigneeName: String(row.consigneeName || "").trim(),
    consigneePhone: String(row.consigneePhone || "").trim(),
    consigneeAddress: toNullableString(row.consigneeAddress),
    driverName: toNullableString(row.driverName),
    driverPhone: String(row.driverPhone || "").trim(),
    truckPlate: String(row.truckPlate || "").trim(),
    deliveryDate: toIsoString(row.deliveryDate),
    status: normalizeStatus(row.status),
    itemCount: Number(row.itemCount || 0),
    totalQuantityTon: toPositiveNumber(row.totalQuantityTon),
    totalQuantityCase: toPositiveNumber(row.totalQuantityCase),
    totalQuantityPiece: toPositiveInt(row.totalQuantityPiece),
    totalWeightKg: toPositiveNumber(row.totalWeightKg),
    totalWeightTon: toPositiveNumber(row.totalWeightTon),
    remark: toNullableString(row.remark),
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  };
}

function mapOrderItemRow(row: DeliveryOrderItemSqlRow): DeliveryOrderItemDetail {
  const lineWeightKg = toPositiveNumber(row.lineWeightKg);
  const lineWeightTon = toPositiveNumber(row.lineWeightTon);
  return {
    id: Number(row.id),
    deliveryOrderId: Number(row.deliveryOrderId),
    sourceLoadingOrderItemId:
      row.sourceLoadingOrderItemId == null ? null : Number(row.sourceLoadingOrderItemId),
    productId: row.productId == null ? null : Number(row.productId),
    sourceContractId: row.sourceContractId == null ? null : Number(row.sourceContractId),
    sourceContractNoSnapshot: toNullableString(row.sourceContractNoSnapshot),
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
    quantityTon: toPositiveNumber(row.quantityTon),
    quantityCase: toPositiveNumber(row.quantityCase),
    quantityPiece: toPositiveInt(row.quantityPiece),
    weightPerPieceKg: toPositiveNumber(row.weightPerPieceKg),
    lineWeightKg,
    lineWeightTon: lineWeightTon ?? (lineWeightKg != null ? round3(lineWeightKg / 1000) : null),
    sortOrder: Number(row.sortOrder || 0),
    remark: toNullableString(row.remark),
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  };
}

function mapLoadingRefRow(row: DeliveryOrderLoadingSqlRow): DeliveryOrderLoadingOrderRef {
  return {
    id: Number(row.id),
    deliveryOrderId: Number(row.deliveryOrderId),
    loadingOrderId: Number(row.loadingOrderId),
    loadingOrderNoSnapshot: toNullableString(row.loadingOrderNoSnapshot),
    createdAt: toIsoString(row.createdAt),
  };
}

function calculateDeliveryItemWeight(input: {
  lineWeightTon?: number | null;
  lineWeightKg?: number | null;
}) {
  const manualLineWeightTon = toPositiveNumber(input.lineWeightTon);
  if (manualLineWeightTon != null) {
    return {
      lineWeightKg: round3(manualLineWeightTon * 1000),
      lineWeightTon: manualLineWeightTon,
    };
  }

  const manualLineWeightKg = toPositiveNumber(input.lineWeightKg);
  if (manualLineWeightKg != null) {
    return {
      lineWeightKg: manualLineWeightKg,
      lineWeightTon: round3(manualLineWeightKg / 1000),
    };
  }

  return {
    lineWeightKg: null,
    lineWeightTon: null,
  };
}

function normalizeDeliveryItemInput(item: DeliveryItemInput, index: number) {
  const key = String(item.key || "").trim();
  const productNameSnapshot = String(item.productNameSnapshot || "").trim();
  if (!key || !productNameSnapshot) return null;

  const rawQuantityPiece = toPositiveInt(item.quantityPiece);
  const quantityCase = toPositiveNumber(item.quantityCase);
  const weightPerPieceKg = toPositiveNumber(item.weightPerPieceKg);
  const quantityPiece = rawQuantityPiece;
  const quantityTon = null;
  const weight = calculateDeliveryItemWeight({
    lineWeightTon: item.lineWeightTon,
    lineWeightKg: item.lineWeightKg,
  });

  return {
    id: item.id == null ? null : Number(item.id),
    sourceLoadingOrderItemId:
      item.sourceLoadingOrderItemId == null ? null : Number(item.sourceLoadingOrderItemId),
    productId: item.productId == null ? null : Number(item.productId),
    key,
    productNameSnapshot,
    specSnapshot: toNullableString(item.specSnapshot),
    warehouseSnapshot: toNullableString(item.warehouseSnapshot),
    packCountPerUnit: toNullableString(item.packCountPerUnit),
    quantityTon,
    quantityCase,
    quantityPiece,
    weightPerPieceKg,
    lineWeightKg: weight.lineWeightKg,
    lineWeightTon: weight.lineWeightTon,
    sortOrder: item.sortOrder == null ? index : Number(item.sortOrder),
    remark: toNullableString(item.remark),
  };
}

function calculateDeliveryTotals(
  items: Array<{
    quantityTon?: number | null;
    quantityCase?: number | null;
    quantityPiece?: number | null;
    lineWeightKg?: number | null;
  }>
) {
  const totalWeightKg = round3(
    items.reduce((sum, item) => sum + (toPositiveNumber(item.lineWeightKg) || 0), 0)
  );
  const totalQuantityTon = round3(
    items.reduce((sum, item) => sum + (toPositiveNumber(item.quantityTon) || 0), 0)
  );
  const totalQuantityCase = round3(
    items.reduce((sum, item) => sum + (toPositiveNumber(item.quantityCase) || 0), 0)
  );
  const totalQuantityPiece = items.reduce(
    (sum, item) => sum + (toPositiveInt(item.quantityPiece) || 0),
    0
  );

  return {
    itemCount: items.length,
    totalQuantityTon: totalQuantityTon > 0 ? totalQuantityTon : null,
    totalQuantityCase: totalQuantityCase > 0 ? totalQuantityCase : null,
    totalQuantityPiece: totalQuantityPiece > 0 ? totalQuantityPiece : null,
    totalWeightKg: totalWeightKg > 0 ? totalWeightKg : null,
    totalWeightTon: totalWeightKg > 0 ? round3(totalWeightKg / 1000) : null,
  };
}

function assertDeliveryNumbersWithinRange(
  items: Array<{
    quantityTon?: number | null;
    quantityCase?: number | null;
    lineWeightKg?: number | null;
    lineWeightTon?: number | null;
  }>,
  totals: {
    totalQuantityTon: number | null;
    totalQuantityCase: number | null;
    totalWeightKg: number | null;
    totalWeightTon: number | null;
  }
) {
  assertDecimalWithinRange(totals.totalQuantityTon, 7, 3, "总吨数");
  assertDecimalWithinRange(totals.totalQuantityCase, 7, 3, "总件数");
  assertDecimalWithinRange(totals.totalWeightKg, 9, 3, "总重量(kg)");
  assertDecimalWithinRange(totals.totalWeightTon, 9, 3, "总重量(吨)");

  items.forEach((item, index) => {
    assertDecimalWithinRange(item.quantityTon ?? null, 7, 3, `第${index + 1}行吨数`);
    assertDecimalWithinRange(item.quantityCase ?? null, 7, 3, `第${index + 1}行件数`);
    assertDecimalWithinRange(item.lineWeightKg ?? null, 9, 3, `第${index + 1}行重量(kg)`);
    assertDecimalWithinRange(item.lineWeightTon ?? null, 9, 3, `第${index + 1}行重量(吨)`);
  });
}

async function assertLoadingOrdersBelongToUser(userId: number, loadingOrderIds: number[]) {
  if (loadingOrderIds.length === 0) {
    return [];
  }

  const uniqueIds = Array.from(
    new Set(loadingOrderIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))
  );
  if (uniqueIds.length === 0) {
    throw new Error("装车单参数无效");
  }

  const rows = (await prisma.$queryRawUnsafe(
    `
      SELECT id, userId, factoryName
        , holdOrderId
        , contract_order_id AS contractOrderId
        , contract_no_snapshot AS contractNoSnapshot
        , buyer_name_snapshot AS buyerNameSnapshot
      FROM loading_orders
      WHERE userId = ?
        AND id IN (${uniqueIds.map(() => "?").join(",")})
    `,
    userId,
    ...uniqueIds
  )) as LoadingOrderSourceRow[];

  if (rows.length !== uniqueIds.length) {
    throw new Error("部分装车单不存在或无权限");
  }

  return rows;
}

function buildItemsFromContract(
  contract: NonNullable<Awaited<ReturnType<typeof getContractDetailById>>>
) {
  return contract.items
    .map((item, index) =>
      normalizeDeliveryItemInput(
        {
          sourceLoadingOrderItemId: null,
          productId: item.productId,
          key: String(
            item.key ||
              (item.id ? `contract-item-${item.id}` : `contract-${contract.id}-${index + 1}`)
          ),
          productNameSnapshot: item.productName,
          specSnapshot: item.specDisplay || item.spec,
          warehouseSnapshot: null,
          packCountPerUnit: null,
          quantityTon: null,
          quantityCase: null,
          quantityPiece: null,
          weightPerPieceKg: null,
          lineWeightTon: toPositiveNumber(item.weight),
          lineWeightKg: item.weight != null ? round3(Number(item.weight) * 1000) : null,
          remark: item.remark,
        },
        index
      )
    )
    .filter(Boolean) as Array<NonNullable<ReturnType<typeof normalizeDeliveryItemInput>>>;
}

async function buildMergedItemsFromLoadingOrders(userId: number, loadingOrderIds: number[]) {
  await assertLoadingOrdersBelongToUser(userId, loadingOrderIds);
  const uniqueIds = Array.from(
    new Set(loadingOrderIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))
  );

  const itemRows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        id, loadingOrderId, productId, \`key\`, productNameSnapshot, specSnapshot, warehouseSnapshot,
        packCountPerUnit, quantityTon, quantityCase, quantityPiece, weightPerPieceKg, lineWeightKg
      FROM loading_order_items
      WHERE loadingOrderId IN (${uniqueIds.map(() => "?").join(",")})
      ORDER BY loadingOrderId ASC, id ASC
    `,
    ...uniqueIds
  )) as LoadingOrderSourceItemRow[];

  const merged = new Map<string, ReturnType<typeof normalizeDeliveryItemInput>>();
  itemRows.forEach((row, index) => {
    const base = normalizeDeliveryItemInput(
      {
        sourceLoadingOrderItemId: row.id,
        productId: row.productId,
        key: row.key,
        productNameSnapshot: row.productNameSnapshot,
        specSnapshot: row.specSnapshot,
        warehouseSnapshot: row.warehouseSnapshot,
        packCountPerUnit: row.packCountPerUnit,
        quantityTon: toPositiveNumber(row.quantityTon),
        quantityCase: toPositiveNumber(row.quantityCase),
        quantityPiece: toPositiveInt(row.quantityPiece),
        weightPerPieceKg: toPositiveNumber(row.weightPerPieceKg),
        lineWeightKg: toPositiveNumber(row.lineWeightKg),
        lineWeightTon:
          row.lineWeightKg != null
            ? round3((toPositiveNumber(row.lineWeightKg) || 0) / 1000)
            : null,
      },
      index
    );

    if (!base) return;
    const mergeKey = base.key;
    const existing = merged.get(mergeKey);
    if (!existing) {
      merged.set(mergeKey, base);
      return;
    }

    const quantityPiece = (existing.quantityPiece || 0) + (base.quantityPiece || 0);
    const quantityTon = round3((existing.quantityTon || 0) + (base.quantityTon || 0));
    const quantityCase = round3((existing.quantityCase || 0) + (base.quantityCase || 0));
    const lineWeightKg = round3((existing.lineWeightKg || 0) + (base.lineWeightKg || 0));

    merged.set(mergeKey, {
      ...existing,
      quantityPiece: quantityPiece > 0 ? quantityPiece : null,
      quantityTon: quantityTon > 0 ? quantityTon : null,
      quantityCase: quantityCase > 0 ? quantityCase : null,
      lineWeightKg: lineWeightKg > 0 ? lineWeightKg : null,
      lineWeightTon: lineWeightKg > 0 ? round3(lineWeightKg / 1000) : null,
    });
  });

  return Array.from(merged.values()).filter(Boolean) as Array<
    NonNullable<ReturnType<typeof normalizeDeliveryItemInput>>
  >;
}

async function generateDeliveryNo(tx: Pick<typeof prisma, "$queryRawUnsafe">, deliveryDate: Date) {
  const prefix = `FH${formatDatePrefix(deliveryDate)}`;
  const rows = (await tx.$queryRawUnsafe(
    `
      SELECT delivery_no AS deliveryNo
      FROM delivery_orders
      WHERE delivery_no LIKE ?
      ORDER BY delivery_no DESC
      LIMIT 1
      FOR UPDATE
    `,
    `${prefix}%`
  )) as Array<{ deliveryNo: string }>;

  const lastNo = String(rows[0]?.deliveryNo || "");
  const lastSeq = Number(lastNo.slice(prefix.length) || 0);
  const nextSeq = lastSeq + 1;
  return `${prefix}${String(nextSeq).padStart(4, "0")}`;
}

export async function listDeliveryOrdersByUser(
  userId: number,
  params: {
    page?: number | null;
    pageSize?: number | null;
    keyword?: string | null;
    status?: string | null;
  }
): Promise<DeliveryOrderListResult> {
  const page = Math.max(1, Number(params.page || 1));
  const pageSize = Math.min(100, Math.max(1, Number(params.pageSize || 20)));
  const offset = (page - 1) * pageSize;
  const keyword = toNullableString(params.keyword);
  const status =
    params.status === "confirmed" || params.status === "shipped" || params.status === "draft"
      ? params.status
      : null;

  const whereParts = ["user_id = ?"];
  const values: unknown[] = [userId];

  if (keyword) {
    whereParts.push(
      "(delivery_no LIKE ? OR customer_name_snapshot LIKE ? OR consignee_name LIKE ? OR consignee_phone LIKE ? OR truck_plate LIKE ?)"
    );
    const search = `%${keyword}%`;
    values.push(search, search, search, search, search);
  }

  if (status) {
    whereParts.push("status = ?");
    values.push(status);
  }

  const whereSql = whereParts.join(" AND ");

  const rows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        id,
        delivery_no AS deliveryNo,
        user_id AS userId,
        contract_order_id AS contractOrderId,
        contract_no_snapshot AS contractNoSnapshot,
        buyer_name_snapshot AS buyerNameSnapshot,
        hold_order_id AS holdOrderId,
        customer_id AS customerId,
        customer_name_snapshot AS customerNameSnapshot,
        shipper_name AS shipperName,
        consignee_name AS consigneeName,
        consignee_phone AS consigneePhone,
        consignee_address AS consigneeAddress,
        driver_name AS driverName,
        driver_phone AS driverPhone,
        truck_plate AS truckPlate,
        delivery_date AS deliveryDate,
        status,
        item_count AS itemCount,
        total_quantity_ton AS totalQuantityTon,
        total_quantity_case AS totalQuantityCase,
        total_quantity_piece AS totalQuantityPiece,
        total_weight_kg AS totalWeightKg,
        total_weight_ton AS totalWeightTon,
        remark,
        created_at AS createdAt,
        updated_at AS updatedAt
      FROM delivery_orders
      WHERE ${whereSql}
      ORDER BY id DESC
      LIMIT ?
      OFFSET ?
    `,
    ...values,
    pageSize,
    offset
  )) as DeliveryOrderSqlRow[];

  const countRows = (await prisma.$queryRawUnsafe(
    `
      SELECT COUNT(*) AS total
      FROM delivery_orders
      WHERE ${whereSql}
    `,
    ...values
  )) as Array<{ total: bigint | number }>;

  return {
    items: rows.map((row) => {
      const mapped = mapOrderRow(row);
      return {
        id: mapped.id,
        deliveryNo: mapped.deliveryNo,
        contractOrderId: mapped.contractOrderId,
        contractNoSnapshot: mapped.contractNoSnapshot,
        buyerNameSnapshot: mapped.buyerNameSnapshot,
        holdOrderId: mapped.holdOrderId,
        customerId: mapped.customerId,
        customerNameSnapshot: mapped.customerNameSnapshot,
        shipperName: mapped.shipperName,
        consigneeName: mapped.consigneeName,
        consigneePhone: mapped.consigneePhone,
        driverName: mapped.driverName,
        driverPhone: mapped.driverPhone,
        truckPlate: mapped.truckPlate,
        deliveryDate: mapped.deliveryDate,
        status: mapped.status,
        itemCount: mapped.itemCount,
        totalQuantityTon: mapped.totalQuantityTon,
        totalQuantityCase: mapped.totalQuantityCase,
        totalQuantityPiece: mapped.totalQuantityPiece,
        totalWeightKg: mapped.totalWeightKg,
        totalWeightTon: mapped.totalWeightTon,
        remark: mapped.remark,
        createdAt: mapped.createdAt,
        updatedAt: mapped.updatedAt,
      };
    }),
    total: Number(countRows[0]?.total || 0),
    page,
    pageSize,
  };
}

export async function getDeliveryOrderDetailById(userId: number, deliveryOrderId: number) {
  const orderRows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        id,
        delivery_no AS deliveryNo,
        user_id AS userId,
        contract_order_id AS contractOrderId,
        contract_no_snapshot AS contractNoSnapshot,
        buyer_name_snapshot AS buyerNameSnapshot,
        hold_order_id AS holdOrderId,
        customer_id AS customerId,
        customer_name_snapshot AS customerNameSnapshot,
        shipper_name AS shipperName,
        consignee_name AS consigneeName,
        consignee_phone AS consigneePhone,
        consignee_address AS consigneeAddress,
        driver_name AS driverName,
        driver_phone AS driverPhone,
        truck_plate AS truckPlate,
        delivery_date AS deliveryDate,
        status,
        item_count AS itemCount,
        total_quantity_ton AS totalQuantityTon,
        total_quantity_case AS totalQuantityCase,
        total_quantity_piece AS totalQuantityPiece,
        total_weight_kg AS totalWeightKg,
        total_weight_ton AS totalWeightTon,
        remark,
        created_at AS createdAt,
        updated_at AS updatedAt
      FROM delivery_orders
      WHERE id = ?
        AND user_id = ?
      LIMIT 1
    `,
    deliveryOrderId,
    userId
  )) as DeliveryOrderSqlRow[];

  const orderRow = orderRows[0];
  if (!orderRow) return null;

  const itemRows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        doi.id,
        doi.delivery_order_id AS deliveryOrderId,
        doi.source_loading_order_item_id AS sourceLoadingOrderItemId,
        doi.product_id AS productId,
        i.contract_id AS sourceContractId,
        co.contract_no AS sourceContractNoSnapshot,
        doi.\`key\`,
        doi.product_name_snapshot AS productNameSnapshot,
        p.productType AS productType,
        p.measurement_mode AS measurementMode,
        doi.spec_snapshot AS specSnapshot,
        doi.warehouse_snapshot AS warehouseSnapshot,
        doi.pack_count_per_unit AS packCountPerUnit,
        doi.quantity_ton AS quantityTon,
        doi.quantity_case AS quantityCase,
        doi.quantity_piece AS quantityPiece,
        doi.weight_per_piece_kg AS weightPerPieceKg,
        doi.line_weight_kg AS lineWeightKg,
        doi.line_weight_ton AS lineWeightTon,
        doi.sort_order AS sortOrder,
        doi.remark,
        doi.created_at AS createdAt,
        doi.updated_at AS updatedAt
      FROM delivery_order_items doi
      LEFT JOIN product p ON p.id = doi.product_id
      LEFT JOIN loading_order_items loi ON loi.id = doi.source_loading_order_item_id
      LEFT JOIN inventories i ON i.id = loi.source_inventory_id
      LEFT JOIN contract_orders co ON co.id = i.contract_id
      WHERE delivery_order_id = ?
      ORDER BY doi.sort_order ASC, doi.id ASC
    `,
    deliveryOrderId
  )) as DeliveryOrderItemSqlRow[];

  const loadingRows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        id,
        delivery_order_id AS deliveryOrderId,
        loading_order_id AS loadingOrderId,
        loading_order_no_snapshot AS loadingOrderNoSnapshot,
        created_at AS createdAt
      FROM delivery_order_loading_orders
      WHERE delivery_order_id = ?
      ORDER BY id ASC
    `,
    deliveryOrderId
  )) as DeliveryOrderLoadingSqlRow[];

  return {
    ...mapOrderRow(orderRow),
    items: itemRows.map(mapOrderItemRow),
    loadingOrders: loadingRows.map(mapLoadingRefRow),
  } satisfies DeliveryOrderDetail;
}

export async function getDeliveryTransportProfile(
  userId: number,
  params: {
    truckPlate?: string | null;
    driverPhone?: string | null;
    driverName?: string | null;
    excludeDeliveryOrderId?: number | null;
  }
): Promise<DeliveryTransportProfile | null> {
  const truckPlate = toNullableString(params.truckPlate);
  const driverPhone = toNullableString(params.driverPhone);
  const driverName = toNullableString(params.driverName);
  const excludeDeliveryOrderId =
    params.excludeDeliveryOrderId != null &&
    Number.isInteger(Number(params.excludeDeliveryOrderId)) &&
    Number(params.excludeDeliveryOrderId) > 0
      ? Number(params.excludeDeliveryOrderId)
      : null;

  if (!truckPlate && !driverPhone && !driverName) return null;

  const rows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        truck_plate AS truckPlate,
        driver_phone AS driverPhone,
        driver_name AS driverName,
        updated_at AS updatedAt
      FROM delivery_orders
      WHERE user_id = ?
        AND (? IS NULL OR id <> ?)
        AND (
          (? IS NOT NULL AND truck_plate = ?)
          OR (? IS NOT NULL AND driver_phone = ?)
          OR (? IS NOT NULL AND driver_name = ?)
        )
      ORDER BY updated_at DESC, id DESC
      LIMIT 1
    `,
    userId,
    excludeDeliveryOrderId,
    excludeDeliveryOrderId,
    truckPlate,
    truckPlate,
    driverPhone,
    driverPhone,
    driverName,
    driverName
  )) as Array<{
    truckPlate: string | null;
    driverPhone: string | null;
    driverName: string | null;
    updatedAt: SqlDateValue;
  }>;

  const row = rows[0];
  if (!row) return null;

  return {
    truckPlate: toNullableString(row.truckPlate),
    driverPhone: toNullableString(row.driverPhone),
    driverName: toNullableString(row.driverName),
    updatedAt: toBusinessIsoString(row.updatedAt) || new Date().toISOString(),
  };
}

export async function createDeliveryOrder(userId: number, payload: DeliveryOrderCreatePayload) {
  const consigneeName = String(payload.consigneeName || "").trim();
  const consigneePhone = String(payload.consigneePhone || "").trim();
  const driverPhone = String(payload.driverPhone || "").trim();
  const truckPlate = String(payload.truckPlate || "").trim();
  if (!consigneeName || !consigneePhone || !truckPlate) {
    throw new Error("收货人、收货电话、车号不能为空");
  }
  if (!driverPhone) {
    throw new Error("请填写司机电话（用于收货联系）");
  }

  const payloadContractId =
    payload.contractId != null &&
    Number.isInteger(Number(payload.contractId)) &&
    Number(payload.contractId) > 0
      ? Number(payload.contractId)
      : null;

  const loadingOrderIds = Array.from(
    new Set(
      (payload.loadingOrderIds || [])
        .map((id) => Number(id))
        .filter((id) => Number.isInteger(id) && id > 0)
    )
  );
  const loadingOrders = await assertLoadingOrdersBelongToUser(userId, loadingOrderIds);

  const holdOrderId =
    payload.holdOrderId != null && Number(payload.holdOrderId) > 0
      ? Number(payload.holdOrderId)
      : loadingOrders.length > 0 &&
          loadingOrders.every((row) => row.holdOrderId === loadingOrders[0]?.holdOrderId)
        ? (loadingOrders[0]?.holdOrderId ?? null)
        : null;

  let contract = null as Awaited<ReturnType<typeof getContractDetailById>> | null;
  const rawItems =
    Array.isArray(payload.items) && payload.items.length > 0
      ? payload.items
      : loadingOrderIds.length > 0
        ? ((await buildMergedItemsFromLoadingOrders(
            userId,
            loadingOrderIds
          )) as DeliveryOrderCreateItemInput[])
        : payloadContractId
          ? ((contract = await getContractDetailById(userId, payloadContractId)),
            contract ? buildItemsFromContract(contract) : [])
          : [];
  const items = rawItems
    .map((item, index) => normalizeDeliveryItemInput(item, index))
    .filter(Boolean) as Array<NonNullable<ReturnType<typeof normalizeDeliveryItemInput>>>;

  if (items.length === 0) {
    throw new Error("请至少保留一项发货商品");
  }

  const itemContractIds = getUniquePositiveIds(
    rawItems.map((item) =>
      item.sourceContractId != null && Number.isInteger(Number(item.sourceContractId))
        ? Number(item.sourceContractId)
        : null
    )
  );
  if (itemContractIds.length > 1) {
    throw new Error("严格单合同发货：所选装车商品包含多个合同，请按合同分别生成发货单");
  }
  const effectiveContractId =
    payloadContractId ?? (itemContractIds.length === 1 ? itemContractIds[0] : null);
  const contractIdsToCheck = effectiveContractId ? [effectiveContractId] : itemContractIds;

  for (const contractId of contractIdsToCheck) {
    const current = await getContractDetailById(userId, contractId);
    if (!current) {
      throw new Error("来源合同不存在");
    }
    if (current.status !== "CONFIRMED" || !current.isPriceLocked) {
      throw new Error("请先确认合同后再生成发货单");
    }
    if (effectiveContractId === contractId) {
      contract = current;
    }
  }

  if (
    payloadContractId != null &&
    itemContractIds.length > 0 &&
    itemContractIds.some((id) => id !== payloadContractId)
  ) {
    throw new Error("所选装车商品包含多个合同，不能按单合同口径生成发货单");
  }

  if (loadingOrders.length > 0) {
    const loadingContractIds = getUniquePositiveIds(
      loadingOrders.map((row) => (row.contractOrderId == null ? null : Number(row.contractOrderId)))
    );
    if (loadingContractIds.length > 1) {
      throw new Error("严格单合同发货：所选装车单包含多个合同，请按合同分别生成发货单");
    }
  }

  const invalidLoadingLink =
    effectiveContractId == null
      ? null
      : loadingOrders.find(
          (row) => row.contractOrderId && row.contractOrderId !== effectiveContractId
        );
  if (invalidLoadingLink) {
    throw new Error("装车单合同号与当前合同不一致");
  }

  const deliveryDate = toDateOrNow(payload.deliveryDate);
  const totals = calculateDeliveryTotals(items);
  assertDeliveryNumbersWithinRange(items, totals);

  const contractNoSnapshot =
    effectiveContractId != null
      ? (payload.contractNoSnapshot ?? contract?.contractNo ?? null)
      : (payload.contractNoSnapshot ??
        joinSnapshots(
          rawItems.map((item) => item.sourceContractNoSnapshot),
          "多合同来源"
        ));
  const buyerNameSnapshot =
    effectiveContractId != null
      ? (payload.buyerNameSnapshot ?? contract?.buyerName ?? contract?.customerName ?? null)
      : (payload.buyerNameSnapshot ??
        joinSnapshots(
          rawItems.map((item) => item.sourceBuyerNameSnapshot),
          "多合同来源"
        ));
  const customerNameSnapshot =
    effectiveContractId != null
      ? (payload.customerNameSnapshot ?? contract?.customerName ?? contract?.buyerName ?? null)
      : (payload.customerNameSnapshot ?? buyerNameSnapshot);
  const shipperNameSnapshot =
    (effectiveContractId != null ? contract?.sellerName : null) || "天津市钢信通";

  const deliveryOrderId = await prisma.$transaction(async (tx) => {
    const deliveryNo = await generateDeliveryNo(tx, deliveryDate);
    await tx.$executeRawUnsafe(
      `
        INSERT INTO delivery_orders
          (
            delivery_no, user_id, contract_order_id, contract_no_snapshot, buyer_name_snapshot, hold_order_id,
            customer_id, customer_name_snapshot, shipper_name,
            consignee_name, consignee_phone, consignee_address, driver_name, driver_phone, truck_plate, delivery_date,
            status, item_count, total_quantity_ton, total_quantity_case, total_quantity_piece,
            total_weight_kg, total_weight_ton, remark, created_at, updated_at
          )
        VALUES
          (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
      `,
      deliveryNo,
      userId,
      effectiveContractId,
      contractNoSnapshot,
      buyerNameSnapshot,
      holdOrderId,
      payload.customerId == null ? null : Number(payload.customerId),
      toNullableString(customerNameSnapshot),
      shipperNameSnapshot,
      consigneeName,
      consigneePhone,
      toNullableString(payload.consigneeAddress),
      toNullableString(payload.driverName),
      driverPhone,
      truckPlate,
      deliveryDate,
      "draft",
      totals.itemCount,
      totals.totalQuantityTon,
      totals.totalQuantityCase,
      totals.totalQuantityPiece,
      totals.totalWeightKg,
      totals.totalWeightTon,
      toNullableString(payload.remark) ?? DEFAULT_DELIVERY_REMARK
    );

    const insertedRows = (await tx.$queryRawUnsafe(`SELECT LAST_INSERT_ID() AS id`)) as Array<{
      id: number;
    }>;
    const createdId = Number(insertedRows[0]?.id || 0);
    if (!createdId) {
      throw new Error("创建发货单失败");
    }

    for (const row of loadingOrders) {
      await tx.$executeRawUnsafe(
        `
          INSERT INTO delivery_order_loading_orders
            (delivery_order_id, loading_order_id, loading_order_no_snapshot, factory_name_snapshot, created_at)
          VALUES
            (?, ?, NULL, ?, NOW())
        `,
        createdId,
        row.id,
        row.factoryName
      );
    }

    for (const item of items) {
      await tx.$executeRawUnsafe(
        `
          INSERT INTO delivery_order_items
            (
              delivery_order_id, source_loading_order_item_id, product_id, \`key\`, product_name_snapshot,
              spec_snapshot, warehouse_snapshot, pack_count_per_unit, quantity_ton, quantity_case,
              quantity_piece, weight_per_piece_kg, line_weight_kg, line_weight_ton, sort_order,
              remark, created_at, updated_at
            )
          VALUES
            (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
        `,
        createdId,
        item.sourceLoadingOrderItemId,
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
        item.lineWeightTon,
        item.sortOrder,
        item.remark
      );
    }

    return createdId;
  });

  return getDeliveryOrderDetailById(userId, deliveryOrderId);
}

export async function updateDeliveryOrder(
  userId: number,
  deliveryOrderId: number,
  payload: DeliveryOrderUpdatePayload
) {
  const existing = await getDeliveryOrderDetailById(userId, deliveryOrderId);
  if (!existing) {
    throw new Error("发货单不存在");
  }

  const nextItems = Array.isArray(payload.items)
    ? (payload.items
        .map((item) => {
          const current = existing.items.find((row) => row.id === Number(item.id));
          if (!current) {
            throw new Error("发货商品不存在");
          }

          return normalizeDeliveryItemInput(
            {
              id: current.id,
              sourceLoadingOrderItemId: current.sourceLoadingOrderItemId,
              productId: current.productId,
              key: current.key,
              productNameSnapshot:
                item.productNameSnapshot == null
                  ? current.productNameSnapshot
                  : item.productNameSnapshot,
              specSnapshot: item.specSnapshot == null ? current.specSnapshot : item.specSnapshot,
              warehouseSnapshot: current.warehouseSnapshot,
              packCountPerUnit:
                item.packCountPerUnit == null ? current.packCountPerUnit : item.packCountPerUnit,
              quantityTon: item.quantityTon == null ? current.quantityTon : item.quantityTon,
              quantityCase: item.quantityCase == null ? current.quantityCase : item.quantityCase,
              quantityPiece:
                item.quantityPiece == null ? current.quantityPiece : item.quantityPiece,
              weightPerPieceKg: current.weightPerPieceKg,
              lineWeightTon:
                item.lineWeightTon == null ? current.lineWeightTon : item.lineWeightTon,
              lineWeightKg: item.lineWeightKg == null ? current.lineWeightKg : item.lineWeightKg,
              remark: item.remark == null ? current.remark : item.remark,
              sortOrder: item.sortOrder == null ? current.sortOrder : item.sortOrder,
            },
            current.sortOrder
          );
        })
        .filter(Boolean) as Array<NonNullable<ReturnType<typeof normalizeDeliveryItemInput>>>)
    : (existing.items
        .map((item) =>
          normalizeDeliveryItemInput(
            {
              id: item.id,
              sourceLoadingOrderItemId: item.sourceLoadingOrderItemId,
              productId: item.productId,
              key: item.key,
              productNameSnapshot: item.productNameSnapshot,
              specSnapshot: item.specSnapshot,
              warehouseSnapshot: item.warehouseSnapshot,
              packCountPerUnit: item.packCountPerUnit,
              quantityTon: item.quantityTon,
              quantityCase: item.quantityCase,
              quantityPiece: item.quantityPiece,
              weightPerPieceKg: item.weightPerPieceKg,
              lineWeightTon: item.lineWeightTon,
              lineWeightKg: item.lineWeightKg,
              remark: item.remark,
              sortOrder: item.sortOrder,
            },
            item.sortOrder
          )
        )
        .filter(Boolean) as Array<NonNullable<ReturnType<typeof normalizeDeliveryItemInput>>>);

  if (nextItems.length === 0) {
    throw new Error("请至少保留一项发货商品");
  }

  const totals = calculateDeliveryTotals(nextItems);
  assertDeliveryNumbersWithinRange(nextItems, totals);
  const consigneeName =
    payload.consigneeName == null
      ? existing.consigneeName
      : String(payload.consigneeName || "").trim();
  const consigneePhone =
    payload.consigneePhone == null
      ? existing.consigneePhone
      : String(payload.consigneePhone || "").trim();
  const driverPhone =
    payload.driverPhone == null ? existing.driverPhone : String(payload.driverPhone || "").trim();
  const truckPlate =
    payload.truckPlate == null ? existing.truckPlate : String(payload.truckPlate || "").trim();

  if (!consigneeName || !consigneePhone || !truckPlate) {
    throw new Error("收货人、收货电话、车号不能为空");
  }
  if (!driverPhone) {
    throw new Error("请填写司机电话（用于收货联系）");
  }

  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(
      `
        UPDATE delivery_orders
        SET customer_id = ?,
            customer_name_snapshot = ?,
            consignee_name = ?,
            consignee_phone = ?,
            consignee_address = ?,
            driver_name = ?,
            driver_phone = ?,
            truck_plate = ?,
            delivery_date = ?,
            status = ?,
            item_count = ?,
            total_quantity_ton = ?,
            total_quantity_case = ?,
            total_quantity_piece = ?,
            total_weight_kg = ?,
            total_weight_ton = ?,
            remark = ?,
            updated_at = NOW()
        WHERE id = ?
          AND user_id = ?
      `,
      payload.customerId == null ? existing.customerId : Number(payload.customerId),
      payload.customerNameSnapshot == null
        ? existing.customerNameSnapshot
        : toNullableString(payload.customerNameSnapshot),
      consigneeName,
      consigneePhone,
      payload.consigneeAddress == null
        ? existing.consigneeAddress
        : toNullableString(payload.consigneeAddress),
      payload.driverName == null ? existing.driverName : toNullableString(payload.driverName),
      driverPhone,
      truckPlate,
      payload.deliveryDate == null
        ? new Date(existing.deliveryDate)
        : toDateOrNow(payload.deliveryDate),
      payload.status == null ? existing.status : normalizeStatus(payload.status),
      totals.itemCount,
      totals.totalQuantityTon,
      totals.totalQuantityCase,
      totals.totalQuantityPiece,
      totals.totalWeightKg,
      totals.totalWeightTon,
      payload.remark == null ? existing.remark : toNullableString(payload.remark),
      deliveryOrderId,
      userId
    );

    if (Array.isArray(payload.items)) {
      for (const item of nextItems) {
        await tx.$executeRawUnsafe(
          `
            UPDATE delivery_order_items
            SET product_name_snapshot = ?,
                spec_snapshot = ?,
                pack_count_per_unit = ?,
                quantity_ton = ?,
                quantity_case = ?,
                quantity_piece = ?,
                line_weight_kg = ?,
                line_weight_ton = ?,
                sort_order = ?,
                remark = ?,
                updated_at = NOW()
            WHERE id = ?
              AND delivery_order_id = ?
          `,
          item.productNameSnapshot,
          item.specSnapshot,
          item.packCountPerUnit,
          item.quantityTon,
          item.quantityCase,
          item.quantityPiece,
          item.lineWeightKg,
          item.lineWeightTon,
          item.sortOrder,
          item.remark,
          item.id,
          deliveryOrderId
        );
      }
    }
  });

  return getDeliveryOrderDetailById(userId, deliveryOrderId);
}

export async function deleteDeliveryOrder(userId: number, deliveryOrderId: number) {
  const existing = await getDeliveryOrderDetailById(userId, deliveryOrderId);
  if (!existing) {
    throw new Error("发货单不存在");
  }

  try {
    await prisma.$executeRawUnsafe(
      `
        DELETE FROM delivery_orders
        WHERE id = ?
          AND user_id = ?
      `,
      deliveryOrderId,
      userId
    );
  } catch (error) {
    const translatedMessage = translateDeliveryOrderDeleteError(error);
    if (translatedMessage) {
      throw new Error(translatedMessage);
    }
    throw error;
  }

  return { id: deliveryOrderId };
}
