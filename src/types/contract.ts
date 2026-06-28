// src/types/contract.ts

export type ContractStatus = "DRAFT" | "CONFIRMED";
export type ContractCloseType = "NORMAL" | "TOLERANCE" | "MANUAL_SHORT_CLOSE";
export type ContractPriceMode = "INCLUDED" | "EXCLUDED";
export type ContractSourceType = "FAVORITE_LIST" | "MANUAL" | "MIXED";
export type ContractItemSourceType = "FAVORITE_LIST" | "MANUAL";
export type ContractPaymentStatus = "UNPAID" | "DEPOSIT_RECEIVED" | "PARTIAL" | "PAID";

export type ContractListRow = {
  id: number;
  contractNo: string;
  version: number;
  managementCustomerId: string | null;
  sourceType: ContractSourceType | null;
  sourceFavoriteListId: number | null;
  customerName: string | null;
  customerPhone: string | null;
  signDate: string | null;
  signPlace: string | null;
  deliveryPlace: string | null;
  sellerName: string | null;
  buyerName: string | null;
  contactPerson: string | null;
  contactPhone: string | null;
  priceMode: ContractPriceMode | null;
  taxRate: number | null;
  paymentMode: string | null;
  isPriceLocked: boolean;
  status: ContractStatus;
  totalWeight: number | null;
  totalAmount: number | null;
  remark: string | null;
  termsExtra: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ContractItemDetail = {
  id: number;
  contractOrderId: number;
  sourceType: ContractItemSourceType | null;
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
  createdAt: string;
  updatedAt: string;
};

export type ContractDetail = ContractListRow & {
  listNameSnapshot: string | null;
  items: ContractItemDetail[];
  closure: ContractClosureDetail | null;
  closeCheck: ContractCloseCheck | null;
  paymentSummary: ContractPaymentSummary;
  cancelCheck: ContractCancelCheck;
};

export type ContractClosureDetail = {
  id: number;
  contractOrderId: number;
  closeType: ContractCloseType;
  contractWeightTon: number | null;
  fulfilledWeightTon: number | null;
  diffWeightTon: number | null;
  toleranceWeightTon: number | null;
  salesUnpaidAmount: number;
  purchaseUnpaidAmount: number;
  remark: string | null;
  closedAt: string;
  createdAt: string;
  updatedAt: string;
};

export type ContractCloseCheck = {
  contractWeightTon: number | null;
  deliveredWeightTon: number;
  settledWeightTon: number;
  fulfilledWeightTon: number;
  diffWeightTon: number | null;
  toleranceWeightTon: number | null;
  deliveryCount: number;
  settlementCount: number;
  salesUnpaidAmount: number;
  purchaseUnpaidAmount: number;
  amountTolerance: number;
  weightWithinTolerance: boolean;
  allDeliveriesSettled: boolean;
  salesSettled: boolean;
  purchaseSettled: boolean;
  canNormalClose: boolean;
  canManualClose: boolean;
  blockingReasons: string[];
};

export type ContractPaymentSummary = {
  receivableAmount: number;
  paidAmount: number;
  unpaidAmount: number;
  postedPaymentCount: number;
  postedDepositAmount: number;
  paymentStatus: ContractPaymentStatus;
};

export type ContractCancelCheck = {
  canCancel: boolean;
  blockingReasons: string[];
};

export type ContractListResult = {
  items: ContractListRow[];
  total: number;
  page: number;
  pageSize: number;
};

export type ContractItemInput = {
  id?: number;
  sourceType?: ContractItemSourceType | null;
  sourceFavoriteItemId?: number | null;
  productId?: number | null;
  key?: string | null;
  productName: string;
  spec?: string | null;
  thickness?: string | null;
  specDisplay?: string | null;
  quantityText?: string | null;
  quantityPiece?: number | null;
  weight?: number | null;
  mappedPrice?: number | null;
  contractPrice?: number | null;
  remark?: string | null;
  sortOrder?: number | null;
};

export type CreateContractPayload = {
  sourceType?: ContractSourceType | null;
  sourceFavoriteListId?: number | null;
  customerName?: string | null;
  customerPhone?: string | null;
  signDate?: string | null;
  signPlace?: string | null;
  deliveryPlace?: string | null;
  sellerName?: string | null;
  buyerName?: string | null;
  contactPerson?: string | null;
  contactPhone?: string | null;
  priceMode?: ContractPriceMode | null;
  taxRate?: number | null;
  paymentMode?: string | null;
  isPriceLocked?: boolean;
  status?: ContractStatus;
  remark?: string | null;
  termsExtra?: string | null;
  listNameSnapshot?: string | null;
  items: ContractItemInput[];
};

export type UpdateContractPayload = Omit<CreateContractPayload, "items"> & {
  items?: ContractItemInput[];
};
