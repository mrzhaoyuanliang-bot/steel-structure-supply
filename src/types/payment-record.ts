export type PaymentMethod = "BANK_TRANSFER" | "WECHAT" | "ALIPAY" | "CASH" | "OTHER";
export type PaymentRecordStatus = "DRAFT" | "POSTED" | "REVERSED";
export type PaymentRecordType = "DEPOSIT" | "ADVANCE" | "GOODS" | "TAIL" | "OTHER";
export type ContractPaymentStatus = "UNPAID" | "DEPOSIT_RECEIVED" | "PARTIAL" | "PAID";

export type PaymentRecordListRow = {
  id: number;
  paymentNo: string;
  settlementOrderId: number | null;
  settlementNo: string | null;
  contractId: number | null;
  contractNo: string | null;
  customerName: string | null;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  paymentType: PaymentRecordType;
  amount: number;
  accountName: string | null;
  accountNo: string | null;
  remark: string | null;
  status: PaymentRecordStatus;
  isSettlementLinked: boolean;
  createdAt: string;
  updatedAt: string;
};

export type PaymentRecordDetail = PaymentRecordListRow & {
  settlementTotalAmount: number;
  settlementPaidAmount: number;
  settlementUnpaidAmount: number;
  settlementPaymentStatus: "UNPAID" | "PARTIAL" | "PAID";
  settlementPriceMode: "INCLUDED" | "EXCLUDED" | null;
  settlementPaymentProgress: number;
  settlementPendingAmount: number;
  acceptedShortfallAmount: number;
  isShortfallAccepted: boolean;
  shortfallRemark: string | null;
  isOverpaid: boolean;
  overpaidAmount: number;
  salesInvoiceRequired: boolean;
  salesInvoiceAmount: number;
  salesInvoiceCumulativeAmount: number;
  contractCustomerName: string | null;
  contractReceivableAmount: number;
  contractPaidAmount: number;
  contractUnpaidAmount: number;
  contractPaymentStatus: ContractPaymentStatus;
  isSettlementMissing: boolean;
};

export type PaymentRecordListResult = {
  items: PaymentRecordListRow[];
  total: number;
  page: number;
  pageSize: number;
};

export type CreatePaymentRecordPayload = {
  settlementOrderId?: number | null;
  contractId?: number | null;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  paymentType?: PaymentRecordType;
  amount: number;
  accountName?: string | null;
  accountNo?: string | null;
  remark?: string | null;
  status?: PaymentRecordStatus;
};

export type UpdatePaymentRecordPayload = {
  paymentDate?: string;
  paymentMethod?: PaymentMethod;
  paymentType?: PaymentRecordType;
  amount?: number;
  accountName?: string | null;
  accountNo?: string | null;
  remark?: string | null;
  status?: PaymentRecordStatus;
};
