// src/types/loading-order.ts

import type { MeasurementMode } from "@/lib/measurement-mode";

export type LoadingOrderItemQuantityInput = {
  key: string;
  quantityTon?: number | null;
  quantityCase?: number | null;
  quantityPiece?: number | null;
};

export type LoadingOrderUpdatePayload = {
  companyName?: string | null;
  pickupPerson?: string | null;
  truckPlate?: string | null;
  remark?: string | null;
  items?: LoadingOrderItemQuantityInput[];
};

export type LoadingOrderItemDetail = {
  id: number;
  loadingOrderId: number;
  productId: number | null;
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
  remark: string | null;
  createdAt: string;
  updatedAt: string;
};

export type LoadingOrderDetail = LoadingOrderListRow & {
  items: LoadingOrderItemDetail[];
};
