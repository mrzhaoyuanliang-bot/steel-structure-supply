import type { PaymentMethod, PaymentRecordStatus } from "@/types/payment-record";

export type PurchasePaymentRecordListRow = {
  id: number;
  paymentNo: string;
  purchaseOrderId: number;
  purchaseNo: string | null;
  contractId: number | null;
  contractNo: string | null;
  supplierName: string | null;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  amount: number;
  accountName: string | null;
  accountNo: string | null;
  remark: string | null;
  status: PaymentRecordStatus;
  createdAt: string;
  updatedAt: string;
};

export type PurchasePaymentRecordDetail = PurchasePaymentRecordListRow & {
  payableCargoAmount: number;
  payableFeeAmount: number;
  payableTotalAmount: number;
  paidAmount: number;
  effectivePaidAmount: number;
  pendingAmount: number;
  unpaidAmount: number;
  paymentProgress: number;
  paymentStatus: "UNPAID" | "PARTIAL" | "PAID";
  acceptedShortfallAmount: number;
  shortfallRemark: string | null;
  shortfallClosedAt: string | null;
  isOverpaid: boolean;
  overpaidAmount: number;
  taxMode: string | null;
  isPurchaseOrderMissing: boolean;
};

export type CreatePurchasePaymentRecordPayload = {
  purchaseOrderId: number;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  amount: number;
  accountName?: string | null;
  accountNo?: string | null;
  remark?: string | null;
  status?: PaymentRecordStatus;
};

export type UpdatePurchasePaymentRecordPayload = {
  paymentDate?: string;
  paymentMethod?: PaymentMethod;
  amount?: number;
  accountName?: string | null;
  accountNo?: string | null;
  remark?: string | null;
  status?: PaymentRecordStatus;
};
