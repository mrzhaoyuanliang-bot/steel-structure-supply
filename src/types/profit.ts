export type ProfitOrderPaymentStatus = "UNPAID" | "PARTIAL" | "PAID";
export type ProfitFeeType =
  | "SHORT_HAUL"
  | "PROCESSING"
  | "PROCESSING_REBATE"
  | "DELIVERY"
  | "TAX"
  | "INPUT_TAX_CREDIT"
  | "OUTPUT_INVOICE_COST"
  | "OTHER";

export type ProfitFeeDetail = {
  id: number;
  contractOrderId: number;
  feeType: ProfitFeeType;
  amount: number | null;
  remark: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

export type ProfitFeeInput = {
  id?: number;
  feeType: ProfitFeeType;
  amount?: number | null;
  remark?: string | null;
  sortOrder?: number | null;
};

export type ProfitSettlementOrderRow = {
  id: number;
  settlementNo: string;
  customerName: string | null;
  priceMode: string | null;
  cargoAmount: number;
  totalFees: number;
  totalAmount: number;
  paidAmount: number;
  effectivePaidAmount: number;
  unpaidAmount: number;
  acceptedShortfallAmount: number;
  paymentStatus: ProfitOrderPaymentStatus;
  updatedAt: string;
  href: string;
};

export type ProfitPurchaseOrderRow = {
  id: number;
  purchaseNo: string | null;
  supplierName: string | null;
  taxMode: string | null;
  cargoAmount: number;
  totalFees: number;
  totalAmount: number;
  paidAmount: number;
  effectivePaidAmount: number;
  unpaidAmount: number;
  acceptedShortfallAmount: number;
  paymentStatus: ProfitOrderPaymentStatus;
  updatedAt: string;
  href: string;
};

export type ProfitAggregateBlock = {
  orderCount: number;
  cargoAmount: number;
  totalFees: number;
  totalAmount: number;
  paidAmount: number;
  effectivePaidAmount: number;
  unpaidAmount: number;
  acceptedShortfallAmount: number;
  paymentStatusLabel: string;
};

export type ProfitExpenseBlock = {
  itemCount: number;
  totalAmount: number;
};

export type ContractProfitSummary = {
  contractId: number;
  contractNo: string;
  customerName: string | null;
  buyerName: string | null;
  updatedAt: string;
  sales: ProfitAggregateBlock;
  purchase: ProfitAggregateBlock;
  profitFees: ProfitExpenseBlock;
  result: {
    statusLabel: string;
    tone: "profit" | "loss" | "flat";
    bookProfit: number;
    bookProfitRate: number | null;
    netProfit: number;
    netProfitRate: number | null;
    expenseAmount: number;
    cashNetAmount: number;
    closingNetAmount: number;
    pendingNetAmount: number;
  };
  fees: ProfitFeeDetail[];
  settlementOrders: ProfitSettlementOrderRow[];
  purchaseOrders: ProfitPurchaseOrderRow[];
};
