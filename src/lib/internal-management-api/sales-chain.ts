import type { BillingInvoiceRecord, CustomerBillSummary } from "@/lib/admin-billing";
import type { Prisma } from "@prisma/client";
import type { DeliveryOrderListRow } from "@/types/delivery-order";
import type { PaymentRecordListRow } from "@/types/payment-record";
import type { SettlementOrderListRow } from "@/types/settlement-order";

function decimal(value: number | null | undefined, digits = 2) {
  if (value == null || !Number.isFinite(Number(value))) return null;
  return Number(value).toFixed(digits);
}

function date(value: string | null | undefined) {
  return value || null;
}

export function serializeInternalDeliveryOrder(row: DeliveryOrderListRow) {
  return {
    id: row.id,
    deliveryNo: row.deliveryNo,
    ownerWebsiteUserId: null,
    contractId: row.contractOrderId,
    contractNo: row.contractNoSnapshot,
    buyerName: row.buyerNameSnapshot,
    holdOrderId: row.holdOrderId,
    customerId: row.customerId,
    customerName: row.customerNameSnapshot,
    shipperName: row.shipperName,
    consigneeName: row.consigneeName,
    consigneePhone: row.consigneePhone,
    driverName: row.driverName,
    driverPhone: row.driverPhone,
    truckPlate: row.truckPlate,
    deliveryDate: date(row.deliveryDate),
    status: row.status,
    itemCount: row.itemCount,
    totalQuantityTon: decimal(row.totalQuantityTon, 3),
    totalQuantityCase: decimal(row.totalQuantityCase, 3),
    totalQuantityPiece: decimal(row.totalQuantityPiece, 3),
    totalWeightKg: decimal(row.totalWeightKg, 3),
    totalWeightTon: decimal(row.totalWeightTon, 3),
    remark: row.remark,
    createdAt: date(row.createdAt),
    updatedAt: date(row.updatedAt),
  };
}

export function serializeInternalSettlementOrder(row: SettlementOrderListRow) {
  return {
    id: row.id,
    settlementNo: row.settlementNo,
    ownerWebsiteUserId: null,
    contractId: row.contractId,
    contractNo: row.contractNo,
    deliveryOrderId: row.deliveryOrderId,
    deliveryNo: row.deliveryNo,
    customerId: row.customerId,
    customerName: row.customerName,
    customerPhone: row.customerPhone,
    sellerContactName: row.sellerContactName,
    sellerContactPhone: row.sellerContactPhone,
    settlementDate: date(row.settlementDate),
    salesperson: row.salesperson,
    priceMode: row.priceMode,
    taxRate: decimal(row.taxRate, 6),
    totalWeight: decimal(row.totalWeight, 3),
    cargoAmount: decimal(row.cargoAmount),
    totalFees: decimal(row.totalFees),
    totalAmount: decimal(row.totalAmount),
    paidAmount: decimal(row.paidAmount),
    unpaidAmount: decimal(row.unpaidAmount),
    paymentStatus: row.paymentStatus,
    status: row.status,
    remark: row.remark,
    createdAt: date(row.createdAt),
    updatedAt: date(row.updatedAt),
  };
}

export function serializeInternalPaymentRecord(row: PaymentRecordListRow) {
  return {
    id: row.id,
    paymentNo: row.paymentNo,
    ownerWebsiteUserId: null,
    settlementOrderId: row.settlementOrderId,
    settlementNo: row.settlementNo,
    contractId: row.contractId,
    contractNo: row.contractNo,
    customerName: row.customerName,
    paymentDate: date(row.paymentDate),
    paymentMethod: row.paymentMethod,
    paymentType: row.paymentType,
    amount: decimal(row.amount),
    accountName: row.accountName,
    accountNo: row.accountNo,
    remark: row.remark,
    status: row.status,
    isSettlementLinked: row.isSettlementLinked,
    createdAt: date(row.createdAt),
    updatedAt: date(row.updatedAt),
  };
}

export function serializeInternalSalesInvoiceRecord(
  customer: Pick<CustomerBillSummary, "customerName" | "ownerUserId">,
  row: BillingInvoiceRecord
) {
  return {
    id: row.id,
    ownerWebsiteUserId: row.ownerUserId,
    customerName: customer.customerName,
    invoiceNo: row.invoiceNo,
    amount: decimal(row.amount),
    invoiceDate: date(row.invoiceDate),
    remark: row.remark,
    createdAt: date(row.createdAt),
  };
}

export function serializeInternalSalesInvoicePrismaRecord(row: {
  id: number;
  userId: number;
  contractId: number | null;
  settlementOrderId: number | null;
  customerName: string | null;
  invoiceNo: string | null;
  invoiceDate: Date | null;
  amount: Prisma.Decimal | number | string;
  remark: string | null;
  status: string;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: row.id,
    ownerWebsiteUserId: row.userId,
    contractId: row.contractId,
    settlementOrderId: row.settlementOrderId,
    customerName: row.customerName,
    invoiceNo: row.invoiceNo || "",
    amount: decimal(Number(row.amount)),
    invoiceDate: row.invoiceDate ? row.invoiceDate.toISOString() : null,
    remark: row.remark || "",
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function withOwnerWebsiteUserId<T extends { ownerWebsiteUserId: number | null }>(
  row: T,
  ownerWebsiteUserId: number
) {
  return {
    ...row,
    ownerWebsiteUserId,
  };
}
