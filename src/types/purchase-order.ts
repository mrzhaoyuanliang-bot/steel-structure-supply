// src/types/purchase-order.ts

export type PurchaseOrderDetail = {
  id: number;
  userId: number;
  contractId: number | null;
  holdOrderId: number | null;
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
  taxRate: number | null;
  amountExclTax: number | null;
  taxAmount: number | null;
  amountInclTax: number | null;
  totalAmount: number | null;
  status: string;
  createdAt: string;
  updatedAt: string;
};

export type PurchaseOrderUpdatePayload = {
  supplierNameSnapshot?: string | null;
  quantity?: number | null;
  unit?: string | null;
  realWeight?: number | null;
  unitPrice?: number | null;
  taxRate?: number | null;
  amountExclTax?: number | null;
  taxAmount?: number | null;
  amountInclTax?: number | null;
  status?: string | null;
};
