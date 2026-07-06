import type { HoldOrderDetail, HoldOrderItemDetail, HoldOrderListRow } from "@/types/hold-order";
import type {
  InventoryConversionRow,
  InventoryDetail,
  InventoryLoadingOrderRef,
  InventoryRow,
} from "@/types/inventory";
import type {
  LoadingOrderDetail,
  LoadingOrderItemDetail,
  LoadingOrderListRow,
} from "@/types/loading-order";

function decimal(value: number | null | undefined, digits: number) {
  if (value == null || !Number.isFinite(Number(value))) return null;
  return Number(value).toFixed(digits);
}

function serializeHoldOrderBase(row: HoldOrderListRow) {
  return {
    id: row.id,
    ownerWebsiteUserId: row.userId,
    listId: row.listId,
    listNameSnapshot: row.listNameSnapshot,
    contractOrderId: row.contractOrderId,
    contractNoSnapshot: row.contractNoSnapshot,
    buyerNameSnapshot: row.buyerNameSnapshot,
    supplierNameSnapshot: row.supplierNameSnapshot,
    factoryName: row.factoryName,
    status: row.status,
    itemCount: row.itemCount,
    remark: row.remark,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function serializeHoldOrderItem(item: HoldOrderItemDetail) {
  return {
    id: item.id,
    holdOrderId: item.holdOrderId,
    productId: item.productId,
    key: item.key,
    productNameSnapshot: item.productNameSnapshot,
    productCategorySnapshot: item.productCategorySnapshot,
    originalSpecSnapshot: item.originalSpecSnapshot,
    specSnapshot: item.specSnapshot,
    thicknessSnapshot: item.thicknessSnapshot,
    warehouseSnapshot: item.warehouseSnapshot,
    packCountPerUnit: item.packCountPerUnit,
    quantityTon: decimal(item.quantityTon, 3),
    quantityCase: decimal(item.quantityCase, 3),
    quantityPiece: item.quantityPiece,
    unitPriceWithTax: decimal(item.unitPriceWithTax, 2),
    unitPriceWithoutTax: decimal(item.unitPriceWithoutTax, 2),
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

export function serializeInternalHoldOrderListItem(row: HoldOrderListRow) {
  return serializeHoldOrderBase(row);
}

export function serializeInternalHoldOrderDetail(order: HoldOrderDetail) {
  return {
    ...serializeHoldOrderBase(order),
    items: order.items.map(serializeHoldOrderItem),
  };
}

function serializeInventoryBase(row: InventoryRow) {
  return {
    id: row.id,
    inventoryBatchNo: row.inventoryBatchNo,
    ownerWebsiteUserId: row.userId,
    contractId: row.contractId,
    holdOrderId: row.holdOrderId,
    holdOrderItemId: row.holdOrderItemId,
    sourceType: row.sourceType,
    sourceId: row.sourceId,
    sourceItemKey: row.sourceItemKey,
    productName: row.productName,
    productCategory: row.productCategory,
    originalSpec: row.originalSpec,
    currentSpec: row.currentSpec,
    thickness: row.thickness,
    sourceQuantity: decimal(row.sourceQuantity, 3),
    availableQuantity: decimal(row.availableQuantity, 3),
    quantity: decimal(row.quantity, 3),
    unit: row.unit,
    weight: decimal(row.weight, 3),
    pieceCount: row.pieceCount,
    isConverted: row.isConverted,
    contractNoSnapshot: row.contractNoSnapshot,
    buyerNameSnapshot: row.buyerNameSnapshot,
    purchaseOrderId: row.purchaseOrderId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function serializeInventoryConversion(row: InventoryConversionRow) {
  return {
    id: row.id,
    fromInventoryId: row.fromInventoryId,
    toInventoryId: row.toInventoryId,
    sourceSpec: row.sourceSpec,
    targetSpec: row.targetSpec,
    convertQuantity: decimal(row.convertQuantity, 3),
    lossQuantity: decimal(row.lossQuantity, 3),
    createdAt: row.createdAt,
  };
}

function serializeInventoryLoadingOrderRef(row: InventoryLoadingOrderRef) {
  return {
    id: row.id,
    contractNoSnapshot: row.contractNoSnapshot,
    factoryName: row.factoryName,
    itemCount: row.itemCount,
    totalWeightTon: decimal(row.totalWeightTon, 3),
    isDelivered: row.isDelivered,
    deliveryOrderId: row.deliveryOrderId,
    createdAt: row.createdAt,
  };
}

export function serializeInternalInventoryListItem(row: InventoryRow) {
  return serializeInventoryBase(row);
}

export function serializeInternalInventoryDetail(inventory: InventoryDetail) {
  return {
    ...serializeInventoryBase(inventory),
    holdFactoryName: inventory.holdFactoryName,
    supplierNameSnapshot: inventory.supplierNameSnapshot,
    conversionsFrom: inventory.conversionsFrom.map(serializeInventoryConversion),
    conversionsTo: inventory.conversionsTo.map(serializeInventoryConversion),
    loadingOrders: inventory.loadingOrders.map(serializeInventoryLoadingOrderRef),
  };
}

function serializeLoadingOrderBase(row: LoadingOrderListRow) {
  return {
    id: row.id,
    ownerWebsiteUserId: row.userId,
    holdOrderId: row.holdOrderId,
    listId: row.listId,
    listNameSnapshot: row.listNameSnapshot,
    contractOrderId: row.contractOrderId,
    contractNoSnapshot: row.contractNoSnapshot,
    buyerNameSnapshot: row.buyerNameSnapshot,
    factoryName: row.factoryName,
    companyName: row.companyName,
    pickupPerson: row.pickupPerson,
    truckPlate: row.truckPlate,
    itemCount: row.itemCount,
    totalWeightKg: decimal(row.totalWeightKg, 3),
    totalWeightTon: decimal(row.totalWeightTon, 3),
    isDelivered: row.isDelivered,
    deliveryOrderId: row.deliveryOrderId,
    remark: row.remark,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function serializeLoadingOrderItem(item: LoadingOrderItemDetail) {
  return {
    id: item.id,
    loadingOrderId: item.loadingOrderId,
    productId: item.productId,
    key: item.key,
    sourceInventoryId: item.sourceInventoryId,
    sourceContractId: item.sourceContractId,
    sourceContractNoSnapshot: item.sourceContractNoSnapshot,
    sourceBuyerNameSnapshot: item.sourceBuyerNameSnapshot,
    sourceSupplierNameSnapshot: item.sourceSupplierNameSnapshot,
    holdOrderItemId: item.holdOrderItemId,
    sourceItemKey: item.sourceItemKey,
    productNameSnapshot: item.productNameSnapshot,
    productType: item.productType,
    measurementMode: item.measurementMode,
    specSnapshot: item.specSnapshot,
    warehouseSnapshot: item.warehouseSnapshot,
    packCountPerUnit: item.packCountPerUnit,
    quantityTon: decimal(item.quantityTon, 3),
    quantityCase: decimal(item.quantityCase, 3),
    quantityPiece: item.quantityPiece,
    reservedQuantityTon: decimal(item.reservedQuantityTon, 3),
    reservedQuantityCase: decimal(item.reservedQuantityCase, 3),
    reservedQuantityPiece: item.reservedQuantityPiece,
    weightPerPieceKg: decimal(item.weightPerPieceKg, 3),
    lineWeightKg: decimal(item.lineWeightKg, 3),
    lineWeightTon: decimal(item.lineWeightTon, 3),
    generatedPurchaseOrderId: item.generatedPurchaseOrderId,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

export function serializeInternalLoadingOrderListItem(row: LoadingOrderListRow) {
  return serializeLoadingOrderBase(row);
}

export function serializeInternalLoadingOrderDetail(order: LoadingOrderDetail) {
  return {
    ...serializeLoadingOrderBase(order),
    items: order.items.map(serializeLoadingOrderItem),
  };
}
