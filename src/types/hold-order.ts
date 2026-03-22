// src/types/hold-order.ts

export type HoldOrderItemQuantityInput = {
  key: string;
  quantityTon?: number | null;
  quantityMeter?: number | null;
  quantityPiece?: number | null;
};

export type HoldOrderCreatePayload = {
  listId: number;
  factoryName: string;
  remark?: string | null;
  items: Array<
    HoldOrderItemQuantityInput & {
      productNameSnapshot?: string | null;
      specSnapshot?: string | null;
      warehouseSnapshot?: string | null;
      packCountPerUnit?: string | null;
      unitPriceWithTax?: number | null;
      unitPriceWithoutTax?: number | null;
    }
  >;
};

export type HoldOrderUpdatePayload = {
  factoryName?: string;
  remark?: string | null;
  items?: HoldOrderItemQuantityInput[];
};

export type HoldOrderListRow = {
  id: number;
  userId: number;
  listId: number | null;
  listNameSnapshot: string | null;
  factoryName: string;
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
  specSnapshot: string | null;
  warehouseSnapshot: string | null;
  packCountPerUnit: string | null;
  quantityTon: number | null;
  quantityMeter: number | null;
  quantityPiece: number | null;
  unitPriceWithTax: number | null;
  unitPriceWithoutTax: number | null;
  createdAt: string;
  updatedAt: string;
};

export type HoldOrderDetail = HoldOrderListRow & {
  items: HoldOrderItemDetail[];
};
