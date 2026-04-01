// src/types/purchase-order.ts

export type PurchaseOrderDetail = {
  id: number;
  userId: number;
  contractId: number | null;
  holdOrderId: number | null;
  inventoryId: number | null;
  contractNoSnapshot: string | null;
  buyerNameSnapshot: string | null;
  productName: string;
  spec: string | null;
  quantity: number;
  unit: string;
  supplier: string | null;
  unitPrice: number | null;
  totalAmount: number | null;
  status: string;
  createdAt: string;
  updatedAt: string;
};
