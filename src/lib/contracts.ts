// src/lib/contracts.ts

import {
  formatDateKeyInShanghai,
  nowBusinessIsoString,
  parseBusinessDate,
  toBusinessIsoString,
  toShanghaiSqlDateTime,
} from "@/lib/date";
import { assertWebsiteContractWriteAllowed } from "@/lib/contract-write-access";
import { findFavoriteListById } from "@/lib/favorite-lists";
import { prisma } from "@/lib/prisma";
import type {
  ContractCancelCheck,
  ContractDetail,
  ContractCloseCheck,
  ContractCloseType,
  ContractClosureDetail,
  ContractItemDetail,
  ContractItemInput,
  ContractListResult,
  ContractListRow,
  ContractPaymentSummary,
  ContractPriceMode,
  ContractStatus,
  CreateContractPayload,
  UpdateContractPayload,
} from "@/types/contract";

type SqlDateValue = Date | string;

type ContractOrderSqlRow = {
  id: number;
  contractNo: string;
  version: number;
  managementCustomerId: string | null;
  userId: number;
  sourceType: string | null;
  sourceFavoriteListId: number | null;
  customerName: string | null;
  customerPhone: string | null;
  signDate: SqlDateValue | null;
  signPlace: string | null;
  deliveryPlace: string | null;
  sellerName: string | null;
  buyerName: string | null;
  contactPerson: string | null;
  contactPhone: string | null;
  priceMode: string | null;
  taxRate: string | number | null;
  paymentMode: string | null;
  isPriceLocked: boolean | number;
  status: string;
  totalWeight: string | number | null;
  totalAmount: string | number | null;
  remark: string | null;
  termsExtra: string | null;
  createdAt: SqlDateValue;
  updatedAt: SqlDateValue;
};

type ContractItemSqlRow = {
  id: number;
  contractOrderId: number;
  sourceType: string | null;
  sourceFavoriteItemId: number | null;
  productId: number | null;
  key: string | null;
  productName: string;
  spec: string | null;
  thickness: string | null;
  specDisplay: string | null;
  quantityText: string | null;
  quantity_piece: number | null;
  weight: string | number | null;
  mappedPrice: string | number | null;
  contractPrice: string | number | null;
  amount: string | number | null;
  remark: string | null;
  sortOrder: number | null;
  createdAt: SqlDateValue;
  updatedAt: SqlDateValue;
};

type ContractClosureSqlRow = {
  id: number;
  contractOrderId: number;
  closeType: string;
  contractWeightTon: string | number | null;
  fulfilledWeightTon: string | number | null;
  diffWeightTon: string | number | null;
  toleranceWeightTon: string | number | null;
  salesUnpaidAmount: string | number | null;
  purchaseUnpaidAmount: string | number | null;
  remark: string | null;
  closedAt: SqlDateValue;
  createdAt: SqlDateValue;
  updatedAt: SqlDateValue;
};

type ContractDeliveryAggregateRow = {
  deliveryCount: string | number | null;
  deliveredWeightTon: string | number | null;
};

type ContractSettlementAggregateRow = {
  settlementCount: string | number | null;
  settledWeightTon: string | number | null;
  totalAmount: string | number | null;
  paidAmount: string | number | null;
  acceptedShortfallAmount: string | number | null;
};

type ContractPurchaseAggregateRow = {
  totalAmount: string | number | null;
  paidAmount: string | number | null;
  acceptedShortfallAmount: string | number | null;
};

type ContractPaymentAggregateRow = {
  receivableAmount: string | number | null;
  paidAmount: string | number | null;
  acceptedShortfallAmount: string | number | null;
  postedPaymentCount: string | number | null;
  postedDepositAmount: string | number | null;
};

type ContractCancelAggregateRow = {
  holdCount: string | number | null;
  inventoryCount: string | number | null;
  loadingCount: string | number | null;
  deliveryCount: string | number | null;
  settlementCount: string | number | null;
  paymentCount: string | number | null;
  purchaseCount: string | number | null;
  salesInvoiceCount: string | number | null;
  purchaseInvoiceCount: string | number | null;
};

function toIsoString(value: SqlDateValue | null) {
  return toBusinessIsoString(value);
}

