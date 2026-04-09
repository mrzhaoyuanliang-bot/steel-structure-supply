// src/types/hold-order.ts

export type HoldOrderStatus = "ACTIVE" | "VOID";

export type HoldOrderItemQuantityInput = {
  key: string;
  quantityTon?: number | null;
  quantityCase?: number | null;
  quantityPiece?: number | null;
};

export type HoldOrderCreatePayload = {
  listId?: number | null;
  contractOrderId: number;
  sourceHoldOrderId?: number | null;
  isSupplement?: boolean;
  factoryName: string;
  supplierNameSnapshot?: string | null;
  remark?: string | null;
  items: Array<
    HoldOrderItemQuantityInput & {
      productId?: number | null;
      productNameSnapshot?: string | null;
      productCategorySnapshot?: string | null;
      originalSpecSnapshot?: string | null;
      specSnapshot?: string | null;
      thicknessSnapshot?: string | null;
      warehouseSnapshot?: string | null;
      packCountPerUnit?: string | null;
      unitPriceWithTax?: number | null;
      unitPriceWithoutTax?: number | null;
    }
  >;
};

export type HoldOrderUpdatePayload = {
  contractOrderId?: number | null;
  factoryName?: string;
  supplierNameSnapshot?: string | null;
  remark?: string | null;
  items?: Array<
    HoldOrderItemQuantityInput & {
      id?: number | null;
      productId?: number | null;
      productNameSnapshot?: string | null;
      productCategorySnapshot?: string | null;
      originalSpecSnapshot?: string | null;
      specSnapshot?: string | null;
      thicknessSnapshot?: string | null;
      warehouseSnapshot?: string | null;
      packCountPerUnit?: string | null;
    }
  >;
};

export type HoldOrderListRow = {
  id: number;
  userId: number;
  listId: number | null;
  listNameSnapshot: string | null;
  contractOrderId: number | null;
  contractNoSnapshot: string | null;
  buyerNameSnapshot: string | null;
  supplierNameSnapshot: string | null;
  factoryName: string;
  status: HoldOrderStatus;
  itemCount: number;
  remark: string | null;
  createdAt: string;
  updatedAt: string;
};

export type HoldOrderItemDetail = {
  id: number;
  holdOrderId: number;
  productId: number | null;
  key: string;
  productNameSnapshot: string;
  productCategorySnapshot: string | null;
  originalSpecSnapshot: string | null;
  specSnapshot: string | null;
  thicknessSnapshot: string | null;
  warehouseSnapshot: string | null;
  packCountPerUnit: string | null;
  quantityTon: number | null;
  quantityCase: number | null;
  quantityPiece: number | null;
  unitPriceWithTax: number | null;
  unitPriceWithoutTax: number | null;
  createdAt: string;
  updatedAt: string;
};

export type HoldOrderDetail = HoldOrderListRow & {
  items: HoldOrderItemDetail[];
};
