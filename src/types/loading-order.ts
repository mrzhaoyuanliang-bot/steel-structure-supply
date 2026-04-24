// src/types/loading-order.ts

import type { MeasurementMode } from "@/lib/measurement-mode";

export type LoadingOrderItemQuantityInput = {
  id: number;
  quantityTon?: number | null;
  quantityCase?: number | null;
  quantityPiece?: number | null;
  packCountPerUnit?: string | null;
  lineWeightTon?: number | null;
};

export type LoadingOrderUpdatePayload = {
  companyName?: string | null;
  pickupPerson?: string | null;
  truckPlate?: string | null;
  remark?: string | null;
  items?: LoadingOrderItemQuantityInput[];
};

export const NEED_SUPPLEMENT_HOLD_CODE = "NEED_SUPPLEMENT_HOLD";

export type LoadingOrderSupplementHoldData = {
  loadingOrderId: number;
  holdOrderId: number | null;
  contractOrderId: number | null;
  itemId: number;
  itemKey: string;
  productNameSnapshot: string;
  specSnapshot: string | null;
  warehouseSnapshot: string | null;
  reservedTon: number | null;
  actualTon: number | null;
  diffTon: number | null;
  reservedCase: number | null;
  actualCase: number | null;
  diffCase: number | null;
  reservedPiece: number | null;
  actualPiece: number | null;
  diffPiece: number | null;
};

export type LoadingOrderItemDetail = {
  id: number;
  loadingOrderId: number;
  productId: number | null;
  key: string;
  sourceInventoryId: number | null;
  sourceContractId: number | null;
  sourceContractNoSnapshot: string | null;
  sourceBuyerNameSnapshot: string | null;
  sourceSupplierNameSnapshot: string | null;
  holdOrderItemId: number | null;
  sourceItemKey: string | null;
  productNameSnapshot: string;
  productType: string | null;
  measurementMode: MeasurementMode | null;
  specSnapshot: string | null;
  warehouseSnapshot: string | null;
  packCountPerUnit: string | null;
  quantityTon: number | null;
  quantityCase: number | null;
  quantityPiece: number | null;
  reservedQuantityTon: number | null;
  reservedQuantityCase: number | null;
  reservedQuantityPiece: number | null;
  weightPerPieceKg: number | null;
  lineWeightKg: number | null;
  lineWeightTon: number | null;
  generatedPurchaseOrderId: number | null;
  createdAt: string;
  updatedAt: string;
};

export type LoadingOrderListRow = {
  id: number;
  userId: number;
  holdOrderId: number | null;
  listId: number | null;
  listNameSnapshot: string | null;
  contractOrderId: number | null;
  contractNoSnapshot: string | null;
  buyerNameSnapshot: string | null;
  factoryName: string;
  companyName: string | null;
  pickupPerson: string | null;
  truckPlate: string | null;
  itemCount: number;
  totalWeightKg: number | null;
  totalWeightTon: number | null;
  isDelivered: boolean;
  deliveryOrderId: number | null;
  remark: string | null;
  createdAt: string;
  updatedAt: string;
};

export type LoadingOrderDetail = LoadingOrderListRow & {
  items: LoadingOrderItemDetail[];
};