function fallbackBusinessIsoString() {
  return nowBusinessIsoString();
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

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

function normalizeContractPaymentStatus(
  receivableAmount: number,
  paidAmount: number,
  postedDepositAmount: number
): ContractPaymentSummary["paymentStatus"] {
  const receivable = Math.max(0, receivableAmount);
  const paid = Math.max(0, paidAmount);
  const deposit = Math.max(0, postedDepositAmount);
  if (paid <= 0) return "UNPAID";
  if (receivable <= 0) {
    return deposit > 0 ? "DEPOSIT_RECEIVED" : "PARTIAL";
  }
  if (paid >= receivable) return "PAID";
  if (deposit > 0 && deposit >= paid) return "DEPOSIT_RECEIVED";
  return "PARTIAL";
}

function normalizeStatus(value: unknown): ContractStatus {
  return value === "CONFIRMED" ? "CONFIRMED" : "DRAFT";
}

function normalizeCloseType(value: unknown): ContractCloseType {
  if (value === "NORMAL" || value === "TOLERANCE" || value === "MANUAL_SHORT_CLOSE") {
    return value;
  }
  return "MANUAL_SHORT_CLOSE";
}

function normalizePriceMode(value: unknown): ContractPriceMode | null {
  return value === "EXCLUDED" || value === "INCLUDED" ? value : null;
}

function toDateOrNull(value?: string | null) {
  return parseBusinessDate(value);
}

function formatDatePrefix(date: Date) {
  return formatDateKeyInShanghai(date);
}

async function generateContractNo(tx: Pick<typeof prisma, "$queryRawUnsafe">, now: Date) {
  const prefix = `HT${formatDatePrefix(now)}`;
  const rows = (await tx.$queryRawUnsafe(
    `
      SELECT contract_no AS contractNo
      FROM contract_orders
      WHERE contract_no LIKE ?
      ORDER BY contract_no DESC
      LIMIT 1
      FOR UPDATE
    `,
    `${prefix}%`
  )) as Array<{ contractNo: string }>;
  const lastNo = String(rows[0]?.contractNo || "");
  const lastSeq = Number(lastNo.slice(prefix.length) || 0);
  return `${prefix}${String(lastSeq + 1).padStart(4, "0")}`;
}

function calculateItemAmount(weight: number | null, contractPrice: number | null) {
  if (weight == null || contractPrice == null) return null;
  return round2(weight * contractPrice);
}

function parseTonQuantityText(value?: string | null) {
  const text = String(value || "").trim();
  if (!text) return null;
  const matched = text.match(/^([0-9]+(?:\.[0-9]+)?)\s*(吨)?$/);
  return matched ? toPositiveNumber(matched[1]) : null;
}

export function normalizeContractItems(items: ContractItemInput[]) {
  return items
    .map((item, index) => {
      const productName = String(item.productName || "").trim();
      if (!productName) return null;
      const quantityText = toNullableString(item.quantityText);
      const weight = toPositiveNumber(item.weight) ?? parseTonQuantityText(quantityText);
      const mappedPrice = toNullableNumber(item.mappedPrice);
      const contractPrice = toNullableNumber(item.contractPrice);
      return {
        id: item.id ? Number(item.id) : null,
        sourceType: item.sourceType || null,
        sourceFavoriteItemId: item.sourceFavoriteItemId ? Number(item.sourceFavoriteItemId) : null,
        productId: item.productId ? Number(item.productId) : null,
        key: toNullableString(item.key),
        productName,
        spec: toNullableString(item.spec),
        thickness: toNullableString(item.thickness),
        specDisplay: toNullableString(item.specDisplay),
        quantityText,
        quantityPiece:
          item.quantityPiece != null && Number.isInteger(item.quantityPiece)
            ? Number(item.quantityPiece)
            : null,
        weight,
        mappedPrice,
        contractPrice,
        amount: calculateItemAmount(weight, contractPrice),
        remark: toNullableString(item.remark),
        sortOrder: item.sortOrder == null ? index : Number(item.sortOrder),
      };
    })
    .filter(Boolean) as Array<{
    id: number | null;
    sourceType: string | null;
    sourceFavoriteItemId: number | null;
    productId: number | null;
    key: string | null;
    productName: string;
    spec: string | null;
    thickness: string | null;
    specDisplay: string | null;
    quantityText: string | null;
    quantityPiece: number | null;
    weight: number | null;
    mappedPrice: number | null;
    contractPrice: number | null;
    amount: number | null;
    remark: string | null;
    sortOrder: number;
  }>;
}

export function summarizeContractItems(
  items: Array<{ weight: number | null; amount: number | null }>
) {
  const totalWeightRaw = items.reduce((sum, item) => sum + (item.weight || 0), 0);
  const totalAmountRaw = items.reduce((sum, item) => sum + (item.amount || 0), 0);
  return {
    totalWeight: totalWeightRaw > 0 ? Math.round(totalWeightRaw * 1000) / 1000 : null,
    totalAmount: totalAmountRaw > 0 ? round2(totalAmountRaw) : null,
  };
}

export async function upsertContractCustomerProfile(
  tx: Pick<typeof prisma, "$queryRawUnsafe" | "$executeRawUnsafe">,
  userId: number,
  payload: {
    customerName?: string | null;
    customerPhone?: string | null;
    buyerName?: string | null;
    deliveryPlace?: string | null;
  }
) {
  const nowSql = toShanghaiSqlDateTime();
  const customerName = toNullableString(payload.customerName);
  const customerPhone = toNullableString(payload.customerPhone);
  const buyerName = toNullableString(payload.buyerName);
  const deliveryPlace = toNullableString(payload.deliveryPlace);
  const matchBuyerName = buyerName || customerName;
  const matchCustomerName = customerName || buyerName;

  if (!matchBuyerName && !matchCustomerName && !customerPhone) {
    return;
  }

  const rows = (await tx.$queryRawUnsafe(
    `
      SELECT id
      FROM contract_customer_profiles
      WHERE user_id = ?
        AND (
          (? IS NOT NULL AND buyer_name = ?)
          OR (? IS NOT NULL AND customer_name = ?)
        )
      ORDER BY updated_at DESC, id DESC
      LIMIT 1
    `,
    userId,
    matchBuyerName,
    matchBuyerName,
    matchCustomerName,
    matchCustomerName
  )) as Array<{ id: number }>;

  const existingId = Number(rows[0]?.id || 0);
  if (existingId > 0) {
    await tx.$executeRawUnsafe(
      `
        UPDATE contract_customer_profiles
        SET
          customer_name = ?,
          customer_phone = ?,
          buyer_name = ?,
          delivery_place = ?,
          updated_at = ?
        WHERE id = ? AND user_id = ?
      `,
      customerName,
      customerPhone,
      buyerName,
      deliveryPlace,
      nowSql,
      existingId,
      userId
    );
    return;
  }

  await tx.$executeRawUnsafe(
    `
      INSERT INTO contract_customer_profiles (
        user_id,
        customer_name,
        customer_phone,
        buyer_name,
        delivery_place,
        created_at,
        updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `,
    userId,
    customerName,
    customerPhone,
    buyerName,
    deliveryPlace,
    nowSql,
    nowSql
  );
}

export async function getContractCustomerProfile(
  userId: number,
  params: { customerName?: string | null; buyerName?: string | null }
) {
  const buyerName = toNullableString(params.buyerName);
  const customerName = toNullableString(params.customerName);
  if (!buyerName && !customerName) return null;

  const rows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        id,
        customer_name AS customerName,
        customer_phone AS customerPhone,
        buyer_name AS buyerName,
        delivery_place AS deliveryPlace,
        created_at AS createdAt,
        updated_at AS updatedAt
      FROM contract_customer_profiles
      WHERE user_id = ?
        AND (
          (? IS NOT NULL AND buyer_name = ?)
          OR (? IS NOT NULL AND customer_name = ?)
        )
      ORDER BY updated_at DESC, id DESC
      LIMIT 1
    `,
    userId,
    buyerName,
    buyerName,
    customerName,
    customerName
  )) as Array<{
    id: number;
    customerName: string | null;
    customerPhone: string | null;
    buyerName: string | null;
    deliveryPlace: string | null;
    createdAt: SqlDateValue;
    updatedAt: SqlDateValue;
  }>;

  const row = rows[0];
  if (!row) return null;

  return {
    id: Number(row.id),
    customerName: toNullableString(row.customerName),
    customerPhone: toNullableString(row.customerPhone),
    buyerName: toNullableString(row.buyerName),
    deliveryPlace: toNullableString(row.deliveryPlace),
    createdAt: toIsoString(row.createdAt) || fallbackBusinessIsoString(),
    updatedAt: toIsoString(row.updatedAt) || fallbackBusinessIsoString(),
  };
}

export async function deleteContractCustomerProfile(
  userId: number,
  params: { customerName?: string | null; buyerName?: string | null }
) {
  const buyerName = toNullableString(params.buyerName);
  const customerName = toNullableString(params.customerName);
  if (!buyerName && !customerName) {
    throw new Error("客户标识不能为空");
  }

  await prisma.$executeRawUnsafe(
    `
      DELETE FROM contract_customer_profiles
      WHERE user_id = ?
        AND (
          (? IS NOT NULL AND buyer_name = ?)
          OR (? IS NOT NULL AND customer_name = ?)
        )
    `,
    userId,
    buyerName,
    buyerName,
    customerName,
    customerName
  );

  return { ok: true };
}

function mapOrderRow(row: ContractOrderSqlRow): ContractListRow {
  return {
    id: Number(row.id),
    contractNo: String(row.contractNo || "").trim(),
    version: Number(row.version || 1),
    managementCustomerId: toNullableString(row.managementCustomerId),
    sourceType: toNullableString(row.sourceType) as ContractListRow["sourceType"],
    sourceFavoriteListId:
      row.sourceFavoriteListId == null ? null : Number(row.sourceFavoriteListId),
    customerName: toNullableString(row.customerName),
    customerPhone: toNullableString(row.customerPhone),
    signDate: toIsoString(row.signDate),
    signPlace: toNullableString(row.signPlace),
    deliveryPlace: toNullableString(row.deliveryPlace),
    sellerName: toNullableString(row.sellerName),
    buyerName: toNullableString(row.buyerName),
    contactPerson: toNullableString(row.contactPerson),
    contactPhone: toNullableString(row.contactPhone),
    priceMode: normalizePriceMode(row.priceMode),
    taxRate: toNullableNumber(row.taxRate),
    paymentMode: toNullableString(row.paymentMode),
    isPriceLocked: Boolean(row.isPriceLocked),
    status: normalizeStatus(row.status),
    totalWeight: toPositiveNumber(row.totalWeight),
    totalAmount: toNullableNumber(row.totalAmount),
    remark: toNullableString(row.remark),
    termsExtra: toNullableString(row.termsExtra),
    createdAt: toIsoString(row.createdAt) || fallbackBusinessIsoString(),
    updatedAt: toIsoString(row.updatedAt) || fallbackBusinessIsoString(),
  };
}

function mapItemRow(row: ContractItemSqlRow): ContractItemDetail {
  return {
    id: Number(row.id),
    contractOrderId: Number(row.contractOrderId),
    sourceType: toNullableString(row.sourceType) as ContractItemDetail["sourceType"],
    sourceFavoriteItemId:
      row.sourceFavoriteItemId == null ? null : Number(row.sourceFavoriteItemId),
    productId: row.productId == null ? null : Number(row.productId),
    key: toNullableString(row.key),
    productName: String(row.productName || "").trim(),
    spec: toNullableString(row.spec),
    thickness: toNullableString(row.thickness),
    specDisplay: toNullableString(row.specDisplay),
    quantityText: toNullableString(row.quantityText),
    quantityPiece: row.quantity_piece == null ? null : Number(row.quantity_piece),
    weight: toPositiveNumber(row.weight),
    mappedPrice: toNullableNumber(row.mappedPrice),
    contractPrice: toNullableNumber(row.contractPrice),
    amount: toNullableNumber(row.amount),
    remark: toNullableString(row.remark),
    sortOrder: Number(row.sortOrder || 0),
    createdAt: toIsoString(row.createdAt) || fallbackBusinessIsoString(),
    updatedAt: toIsoString(row.updatedAt) || fallbackBusinessIsoString(),
  };
}

function round3(value: number) {
  return Math.round(value * 1000) / 1000;
}

function mapClosureRow(row: ContractClosureSqlRow): ContractClosureDetail {
  return {
    id: Number(row.id),
    contractOrderId: Number(row.contractOrderId),
    closeType: normalizeCloseType(row.closeType),
    contractWeightTon: toPositiveNumber(row.contractWeightTon),
    fulfilledWeightTon: toPositiveNumber(row.fulfilledWeightTon),
    diffWeightTon: toNullableNumber(row.diffWeightTon),
    toleranceWeightTon: toPositiveNumber(row.toleranceWeightTon),
    salesUnpaidAmount: Math.max(0, toNullableNumber(row.salesUnpaidAmount) || 0),
    purchaseUnpaidAmount: Math.max(0, toNullableNumber(row.purchaseUnpaidAmount) || 0),
    remark: toNullableString(row.remark),
    closedAt: toIsoString(row.closedAt) || fallbackBusinessIsoString(),
    createdAt: toIsoString(row.createdAt) || fallbackBusinessIsoString(),
    updatedAt: toIsoString(row.updatedAt) || fallbackBusinessIsoString(),
  };
}

async function getContractClosure(contractId: number) {
  const rows = (await prisma
    .$queryRawUnsafe(
      `
      SELECT
        id,
        contract_order_id AS contractOrderId,
        close_type AS closeType,
        contract_weight_ton AS contractWeightTon,
        fulfilled_weight_ton AS fulfilledWeightTon,
        diff_weight_ton AS diffWeightTon,
        tolerance_weight_ton AS toleranceWeightTon,
        sales_unpaid_amount AS salesUnpaidAmount,
        purchase_unpaid_amount AS purchaseUnpaidAmount,
        remark,
        closed_at AS closedAt,
        created_at AS createdAt,
        updated_at AS updatedAt
      FROM contract_closures
      WHERE contract_order_id = ?
      LIMIT 1
    `,
      contractId
    )
    .catch((error) => {
      const message = error instanceof Error ? error.message : String(error || "");
      if (
        message.includes("Unknown column") ||
        message.includes("doesn't exist") ||
        message.includes("does not exist") ||
        message.includes("Table")
      ) {
        return [] as ContractClosureSqlRow[];
      }
      throw error;
    })) as ContractClosureSqlRow[];

  return rows[0] ? mapClosureRow(rows[0]) : null;
}

async function buildContractCloseCheck(
  userId: number,
  contract: ContractListRow
): Promise<ContractCloseCheck> {
  const deliveryRows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        COUNT(*) AS deliveryCount,
        COALESCE(SUM(total_weight_ton), 0) AS deliveredWeightTon
      FROM delivery_orders
      WHERE user_id = ? AND contract_order_id = ?
    `,
    userId,
    contract.id
  )) as ContractDeliveryAggregateRow[];

  const settlementRows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        COUNT(DISTINCT so.id) AS settlementCount,
        COALESCE(SUM(so.total_weight), 0) AS settledWeightTon,
        COALESCE(SUM(so.total_amount), 0) AS totalAmount,
        COALESCE(SUM(so.accepted_shortfall_amount), 0) AS acceptedShortfallAmount
      FROM settlement_orders so
      LEFT JOIN delivery_orders d ON d.id = so.delivery_order_id
      WHERE so.user_id = ?
        AND (so.contract_id = ? OR d.contract_order_id = ?)
    `,
    userId,
    contract.id,
    contract.id
  )) as ContractSettlementAggregateRow[];

  const purchaseRows = (await prisma
    .$queryRawUnsafe(
      `
      SELECT
        COALESCE(SUM(COALESCE(po.amount_incl_tax, po.amount_excl_tax, 0)), 0) +
          COALESCE((
            SELECT SUM(pof.amount)
            FROM purchase_order_fees pof
            INNER JOIN purchase_orders pof_po ON pof_po.id = pof.purchase_order_id
            WHERE pof_po.user_id = ? AND pof_po.contract_id = ?
          ), 0) AS totalAmount,
        COALESCE((
          SELECT SUM(CASE WHEN ppr.status = 'POSTED' THEN ppr.amount ELSE 0 END)
          FROM purchase_payment_records ppr
          INNER JOIN purchase_orders ppr_po ON ppr_po.id = ppr.purchase_order_id
          WHERE ppr_po.user_id = ? AND ppr_po.contract_id = ?
        ), 0) AS paidAmount,
        COALESCE((
          SELECT SUM(popa.accepted_shortfall_amount)
          FROM purchase_order_payment_adjustments popa
          INNER JOIN purchase_orders popa_po ON popa_po.id = popa.purchase_order_id
          WHERE popa_po.user_id = ? AND popa_po.contract_id = ?
        ), 0) AS acceptedShortfallAmount
      FROM purchase_orders po
      WHERE po.user_id = ? AND po.contract_id = ?
    `,
      userId,
      contract.id,
      userId,
      contract.id,
      userId,
      contract.id,
      userId,
      contract.id
    )
    .catch((error) => {
      const message = error instanceof Error ? error.message : String(error || "");
      if (
        message.includes("Unknown column") ||
        message.includes("doesn't exist") ||
        message.includes("does not exist") ||
        message.includes("Table")
      ) {
        return [
          { totalAmount: 0, paidAmount: 0, acceptedShortfallAmount: 0 },
        ] as ContractPurchaseAggregateRow[];
      }
      throw error;
    })) as ContractPurchaseAggregateRow[];

  const delivery = deliveryRows[0] || { deliveryCount: 0, deliveredWeightTon: 0 };
  const settlement = settlementRows[0] || {
    settlementCount: 0,
    settledWeightTon: 0,
    totalAmount: 0,
    acceptedShortfallAmount: 0,
  };
  const purchase = purchaseRows[0] || { totalAmount: 0, paidAmount: 0, acceptedShortfallAmount: 0 };
  const paymentRows = (await prisma
    .$queryRawUnsafe(
      `
      SELECT
        COALESCE(SUM(CASE WHEN status = 'POSTED' THEN amount ELSE 0 END), 0) AS paidAmount
      FROM payment_records
      WHERE user_id = ? AND contract_id = ?
    `,
      userId,
      contract.id
    )
    .catch((error) => {
      const message = error instanceof Error ? error.message : String(error || "");
      if (
        message.includes("Unknown column") ||
        message.includes("doesn't exist") ||
        message.includes("does not exist") ||
        message.includes("Table")
      ) {
        return [{ paidAmount: 0 }];
      }
      throw error;
    })) as Array<{ paidAmount: string | number | null }>;
  const contractWeightTon = contract.totalWeight ?? null;
  const deliveredWeightTon = round3(
    Math.max(0, toNullableNumber(delivery.deliveredWeightTon) || 0)
  );
  const settledWeightTon = round3(Math.max(0, toNullableNumber(settlement.settledWeightTon) || 0));
  const fulfilledWeightTon = round3(Math.max(deliveredWeightTon, settledWeightTon));
  const diffWeightTon =
    contractWeightTon != null ? round3(contractWeightTon - fulfilledWeightTon) : null;
  const toleranceWeightTon =
    contractWeightTon != null ? round3(Math.max(0.3, contractWeightTon * 0.01)) : null;
  const salesTotal = Math.max(0, toNullableNumber(settlement.totalAmount) || 0);
  const salesPaid = Math.max(0, toNullableNumber(paymentRows[0]?.paidAmount) || 0);
  const salesShortfall = Math.max(0, toNullableNumber(settlement.acceptedShortfallAmount) || 0);
  const purchaseTotal = Math.max(0, toNullableNumber(purchase.totalAmount) || 0);
  const purchasePaid = Math.max(0, toNullableNumber(purchase.paidAmount) || 0);
  const purchaseShortfall = Math.max(0, toNullableNumber(purchase.acceptedShortfallAmount) || 0);
  const salesUnpaidAmount = round2(Math.max(0, salesTotal - salesPaid - salesShortfall));
  const purchaseUnpaidAmount = round2(
    Math.max(0, purchaseTotal - purchasePaid - purchaseShortfall)
  );
  const deliveryCount = Number(delivery.deliveryCount || 0);
  const settlementCount = Number(settlement.settlementCount || 0);
  const amountTolerance = 100;
  const weightWithinTolerance =
    diffWeightTon == null || toleranceWeightTon == null
      ? true
      : Math.abs(diffWeightTon) <= toleranceWeightTon;
  const allDeliveriesSettled = deliveryCount > 0 && settlementCount >= deliveryCount;
  const salesSettled = salesUnpaidAmount <= amountTolerance;
  const purchaseSettled = purchaseUnpaidAmount <= amountTolerance;
  const canNormalClose =
    allDeliveriesSettled && salesSettled && purchaseSettled && weightWithinTolerance;
  const canManualClose = allDeliveriesSettled && salesSettled && purchaseSettled;
  const blockingReasons = [
    deliveryCount <= 0 ? "合同尚未产生发货单" : null,
    !allDeliveriesSettled ? "仍有发货单未生成结算单" : null,
    !salesSettled ? "销售侧仍有未收款，需先回款或抹零完结" : null,
    !purchaseSettled ? "采购侧仍有未付款，需先付款或减免完结" : null,
    !weightWithinTolerance ? "合同重量与实际履约重量超过尾差容差" : null,
  ].filter(Boolean) as string[];

  return {
    contractWeightTon,
    deliveredWeightTon,
    settledWeightTon,
    fulfilledWeightTon,
    diffWeightTon,
    toleranceWeightTon,
    deliveryCount,
    settlementCount,
    salesUnpaidAmount,
    purchaseUnpaidAmount,
    amountTolerance,
    weightWithinTolerance,
    allDeliveriesSettled,
    salesSettled,
    purchaseSettled,
    canNormalClose,
    canManualClose,
    blockingReasons,
  };
}

async function buildContractPaymentSummary(
  userId: number,
  contractId: number
): Promise<ContractPaymentSummary> {
  const rows = (await prisma
    .$queryRawUnsafe(
      `
      SELECT
        COALESCE((
          SELECT SUM(so.total_amount)
          FROM settlement_orders so
          LEFT JOIN delivery_orders d ON d.id = so.delivery_order_id
          WHERE so.user_id = ?
            AND (so.contract_id = ? OR d.contract_order_id = ?)
        ), 0) AS receivableAmount,
        COALESCE((
          SELECT SUM(CASE WHEN pr.status = 'POSTED' THEN pr.amount ELSE 0 END)
          FROM payment_records pr
          WHERE pr.user_id = ? AND pr.contract_id = ?
        ), 0) AS paidAmount,
        COALESCE((
          SELECT SUM(so.accepted_shortfall_amount)
          FROM settlement_orders so
          LEFT JOIN delivery_orders d ON d.id = so.delivery_order_id
          WHERE so.user_id = ?
            AND (so.contract_id = ? OR d.contract_order_id = ?)
        ), 0) AS acceptedShortfallAmount,
        COALESCE((
          SELECT COUNT(*)
          FROM payment_records pr
          WHERE pr.user_id = ? AND pr.contract_id = ? AND pr.status = 'POSTED'
        ), 0) AS postedPaymentCount,
        COALESCE((
          SELECT SUM(CASE WHEN pr.status = 'POSTED' AND pr.payment_type IN ('DEPOSIT', 'ADVANCE') THEN pr.amount ELSE 0 END)
          FROM payment_records pr
          WHERE pr.user_id = ? AND pr.contract_id = ?
        ), 0) AS postedDepositAmount
    `,
      userId,
      contractId,
      contractId,
      userId,
      contractId,
      userId,
      contractId,
      contractId,
      userId,
      contractId,
      userId,
      contractId
    )
    .catch((error) => {
      const message = error instanceof Error ? error.message : String(error || "");
      if (
        message.includes("Unknown column") ||
        message.includes("doesn't exist") ||
        message.includes("does not exist") ||
        message.includes("Table")
      ) {
        return [
          {
            receivableAmount: 0,
            paidAmount: 0,
            acceptedShortfallAmount: 0,
            postedPaymentCount: 0,
            postedDepositAmount: 0,
          },
        ] as ContractPaymentAggregateRow[];
      }
      throw error;
    })) as ContractPaymentAggregateRow[];

  const row = rows[0];
  const receivableAmount = Math.max(0, toNullableNumber(row?.receivableAmount) || 0);
  const paidAmount = Math.max(0, toNullableNumber(row?.paidAmount) || 0);
  const acceptedShortfallAmount = Math.max(0, toNullableNumber(row?.acceptedShortfallAmount) || 0);
  const effectivePaidAmount = round2(paidAmount + acceptedShortfallAmount);
  const postedPaymentCount = Math.max(0, Number(row?.postedPaymentCount || 0));
  const postedDepositAmount = Math.max(0, toNullableNumber(row?.postedDepositAmount) || 0);

  return {
    receivableAmount: round2(receivableAmount),
    paidAmount: round2(paidAmount),
    unpaidAmount: round2(Math.max(0, receivableAmount - effectivePaidAmount)),
    postedPaymentCount,
    postedDepositAmount: round2(postedDepositAmount),
    paymentStatus: normalizeContractPaymentStatus(
      receivableAmount,
      effectivePaidAmount,
      postedDepositAmount
    ),
  };
}

async function buildContractCancelCheck(
  userId: number,
  contractId: number
): Promise<ContractCancelCheck> {
  const rows = (await prisma
    .$queryRawUnsafe(
      `
      SELECT
        COALESCE((SELECT COUNT(*) FROM hold_orders ho WHERE ho.userId = ? AND ho.contract_order_id = ? AND (ho.status IS NULL OR ho.status <> 'VOID')), 0) AS holdCount,
        COALESCE((SELECT COUNT(*) FROM inventories i WHERE i.user_id = ? AND i.contract_id = ?), 0) AS inventoryCount,
        COALESCE((SELECT COUNT(*) FROM loading_orders lo WHERE lo.userId = ? AND lo.contract_order_id = ?), 0) AS loadingCount,
        COALESCE((SELECT COUNT(*) FROM delivery_orders doo WHERE doo.user_id = ? AND doo.contract_order_id = ?), 0) AS deliveryCount,
        COALESCE((
          SELECT COUNT(*)
          FROM settlement_orders so
          LEFT JOIN delivery_orders d ON d.id = so.delivery_order_id
          WHERE so.user_id = ? AND (so.contract_id = ? OR d.contract_order_id = ?)
        ), 0) AS settlementCount,
        COALESCE((
          SELECT COUNT(*)
          FROM payment_records pr
          WHERE pr.user_id = ? AND pr.contract_id = ? AND pr.status <> 'REVERSED'
        ), 0) AS paymentCount,
        COALESCE((SELECT COUNT(*) FROM purchase_orders po WHERE po.user_id = ? AND po.contract_id = ?), 0) AS purchaseCount,
        COALESCE((SELECT COUNT(*) FROM sales_invoice_records sir WHERE sir.user_id = ? AND sir.contract_id = ?), 0) AS salesInvoiceCount,
        COALESCE((SELECT COUNT(*) FROM purchase_invoice_records pir WHERE pir.user_id = ? AND pir.contract_id = ?), 0) AS purchaseInvoiceCount
    `,
      userId,
      contractId,
      userId,
      contractId,
      userId,
      contractId,
      userId,
      contractId,
      userId,
      contractId,
      contractId,
      userId,
      contractId,
      userId,
      contractId,
      userId,
      contractId,
      userId,
      contractId
    )
    .catch((error) => {
      const message = error instanceof Error ? error.message : String(error || "");
      if (
        message.includes("Unknown column") ||
        message.includes("doesn't exist") ||
        message.includes("does not exist") ||
        message.includes("Table")
      ) {
        return [
          {
            holdCount: 0,
            inventoryCount: 0,
            loadingCount: 0,
            deliveryCount: 0,
            settlementCount: 0,
            paymentCount: 0,
            purchaseCount: 0,
            salesInvoiceCount: 0,
            purchaseInvoiceCount: 0,
          },
        ] as ContractCancelAggregateRow[];
      }
      throw error;
    })) as ContractCancelAggregateRow[];

  const row = rows[0];
  const blockingReasons = [
    Number(row?.paymentCount || 0) > 0 ? "合同已有有效回款记录，请先处理回款后再撤销" : null,
    Number(row?.holdCount || 0) > 0 ? "合同已生成留货单，请先处理留货单后再撤销" : null,
    Number(row?.inventoryCount || 0) > 0 ? "合同已生成库存记录，请先处理库存后再撤销" : null,
    Number(row?.loadingCount || 0) > 0 ? "合同已生成装车单，请先处理装车单后再撤销" : null,
    Number(row?.deliveryCount || 0) > 0 ? "合同已生成发货单，请先处理发货单后再撤销" : null,
    Number(row?.settlementCount || 0) > 0 ? "合同已生成结算单，请先处理结算单后再撤销" : null,
    Number(row?.purchaseCount || 0) > 0 ? "合同已生成采购链单据，请先处理采购单后再撤销" : null,
    Number(row?.salesInvoiceCount || 0) > 0 ? "合同已生成销售发票，请先处理发票后再撤销" : null,
    Number(row?.purchaseInvoiceCount || 0) > 0 ? "合同已生成采购发票，请先处理发票后再撤销" : null,
  ].filter(Boolean) as string[];

  return {
    canCancel: blockingReasons.length === 0,
    blockingReasons,
  };
}

async function assertFavoriteListOwnedByUser(userId: number, listId: number | null) {
  if (!listId) return null;
  const list = await findFavoriteListById(userId, listId);
  if (!list) {
    throw new Error("来源收藏清单不存在");
  }
  return list;
}

export async function listContractsByUser(
  userId: number,
  params: {
    page?: number | null;
    pageSize?: number | null;
    keyword?: string | null;
    status?: string | null;
    sourceFavoriteListId?: number | null;
  }
): Promise<ContractListResult> {
  const page = Math.max(1, Number(params.page || 1));
  const pageSize = Math.min(100, Math.max(1, Number(params.pageSize || 20)));
  const offset = (page - 1) * pageSize;
  const keyword = toNullableString(params.keyword);
  const status = params.status === "CONFIRMED" || params.status === "DRAFT" ? params.status : null;
  const sourceFavoriteListId =
    params.sourceFavoriteListId != null && Number(params.sourceFavoriteListId) > 0
      ? Number(params.sourceFavoriteListId)
      : null;

  const where: string[] = ["user_id = ?"];
  const values: Array<string | number> = [userId];
  if (keyword) {
    where.push("(contract_no LIKE ? OR customer_name LIKE ? OR buyer_name LIKE ?)");
    values.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
  }
  if (status) {
    where.push("status = ?");
    values.push(status);
  }
  if (sourceFavoriteListId) {
    where.push("source_favorite_list_id = ?");
    values.push(sourceFavoriteListId);
  }
  const whereSql = where.join(" AND ");

  const countRows = (await prisma.$queryRawUnsafe(
    `SELECT COUNT(*) AS total FROM contract_orders WHERE ${whereSql}`,
    ...values
  )) as Array<{ total: bigint | number }>;

  const rows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        id,
        contract_no AS contractNo,
        version,
        management_customer_id AS managementCustomerId,
        user_id AS userId,
        source_type AS sourceType,
        source_favorite_list_id AS sourceFavoriteListId,
        customer_name AS customerName,
        customer_phone AS customerPhone,
        sign_date AS signDate,
        sign_place AS signPlace,
        delivery_place AS deliveryPlace,
        seller_name AS sellerName,
        buyer_name AS buyerName,
        contact_person AS contactPerson,
        contact_phone AS contactPhone,
        price_mode AS priceMode,
        tax_rate AS taxRate,
        payment_mode AS paymentMode,
        is_price_locked AS isPriceLocked,
        status,
        total_weight AS totalWeight,
        total_amount AS totalAmount,
        remark,
        terms_extra AS termsExtra,
        created_at AS createdAt,
        updated_at AS updatedAt
      FROM contract_orders
      WHERE ${whereSql}
      ORDER BY created_at DESC, id DESC
      LIMIT ? OFFSET ?
    `,
    ...values,
    pageSize,
    offset
  )) as ContractOrderSqlRow[];

  return {
    items: rows.map(mapOrderRow),
    total: Number(countRows[0]?.total || 0),
    page,
    pageSize,
  };
}

