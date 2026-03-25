// src/types/settlement-order.ts

import type { MeasurementMode } from "@/lib/measurement-mode";

export type SettlementOrderStatus = "UNPAID" | "PAID" | "RELEASED";
export type SettlementPriceMode = "INCLUDED" | "EXCLUDED";

export type SettlementOrderListRow = {
  id: number;
  settlementNo: string;
  contractId: number | null;
  contractNo: string | null;
  deliveryOrderId: number;
  customerId: number | null;
  customerName: string | null;
  customerPhone: string | null;
  priceMode: SettlementPriceMode | null;
  taxRate: number | null;
  totalWeight: number | null;
  totalAmount: number | null;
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
  spec: string | null;
  quantityText: string | null;
  weight: number | null;
  contractPrice: number | null;
  finalPrice: number | null;
  priceDiff: number | null;
  priceMode: SettlementPriceMode | null;
  taxRate: number | null;
  amount: number | null;
  measurementMode: MeasurementMode | null;
  sortOrder: number;
  remark: string | null;
  createdAt: string;
  updatedAt: string;
};

export type SettlementOrderDetail = SettlementOrderListRow & {
  deliveryNo: string | null;
  items: SettlementOrderItemDetail[];
};

export type SettlementOrderListResult = {
  items: SettlementOrderListRow[];
  total: number;
  page: number;
  pageSize: number;
};

export type CreateSettlementOrderPayload = {
  deliveryOrderId: number;
};

export type UpdateSettlementOrderItemInput = {
  id: number;
};

export type UpdateSettlementOrderPayload = {
  status?: SettlementOrderStatus;
  remark?: string | null;
  items?: UpdateSettlementOrderItemInput[];
};
