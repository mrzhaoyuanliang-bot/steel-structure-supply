// src/types/inventory.ts

export type InventoryRow = {
  id: number;
  userId: number;
  contractId: number | null;
  holdOrderId: number | null;
  sourceType: string;
  sourceId: number | null;
  productName: string;
  productCategory: string | null;
  originalSpec: string | null;
  currentSpec: string | null;
  thickness: string | null;
  quantity: number;
  unit: string;
  weight: number | null;
  pieceCount: number | null;
  isConverted: boolean;
  createdAt: string;
  updatedAt: string;
  purchaseOrderId?: number | null;
};

export type InventoryConversionRow = {
  id: number;
  fromInventoryId: number;
  toInventoryId: number;
  sourceSpec: string | null;
  targetSpec: string | null;
  convertQuantity: number;
  lossQuantity: number;
  createdAt: string;
};

export type InventoryDetail = InventoryRow & {
  contractNoSnapshot: string | null;
  buyerNameSnapshot: string | null;
  holdFactoryName: string | null;
  supplierNameSnapshot: string | null;
  conversionsFrom: InventoryConversionRow[];
  conversionsTo: InventoryConversionRow[];
  purchaseOrderId: number | null;
};

export type InventoryConvertPayload = {
  inventoryId: number;
  targetSpec: string;
  convertQuantity: number;
  lossQuantity?: number | null;
};

export type InventoryUpdatePayload = {
  currentSpec?: string | null;
  quantity?: number | null;
};