export type InternalContractListRow = ContractListRow & {
  ownerUserId: number;
};

export async function listContractsForInternal(
  userIds: number[],
  params: {
    page?: number | null;
    pageSize?: number | null;
    keyword?: string | null;
    status?: string | null;
    sourceType?: string | null;
    updatedAfter?: Date | null;
  }
): Promise<{
  items: InternalContractListRow[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const normalizedUserIds = Array.from(
    new Set(
      userIds.map((value) => Number(value)).filter((value) => Number.isInteger(value) && value > 0)
    )
  );
  const page = Math.max(1, Number(params.page || 1));
  const pageSize = Math.min(100, Math.max(1, Number(params.pageSize || 20)));
  const offset = (page - 1) * pageSize;

  if (normalizedUserIds.length === 0) {
    return { items: [], total: 0, page, pageSize };
  }

  const keyword = toNullableString(params.keyword);
  const status = params.status === "CONFIRMED" || params.status === "DRAFT" ? params.status : null;
  const sourceType =
    params.sourceType === "FAVORITE_LIST" ||
    params.sourceType === "MANUAL" ||
    params.sourceType === "MIXED"
      ? params.sourceType
      : null;
  const placeholders = normalizedUserIds.map(() => "?").join(",");
  const where: string[] = [`user_id IN (${placeholders})`];
  const values: Array<string | number | Date> = [...normalizedUserIds];

  if (keyword) {
    where.push("(contract_no LIKE ? OR customer_name LIKE ? OR buyer_name LIKE ?)");
    values.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
  }
  if (status) {
    where.push("status = ?");
    values.push(status);
  }
  if (sourceType) {
    where.push("source_type = ?");
    values.push(sourceType);
  }
  if (params.updatedAfter instanceof Date && !Number.isNaN(params.updatedAfter.getTime())) {
    where.push("updated_at > ?");
    values.push(params.updatedAfter);
  }

  const whereSql = where.join(" AND ");
  const countRows = (await prisma.$queryRawUnsafe(
    `SELECT COUNT(*) AS total FROM contract_orders WHERE ${whereSql}`,
    ...values
  )) as Array<{ total: bigint | number }>;

  const rows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        id,
        contract_no AS contractNo,
        version,
        management_customer_id AS managementCustomerId,
        user_id AS userId,
        source_type AS sourceType,
        source_favorite_list_id AS sourceFavoriteListId,
        customer_name AS customerName,
        customer_phone AS customerPhone,
        sign_date AS signDate,
        sign_place AS signPlace,
        delivery_place AS deliveryPlace,
        seller_name AS sellerName,
        buyer_name AS buyerName,
        contact_person AS contactPerson,
        contact_phone AS contactPhone,
        price_mode AS priceMode,
        tax_rate AS taxRate,
        payment_mode AS paymentMode,
        is_price_locked AS isPriceLocked,
        status,
        total_weight AS totalWeight,
        total_amount AS totalAmount,
        remark,
        terms_extra AS termsExtra,
        created_at AS createdAt,
        updated_at AS updatedAt
      FROM contract_orders
      WHERE ${whereSql}
      ORDER BY updated_at DESC, id DESC
      LIMIT ? OFFSET ?
    `,
    ...values,
    pageSize,
    offset
  )) as ContractOrderSqlRow[];

  return {
    items: rows.map((row) => ({
      ...mapOrderRow(row),
      ownerUserId: Number(row.userId),
    })),
    total: Number(countRows[0]?.total || 0),
    page,
    pageSize,
  };
}

export async function getContractOwnerUserId(contractId: number) {
  const row = await prisma.contractOrder.findUnique({
    where: { id: contractId },
    select: { userId: true },
  });
  const userId = Number(row?.userId || 0);
  return Number.isInteger(userId) && userId > 0 ? userId : null;
}

export async function getContractDetailById(
  userId: number,
  contractId: number
): Promise<ContractDetail | null> {
  const rows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        id,
        contract_no AS contractNo,
        version,
        management_customer_id AS managementCustomerId,
        user_id AS userId,
        source_type AS sourceType,
        source_favorite_list_id AS sourceFavoriteListId,
        customer_name AS customerName,
        customer_phone AS customerPhone,
        sign_date AS signDate,
        sign_place AS signPlace,
        delivery_place AS deliveryPlace,
        seller_name AS sellerName,
        buyer_name AS buyerName,
        contact_person AS contactPerson,
        contact_phone AS contactPhone,
        price_mode AS priceMode,
        tax_rate AS taxRate,
        payment_mode AS paymentMode,
        is_price_locked AS isPriceLocked,
        status,
        total_weight AS totalWeight,
        total_amount AS totalAmount,
        remark,
        terms_extra AS termsExtra,
        created_at AS createdAt,
        updated_at AS updatedAt
      FROM contract_orders
      WHERE id = ? AND user_id = ?
      LIMIT 1
    `,
    contractId,
    userId
  )) as ContractOrderSqlRow[];

  const row = rows[0];
  if (!row) return null;

  const itemRows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        id,
        contract_order_id AS contractOrderId,
        source_type AS sourceType,
        source_favorite_item_id AS sourceFavoriteItemId,
        product_id AS productId,
        \`key\` AS \`key\`,
        product_name AS productName,
        spec,
        thickness,
        spec_display AS specDisplay,
        quantity_text AS quantityText,
        quantity_piece AS quantity_piece,
        weight,
        mapped_price AS mappedPrice,
        contract_price AS contractPrice,
        amount,
        remark,
        sort_order AS sortOrder,
        created_at AS createdAt,
        updated_at AS updatedAt
      FROM contract_items
      WHERE contract_order_id = ?
      ORDER BY sort_order ASC, id ASC
    `,
    contractId
  )) as ContractItemSqlRow[];

  const mapped = mapOrderRow(row);
  const list = mapped.sourceFavoriteListId
    ? await findFavoriteListById(userId, mapped.sourceFavoriteListId)
    : null;
  const [closure, closeCheck, paymentSummary, cancelCheck] = await Promise.all([
    getContractClosure(contractId),
    buildContractCloseCheck(userId, mapped),
    buildContractPaymentSummary(userId, contractId),
    buildContractCancelCheck(userId, contractId),
  ]);

  return {
    ...mapped,
    listNameSnapshot: list?.name || null,
    items: itemRows.map(mapItemRow),
    closure,
    closeCheck,
    paymentSummary,
    cancelCheck,
  };
}

