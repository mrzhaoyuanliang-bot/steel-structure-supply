// src/types/delivery-order.ts

import type { MeasurementMode } from "@/lib/measurement-mode";

export type DeliveryOrderStatus = "draft" | "confirmed" | "shipped";

export type DeliveryOrderCreateItemInput = {
  sourceLoadingOrderItemId?: number | null;
  productId?: number | null;
  sourceContractId?: number | null;
  sourceContractNoSnapshot?: string | null;
  sourceBuyerNameSnapshot?: string | null;
  key: string;
  productNameSnapshot: string;
  specSnapshot?: string | null;
  warehouseSnapshot?: string | null;
  productType?: string | null;
  measurementMode?: MeasurementMode | null;
  packCountPerUnit?: string | null;
  quantityTon?: number | null;
  quantityCase?: number | null;
  quantityPiece?: number | null;
  weightPerPieceKg?: number | null;
  lineWeightTon?: number | null;
  lineWeightKg?: number | null;
  remark?: string | null;
};

export type DeliveryOrderCreatePayload = {
  contractId?: number | null;
  holdOrderId?: number | null;
  loadingOrderIds?: number[];
  customerId?: number | null;
  contractNoSnapshot?: string | null;
  buyerNameSnapshot?: string | null;
  customerNameSnapshot?: string | null;
  consigneeName: string;
  consigneePhone: string;
  consigneeAddress?: string | null;
  driverName?: string | null;
  driverPhone: string;
  truckPlate: string;
  deliveryDate?: string | null;
  remark?: string | null;
  items: DeliveryOrderCreateItemInput[];
};

export type DeliveryOrderUpdateItemInput = {
  id: number;
  productNameSnapshot?: string;
  specSnapshot?: string | null;
  packCountPerUnit?: string | null;
  quantityTon?: number | null;
  quantityCase?: number | null;
  quantityPiece?: number | null;
  lineWeightTon?: number | null;
  lineWeightKg?: number | null;
  remark?: string | null;
  sortOrder?: number | null;
};

export type DeliveryOrderUpdatePayload = {
  customerId?: number | null;
  customerNameSnapshot?: string | null;
  consigneeName?: string;
  consigneePhone?: string;
  consigneeAddress?: string | null;
  driverName?: string | null;
  driverPhone?: string;
  truckPlate?: string;
  deliveryDate?: string | null;
  status?: DeliveryOrderStatus;
  remark?: string | null;
  items?: DeliveryOrderUpdateItemInput[];
};

export type DeliveryOrderListRow = {
  id: number;
  deliveryNo: string;
  contractOrderId: number | null;
  contractNoSnapshot: string | null;
  buyerNameSnapshot: string | null;
  holdOrderId: number | null;
  customerId: number | null;
  customerNameSnapshot: string | null;
  shipperName: string;
  consigneeName: string;
  consigneePhone: string;
  driverName: string | null;
  driverPhone: string;
  truckPlate: string;
  deliveryDate: string;
  status: DeliveryOrderStatus;
  itemCount: number;
  totalQuantityTon: number | null;
  totalQuantityCase: number | null;
  totalQuantityPiece: number | null;
  totalWeightKg: number | null;
  totalWeightTon: number | null;
  remark: string | null;
  createdAt: string;
  updatedAt: string;
};

export type DeliveryOrderLoadingOrderRef = {
  id: number;
  deliveryOrderId: number;
  loadingOrderId: number;
  loadingOrderNoSnapshot: string | null;
  createdAt: string;
};

export type DeliveryOrderItemDetail = {
  id: number;
  deliveryOrderId: number;
  sourceLoadingOrderItemId: number | null;
  productId: number | null;
  sourceContractId: number | null;
  sourceContractNoSnapshot: string | null;
  key: string;
  productNameSnapshot: string;
  productType: string | null;
  measurementMode: MeasurementMode | null;
  specSnapshot: string | null;
  warehouseSnapshot: string | null;
  packCountPerUnit: string | null;
  quantityTon: number | null;
  quantityCase: number | null;
  quantityPiece: number | null;
  weightPerPieceKg: number | null;
  lineWeightKg: number | null;
  lineWeightTon: number | null;
  sortOrder: number;
  remark: string | null;
  createdAt: string;
  updatedAt: string;
};

export type DeliveryOrderDetail = DeliveryOrderListRow & {
  consigneeAddress: string | null;
  loadingOrders: DeliveryOrderLoadingOrderRef[];
  items: DeliveryOrderItemDetail[];
};

export type DeliveryTransportProfile = {
  truckPlate: string | null;
  driverPhone: string | null;
  driverName: string | null;
  updatedAt: string;
};

export type DeliveryOrderListResult = {
  items: DeliveryOrderListRow[];
  total: number;
  page: number;
  pageSize: number;
};
