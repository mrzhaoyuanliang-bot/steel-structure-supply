// src/types/settlement-order.ts

export type SettlementOrderStatus = "DRAFT" | "PENDING_CONFIRMATION" | "SETTLED" | "ARCHIVED";

export type SettlementPaymentStatus = "UNPAID" | "PARTIAL" | "PAID";
export type SettlementPaymentWarning = "OVERPAID";
export type SettlementPriceMode = "INCLUDED" | "EXCLUDED";
export type SettlementFeeType =
  | "FREIGHT"
  | "UNPACKING"
  | "HOISTING"
  | "WEIGHING"
  | "PACKAGING"
  | "OTHER";

export type SettlementOrderListRow = {
  id: number;
  settlementNo: string;
  contractId: number | null;
  contractNo: string | null;
  deliveryOrderId: number;
  deliveryNo: string | null;
  customerId: number | null;
  customerName: string | null;
  customerPhone: string | null;
  sellerContactName: string | null;
  sellerContactPhone: string | null;
  settlementDate: string | null;
  salesperson: string | null;
  priceMode: SettlementPriceMode | null;
  taxRate: number | null;
  totalWeight: number | null;
  cargoAmount: number | null;
  totalFees: number | null;
  totalAmount: number | null;
  paidAmount: number | null;
  unpaidAmount: number | null;
  paymentStatus: SettlementPaymentStatus;
  status: SettlementOrderStatus;
  remark: string | null;
  createdAt: string;
  updatedAt: string;
};

export type SettlementOrderItemDetail = {
  id: number;
  settlementOrderId: number;
  deliveryOrderItemId: number | null;
  productId: number | null;
  key: string;
  productName: string;
  specification: string | null;
  quantity: string | null;
  weight: number | null;
  unitPrice: number | null;
  amount: number | null;
  priceMode: SettlementPriceMode | null;
  taxRate: number | null;
  sortOrder: number;
  remark: string | null;
  createdAt: string;
  updatedAt: string;
};

export type SettlementOrderFeeDetail = {
  id: number;
  settlementOrderId: number;
  feeType: SettlementFeeType;
  amount: number | null;
  remark: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

export type SettlementOrderFlowRefs = {
  contractId: number | null;
  holdOrderId: number | null;
  loadingOrderIds: number[];
  deliveryOrderId: number;
  settlementOrderId: number;
};

export type SettlementOrderPaymentSummary = {
  totalAmount: number | null;
  paidAmount: number;
  unpaidAmount: number;
  pendingAmount: number;
  effectivePaidAmount: number;
  paymentProgress: number;
  paymentStatus: SettlementPaymentStatus;
  isOverpaid: boolean;
  overpaidAmount: number;
  shortfallAmount: number;
  acceptedShortfallAmount: number;
  isShortfallAccepted: boolean;
  shortfallRemark: string | null;
  shortfallClosedAt: string | null;
  paymentRecordCount: number;
  latestPaymentDate: string | null;
};

export type SettlementAvailableAdvancePayment = {
  id: number;
  paymentNo: string;
  paymentDate: string;
  paymentMethod: string;
  paymentType: "DEPOSIT" | "ADVANCE";
  amount: number;
  remark: string | null;
};

export type SettlementValidationStatus = "ok" | "warning" | "error";

export type SettlementValidationDiff = {
  rowNo: number;
  productLabel: string;
  deliveryWeight: number | null;
  settlementWeight: number | null;
  status: SettlementValidationStatus;
  reason: string;
};

export type SettlementValidationResult = {
  status: SettlementValidationStatus;
  summaryText: string;
  canConfirm: boolean;
  canExport: boolean;
  lineCountMatched: boolean;
  totalWeightMatched: boolean;
  totalDeliveryWeight: number | null;
  totalSettlementWeight: number | null;
  diffs: SettlementValidationDiff[];
};

export type SettlementOrderDetail = SettlementOrderListRow & {
  items: SettlementOrderItemDetail[];
  fees: SettlementOrderFeeDetail[];
  flowRefs: SettlementOrderFlowRefs;
  paymentSummary: SettlementOrderPaymentSummary;
  availableAdvancePayments: SettlementAvailableAdvancePayment[];
  availableAdvanceAmount: number;
  recentPaymentRecords: Array<{
    id: number;
    paymentNo: string;
    paymentDate: string;
    paymentMethod: string;
    amount: number;
    remark: string | null;
    status: string;
  }>;
  validation: SettlementValidationResult;
};

export type SettlementOrderListResult = {
  items: SettlementOrderListRow[];
  total: number;
  page: number;
  pageSize: number;
};

export type CreateSettlementOrderPayload = {
  deliveryOrderId: number;
  contractId?: number | null;
};

export type SettlementFeeInput = {
  id?: number;
  feeType: SettlementFeeType;
  amount?: number | null;
  remark?: string | null;
  sortOrder?: number | null;
};

export type SettlementOrderItemInput = {
  id: number;
  weight?: number | null;
};

export type UpdateSettlementOrderPayload = {
  settlementDate?: string | null;
  status?: SettlementOrderStatus;
  remark?: string | null;
  items?: SettlementOrderItemInput[];
  fees?: SettlementFeeInput[];
};