export async function getContractDetailByIdForAdmin(
  contractId: number
): Promise<ContractDetail | null> {
  const contract = await prisma.contractOrder.findUnique({
    where: { id: contractId },
    select: { userId: true },
  });

  const ownerUserId = Number(contract?.userId || 0);
  if (!Number.isInteger(ownerUserId) || ownerUserId <= 0) {
    return null;
  }

  return getContractDetailById(ownerUserId, contractId);
}

export async function createContract(userId: number, payload: CreateContractPayload) {
  const sourceFavoriteListId = payload.sourceFavoriteListId
    ? Number(payload.sourceFavoriteListId)
    : null;
  await assertFavoriteListOwnedByUser(userId, sourceFavoriteListId);

  const items = normalizeContractItems(payload.items || []);
  if (!items.length) {
    throw new Error("合同明细不能为空");
  }

  const nextStatus = normalizeStatus(payload.status);
  const isPriceLocked = payload.isPriceLocked === true || nextStatus === "CONFIRMED";
  const summary = summarizeContractItems(items);
  const now = new Date();
  const nowSql = toShanghaiSqlDateTime(now);

  let createdId: number | null = null;
  await prisma.$transaction(async (tx) => {
    await assertWebsiteContractWriteAllowed(tx, userId);
    const contractNo = await generateContractNo(tx, now);
    await tx.$executeRawUnsafe(
      `
        INSERT INTO contract_orders (
          contract_no,
          user_id,
          source_type,
          source_favorite_list_id,
          customer_name,
      customer_phone,
      sign_date,
      sign_place,
      delivery_place,
      seller_name,
          buyer_name,
          contact_person,
          contact_phone,
          price_mode,
          tax_rate,
          payment_mode,
          is_price_locked,
          status,
          total_weight,
          total_amount,
          remark,
          terms_extra,
          created_at,
          updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      contractNo,
      userId,
      payload.sourceType || (sourceFavoriteListId ? "FAVORITE_LIST" : "MANUAL"),
      sourceFavoriteListId,
      toNullableString(payload.customerName),
      toNullableString(payload.customerPhone),
      toDateOrNull(payload.signDate) || now,
      toNullableString(payload.signPlace),
      toNullableString(payload.deliveryPlace),
      toNullableString(payload.sellerName),
      toNullableString(payload.buyerName),
      toNullableString(payload.contactPerson),
      toNullableString(payload.contactPhone),
      normalizePriceMode(payload.priceMode),
      toNullableNumber(payload.taxRate),
      toNullableString(payload.paymentMode),
      isPriceLocked ? 1 : 0,
      nextStatus,
      summary.totalWeight,
      summary.totalAmount,
      toNullableString(payload.remark),
      toNullableString(payload.termsExtra),
      nowSql,
      nowSql
    );

    const rows = (await tx.$queryRawUnsafe(
      `SELECT id FROM contract_orders WHERE contract_no = ? LIMIT 1`,
      contractNo
    )) as Array<{ id: number }>;
    createdId = Number(rows[0]?.id || 0);
    if (!createdId) throw new Error("合同创建失败");

    await upsertContractCustomerProfile(tx, userId, {
      customerName: payload.customerName,
      customerPhone: payload.customerPhone,
      buyerName: payload.buyerName,
      deliveryPlace: payload.deliveryPlace,
    });

    for (const item of items) {
      await tx.$executeRawUnsafe(
        `
          INSERT INTO contract_items (
            contract_order_id,
            source_type,
            source_favorite_item_id,
            product_id,
            \`key\`,
            product_name,
            spec,
            thickness,
            spec_display,
            quantity_text,
            quantity_piece,
            weight,
            mapped_price,
            contract_price,
            amount,
            remark,
            sort_order,
            created_at,
            updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        createdId,
        item.sourceType,
        item.sourceFavoriteItemId,
        item.productId,
        item.key,
        item.productName,
        item.spec,
        item.thickness,
        item.specDisplay,
        item.quantityText,
        item.quantityPiece,
        item.weight,
        item.mappedPrice,
        item.contractPrice,
        item.amount,
        item.remark,
        item.sortOrder,
        nowSql,
        nowSql
      );
    }
  });

  return getContractDetailById(userId, Number(createdId));
}

export async function updateContract(
  userId: number,
  contractId: number,
  payload: UpdateContractPayload
) {
  const existing = await getContractDetailById(userId, contractId);
  if (!existing) throw new Error("合同不存在");

  const nextStatus = normalizeStatus(payload.status ?? existing.status);
  const willLockPrice =
    existing.isPriceLocked || payload.isPriceLocked === true || nextStatus === "CONFIRMED";
  const sourceFavoriteListId =
    payload.sourceFavoriteListId === undefined
      ? existing.sourceFavoriteListId
      : payload.sourceFavoriteListId
        ? Number(payload.sourceFavoriteListId)
        : null;
  await assertFavoriteListOwnedByUser(userId, sourceFavoriteListId);

  let items = existing.items.map((item) => ({
    id: item.id,
    sourceType: item.sourceType,
    sourceFavoriteItemId: item.sourceFavoriteItemId,
    productId: item.productId,
    key: item.key,
    productName: item.productName,
    spec: item.spec,
    thickness: item.thickness,
    specDisplay: item.specDisplay,
    quantityText: item.quantityText,
    quantityPiece: (item as { quantityPiece?: number | null }).quantityPiece ?? null,
    weight: item.weight,
    mappedPrice: item.mappedPrice,
    contractPrice: item.contractPrice,
    amount: item.amount,
    remark: item.remark,
    sortOrder: item.sortOrder,
  })) as ReturnType<typeof normalizeContractItems>;

  if (payload.items) {
    if (existing.isPriceLocked) {
      throw new Error("已确认合同不允许修改价格或明细");
    }
    items = normalizeContractItems(payload.items);
    if (!items.length) {
      throw new Error("合同明细不能为空");
    }
  }

  const summary = summarizeContractItems(items);
  const nowSql = toShanghaiSqlDateTime();

  await prisma.$transaction(async (tx) => {
    await assertWebsiteContractWriteAllowed(tx, userId);
    await tx.$executeRawUnsafe(
      `
        UPDATE contract_orders
        SET
          source_type = ?,
          source_favorite_list_id = ?,
          customer_name = ?,
      customer_phone = ?,
      sign_date = ?,
      sign_place = ?,
      delivery_place = ?,
      seller_name = ?,
          buyer_name = ?,
          contact_person = ?,
          contact_phone = ?,
          price_mode = ?,
          tax_rate = ?,
          payment_mode = ?,
          is_price_locked = ?,
          status = ?,
          total_weight = ?,
          total_amount = ?,
          remark = ?,
          terms_extra = ?,
          updated_at = ?
        WHERE id = ? AND user_id = ?
      `,
      payload.sourceType || existing.sourceType,
      sourceFavoriteListId,
      payload.customerName === undefined
        ? existing.customerName
        : toNullableString(payload.customerName),
      payload.customerPhone === undefined
        ? existing.customerPhone
        : toNullableString(payload.customerPhone),
      payload.signDate === undefined
        ? toDateOrNull(existing.signDate)
        : toDateOrNull(payload.signDate) || toDateOrNull(nowSql),
      payload.signPlace === undefined ? existing.signPlace : toNullableString(payload.signPlace),
      payload.deliveryPlace === undefined
        ? existing.deliveryPlace
        : toNullableString(payload.deliveryPlace),
      payload.sellerName === undefined ? existing.sellerName : toNullableString(payload.sellerName),
      payload.buyerName === undefined ? existing.buyerName : toNullableString(payload.buyerName),
      payload.contactPerson === undefined
        ? existing.contactPerson
        : toNullableString(payload.contactPerson),
      payload.contactPhone === undefined
        ? existing.contactPhone
        : toNullableString(payload.contactPhone),
      payload.priceMode === undefined ? existing.priceMode : normalizePriceMode(payload.priceMode),
      payload.taxRate === undefined ? existing.taxRate : toNullableNumber(payload.taxRate),
      payload.paymentMode === undefined
        ? existing.paymentMode
        : toNullableString(payload.paymentMode),
      willLockPrice ? 1 : 0,
      nextStatus,
      summary.totalWeight,
      summary.totalAmount,
      payload.remark === undefined ? existing.remark : toNullableString(payload.remark),
      payload.termsExtra === undefined ? existing.termsExtra : toNullableString(payload.termsExtra),
      nowSql,
      contractId,
      userId
    );

    await upsertContractCustomerProfile(tx, userId, {
      customerName:
        payload.customerName === undefined ? existing.customerName : payload.customerName,
      customerPhone:
        payload.customerPhone === undefined ? existing.customerPhone : payload.customerPhone,
      buyerName: payload.buyerName === undefined ? existing.buyerName : payload.buyerName,
      deliveryPlace:
        payload.deliveryPlace === undefined ? existing.deliveryPlace : payload.deliveryPlace,
    });

    if (payload.items) {
      await tx.$executeRawUnsafe(
        `DELETE FROM contract_items WHERE contract_order_id = ?`,
        contractId
      );
      for (const item of items) {
        await tx.$executeRawUnsafe(
          `
            INSERT INTO contract_items (
              contract_order_id,
              source_type,
              source_favorite_item_id,
              product_id,
              \`key\`,
              product_name,
              spec,
              thickness,
              spec_display,
              quantity_text,
              quantity_piece,
              weight,
              mapped_price,
              contract_price,
              amount,
              remark,
              sort_order,
              created_at,
              updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `,
          contractId,
          item.sourceType,
          item.sourceFavoriteItemId,
          item.productId,
          item.key,
          item.productName,
          item.spec,
          item.thickness,
          item.specDisplay,
          item.quantityText,
          item.quantityPiece,
          item.weight,
          item.mappedPrice,
          item.contractPrice,
          item.amount,
          item.remark,
          item.sortOrder,
          nowSql,
          nowSql
        );
      }
    }
  });

  return getContractDetailById(userId, contractId);
}

