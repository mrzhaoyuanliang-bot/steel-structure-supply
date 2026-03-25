// src/types/contract.ts

export type ContractStatus = "DRAFT" | "CONFIRMED";
export type ContractPriceMode = "INCLUDED" | "EXCLUDED";
export type ContractSourceType = "FAVORITE_LIST" | "MANUAL" | "MIXED";
export type ContractItemSourceType = "FAVORITE_LIST" | "MANUAL";

export type ContractListRow = {
  id: number;
  contractNo: string;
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
