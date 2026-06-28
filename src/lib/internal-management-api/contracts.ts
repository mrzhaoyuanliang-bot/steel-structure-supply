import { toBusinessIsoString } from "@/lib/date";
import type {
  ContractCloseCheck,
  ContractClosureDetail,
  ContractDetail,
  ContractItemDetail,
  ContractPaymentSummary,
} from "@/types/contract";
import type { InternalContractListRow } from "@/lib/contracts";

function decimal(value: number | null | undefined, digits: number) {
  if (value == null || !Number.isFinite(Number(value))) return null;
  return Number(value).toFixed(digits);
}

function date(value: string | null | undefined) {
  return value ? toBusinessIsoString(value) : null;
}

function maskPhone(value: string | null | undefined) {
  const text = String(value || "").trim();
  if (!text) return null;
  if (text.length <= 7) return `${text.slice(0, 2)}***${text.slice(-2)}`;
  return `${text.slice(0, 3)}****${text.slice(-4)}`;
}

export function serializeInternalContractListItem(row: InternalContractListRow) {
  return {
    id: row.id,
    contractNo: row.contractNo,
    version: row.version,
    ownerWebsiteUserId: row.ownerUserId,
    sourceType: row.sourceType,
    customerName: row.customerName,
    buyerName: row.buyerName,
    signDate: date(row.signDate),
    priceMode: row.priceMode,
    status: row.status,
    totalWeight: decimal(row.totalWeight, 3),
    totalAmount: decimal(row.totalAmount, 2),
    createdAt: date(row.createdAt),
    updatedAt: date(row.updatedAt),
  };
}

function serializeItem(item: ContractItemDetail) {
  return {
    id: item.id,
    productId: item.productId,
    sourceType: item.sourceType,
    productName: item.productName,
    spec: item.spec,
    thickness: item.thickness,
    specDisplay: item.specDisplay,
    quantityText: item.quantityText,
    quantityPiece: item.quantityPiece,
    weight: decimal(item.weight, 3),
    mappedPrice: decimal(item.mappedPrice, 2),
    contractPrice: decimal(item.contractPrice, 2),
    amount: decimal(item.amount, 2),
    remark: item.remark,
    sortOrder: item.sortOrder,
  };
}

function serializeClosure(closure: ContractClosureDetail | null) {
  if (!closure) return null;
  return {
    id: closure.id,
    closeType: closure.closeType,
    contractWeightTon: decimal(closure.contractWeightTon, 3),
    fulfilledWeightTon: decimal(closure.fulfilledWeightTon, 3),
    diffWeightTon: decimal(closure.diffWeightTon, 3),
    toleranceWeightTon: decimal(closure.toleranceWeightTon, 3),
    salesUnpaidAmount: decimal(closure.salesUnpaidAmount, 2),
    purchaseUnpaidAmount: decimal(closure.purchaseUnpaidAmount, 2),
    remark: closure.remark,
    closedAt: date(closure.closedAt),
  };
}

function serializeCloseCheck(check: ContractCloseCheck | null) {
  if (!check) return null;
  return {
    contractWeightTon: decimal(check.contractWeightTon, 3),
    deliveredWeightTon: decimal(check.deliveredWeightTon, 3),
    settledWeightTon: decimal(check.settledWeightTon, 3),
    fulfilledWeightTon: decimal(check.fulfilledWeightTon, 3),
    diffWeightTon: decimal(check.diffWeightTon, 3),
    toleranceWeightTon: decimal(check.toleranceWeightTon, 3),
    deliveryCount: check.deliveryCount,
    settlementCount: check.settlementCount,
    salesUnpaidAmount: decimal(check.salesUnpaidAmount, 2),
    purchaseUnpaidAmount: decimal(check.purchaseUnpaidAmount, 2),
    amountTolerance: decimal(check.amountTolerance, 2),
    weightWithinTolerance: check.weightWithinTolerance,
    allDeliveriesSettled: check.allDeliveriesSettled,
    salesSettled: check.salesSettled,
    purchaseSettled: check.purchaseSettled,
    canNormalClose: check.canNormalClose,
    canManualClose: check.canManualClose,
    blockingReasons: check.blockingReasons,
  };
}

function serializePayment(summary: ContractPaymentSummary) {
  return {
    receivableAmount: decimal(summary.receivableAmount, 2),
    paidAmount: decimal(summary.paidAmount, 2),
    unpaidAmount: decimal(summary.unpaidAmount, 2),
    postedPaymentCount: summary.postedPaymentCount,
    postedDepositAmount: decimal(summary.postedDepositAmount, 2),
    paymentStatus: summary.paymentStatus,
  };
}

export function serializeInternalContractDetail(ownerUserId: number, detail: ContractDetail) {
  return {
    contract: {
      id: detail.id,
      contractNo: detail.contractNo,
      version: detail.version,
      managementCustomerId: detail.managementCustomerId,
      ownerWebsiteUserId: ownerUserId,
      sourceType: detail.sourceType,
      sourceFavoriteListId: detail.sourceFavoriteListId,
      listNameSnapshot: detail.listNameSnapshot,
      customerName: detail.customerName,
      customerPhoneMasked: maskPhone(detail.customerPhone),
      signDate: date(detail.signDate),
      signPlace: detail.signPlace,
      deliveryPlace: detail.deliveryPlace,
      sellerName: detail.sellerName,
      buyerName: detail.buyerName,
      contactPerson: detail.contactPerson,
      contactPhoneMasked: maskPhone(detail.contactPhone),
      priceMode: detail.priceMode,
      taxRate: decimal(detail.taxRate, 6),
      paymentMode: detail.paymentMode,
      isPriceLocked: detail.isPriceLocked,
      status: detail.status,
      totalWeight: decimal(detail.totalWeight, 3),
      totalAmount: decimal(detail.totalAmount, 2),
      remark: detail.remark,
      termsExtra: detail.termsExtra,
      createdAt: date(detail.createdAt),
      updatedAt: date(detail.updatedAt),
    },
    items: detail.items.map(serializeItem),
    closure: serializeClosure(detail.closure),
    closeCheck: serializeCloseCheck(detail.closeCheck),
    paymentSummary: serializePayment(detail.paymentSummary),
  };
}