export async function closeContract(
  userId: number,
  contractId: number,
  params: {
    closeType?: ContractCloseType | null;
    remark?: string | null;
  }
) {
  const existing = await getContractDetailById(userId, contractId);
  if (!existing) throw new Error("合同不存在");
  if (existing.closure) throw new Error("合同已完结");

  const closeType = normalizeCloseType(params.closeType || "NORMAL");
  const check = existing.closeCheck || (await buildContractCloseCheck(userId, existing));
  if (closeType === "NORMAL" && !check.canNormalClose) {
    throw new Error(check.blockingReasons[0] || "合同尚不满足正常完结条件");
  }
  if (closeType !== "NORMAL" && !check.canManualClose) {
    throw new Error(check.blockingReasons[0] || "合同尚不满足尾差完结条件");
  }
  if (closeType !== "NORMAL" && !toNullableString(params.remark)) {
    throw new Error("尾差完结需要填写说明");
  }

  try {
    const nowSql = toShanghaiSqlDateTime();
    await prisma.$executeRawUnsafe(
      `
        INSERT INTO contract_closures (
          contract_order_id,
          close_type,
          contract_weight_ton,
          fulfilled_weight_ton,
          diff_weight_ton,
          tolerance_weight_ton,
          sales_unpaid_amount,
          purchase_unpaid_amount,
          remark,
          closed_at,
          created_at,
          updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      contractId,
      closeType,
      check.contractWeightTon,
      check.fulfilledWeightTon,
      check.diffWeightTon,
      check.toleranceWeightTon,
      check.salesUnpaidAmount,
      check.purchaseUnpaidAmount,
      toNullableString(params.remark),
      nowSql,
      nowSql,
      nowSql
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error || "");
    if (
      message.includes("Unknown column") ||
      message.includes("doesn't exist") ||
      message.includes("does not exist") ||
      message.includes("Table")
    ) {
      throw new Error("合同完结表尚未创建，请先执行 SQL DDL");
    }
    throw error;
  }

  return getContractDetailById(userId, contractId);
}

export async function reopenContract(userId: number, contractId: number) {
  const existing = await getContractDetailById(userId, contractId);
  if (!existing) throw new Error("合同不存在");
  if (!existing.closure) return existing;

  await prisma.$executeRawUnsafe(
    `
      DELETE FROM contract_closures
      WHERE contract_order_id = ?
    `,
    contractId
  );

  return getContractDetailById(userId, contractId);
}

export async function deleteContract(userId: number, contractId: number) {
  const existing = await getContractDetailById(userId, contractId);
  if (!existing) throw new Error("合同不存在");
  if (!existing.cancelCheck.canCancel) {
    throw new Error(existing.cancelCheck.blockingReasons[0] || "当前合同暂不允许撤销");
  }

  await prisma.$transaction(async (tx) => {
    await assertWebsiteContractWriteAllowed(tx, userId);
    await tx.$executeRawUnsafe(
      `DELETE FROM contract_items WHERE contract_order_id = ?`,
      contractId
    );
    await tx.$executeRawUnsafe(
      `DELETE FROM contract_orders WHERE id = ? AND user_id = ?`,
      contractId,
      userId
    );
  });

  return { id: contractId };
}
