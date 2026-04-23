// src/types/purchase-order.ts

import type { SettlementFeeType } from "@/types/settlement-order";

export type PurchaseOrderItemDetail = {
  id: number;
  purchaseOrderId: number;
  lineNo: number;
  sourceInventoryId: number | null;
  sourceHoldOrderId: number | null;
  sourceContractId: number | null;
  productName: string;
  productCategory: string | null;
  spec: string | null;
  thickness: string | null;
  width: number | null;
  length: number | null;
  quantity: number | null;
  settlementQuantity: number | null;
  unit: string | null;
  sourceQuantity?: number | null;
  sourceUnit?: string | null;
  weight: number | null;
  pieceCount: number | null;
  unitPrice: number | null;
  taxMode: string | null;
  amount: number | null;
  originalSpec: string | null;
  currentSpec: string | null;
  isConvertedFromInventory: boolean;
  conversionId: number | null;
  loadingPlace: string | null;
  remark: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

export type PurchaseOrderFeeType = SettlementFeeType;

export type PurchaseOrderFeeDetail = {
  id: number;
  purchaseOrderId: number;
  feeType: PurchaseOrderFeeType;
  amount: number | null;
  remark: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

export type PurchaseOrderPaymentAdjustmentDetail = {
  id: number;
  purchaseOrderId: number;
  acceptedShortfallAmount: number;
  remark: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type PurchaseOrderDetail = {
  id: number;
  userId: number;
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
  quantity: number;
  unit: string;
  realWeight: number | null;
  unitPrice: number | null;
  taxMode: string | null;
  taxRate: number | null;
  amountExclTax: number | null;
  taxAmount: number | null;
  amountInclTax: number | null;
  totalAmount: number | null;
  loadingPlace: string | null;
  remark: string | null;
  status: string;
  fees: PurchaseOrderFeeDetail[];
  paymentAdjustment: PurchaseOrderPaymentAdjustmentDetail | null;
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
  createdAt: string;
  updatedAt: string;
};

export type PurchaseOrderFeeInput = {
  id?: number;
  feeType: PurchaseOrderFeeType;
  amount?: number | null;
  remark?: string | null;
  sortOrder?: number | null;
};

export type PurchaseOrderPaymentAdjustmentInput = {
  acceptedShortfallAmount?: number | null;
  remark?: string | null;
  closedAt?: string | null;
};

export type PurchaseOrderItemUpdatePayload = {
  id?: number | null;
  lineNo?: number | null;
  sourceInventoryId?: number | null;
  sourceHoldOrderId?: number | null;
  sourceContractId?: number | null;
  productName?: string | null;
  productCategory?: string | null;
  spec?: string | null;
  thickness?: string | null;
  width?: number | null;
  length?: number | null;
  quantity?: number | null;
  settlementQuantity?: number | null;
  unit?: string | null;
  weight?: number | null;
  pieceCount?: number | null;
  unitPrice?: number | null;
  taxMode?: string | null;
  amount?: number | null;
  originalSpec?: string | null;
  currentSpec?: string | null;
  isConvertedFromInventory?: boolean | null;
  conversionId?: number | null;
  loadingPlace?: string | null;
  remark?: string | null;
  sortOrder?: number | null;
};

export type PurchaseOrderUpdatePayload = {
  supplierNameSnapshot?: string | null;
  quantity?: number | null;
  unit?: string | null;
  realWeight?: number | null;
  unitPrice?: number | null;
  taxMode?: string | null;
  taxRate?: number | null;
  amountExclTax?: number | null;
  taxAmount?: number | null;
  amountInclTax?: number | null;
  remark?: string | null;
  status?: string | null;
  items?: PurchaseOrderItemUpdatePayload[] | null;
  fees?: PurchaseOrderFeeInput[] | null;
  paymentAdjustment?: PurchaseOrderPaymentAdjustmentInput | null;
};
