// src/lib/hold-orders.ts

import { getContractDetailById } from "@/lib/contracts";
import { prisma } from "@/lib/prisma";
import { findFavoriteListById, listFavoriteListItems } from "@/lib/favorite-lists";
import type {
  HoldOrderCreatePayload,
  HoldOrderDetail,
  HoldOrderItemDetail,
  HoldOrderListRow,
  HoldOrderUpdatePayload,
} from "@/types/hold-order";

type SqlDateValue = Date | string;
type SqlExecutor = {
  $queryRawUnsafe: (query: string, ...values: unknown[]) => Promise<unknown>;
  $executeRawUnsafe?: (query: string, ...values: unknown[]) => Promise<unknown>;
};

type HoldOrderSqlRow = {
  id: number;
  userId: number;
  listId: number | null;
  listNameSnapshot: string | null;
  contractOrderId: number | null;
  contractNoSnapshot: string | null;
  buyerNameSnapshot: string | null;
  supplierNameSnapshot: string | null;
  factoryName: string;
  itemCount: number;
  remark: string | null;
  createdAt: SqlDateValue;
  updatedAt: SqlDateValue;
};

type ContractMatchRow = {
  id: number;
  contractNo: string;
  buyerName: string | null;
  sourceFavoriteListId: number | null;
  status: string;
};

type HoldOrderItemSqlRow = {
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
  quantityTon: string | number | null;
  quantityCase: string | number | null;
  quantityPiece: number | null;
  unitPriceWithTax: string | number | null;
  unitPriceWithoutTax: string | number | null;
  createdAt: SqlDateValue;
  updatedAt: SqlDateValue;
};

function toIsoString(value: SqlDateValue) {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
}

function toNullableString(value: unknown) {
  const text = String(value ?? "").trim();
  return text || null;
}

function toNullableNumber(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function toNullableInt(value: unknown) {
  const num = toNullableNumber(value);
  if (num == null) return null;
  const intValue = Math.round(num);
  return intValue > 0 ? intValue : null;
}

function normalizePositiveNumber(value: unknown) {
  const num = toNullableNumber(value);
  return num != null && num > 0 ? num : null;
}

function parseContractItemQuantity(input: { quantityText?: string | null; weight?: number | null }) {
  const weight = normalizePositiveNumber(input.weight);
  if (weight != null) {
    return { quantityTon: weight, quantityCase: null, quantityPiece: null };
  }

  const text = String(input.quantityText || "").trim();
  const caseMatch = text.match(/([\d.]+)\s*件/);
  if (caseMatch) {
    return {
      quantityTon: null,
      quantityCase: normalizePositiveNumber(caseMatch[1]),
      quantityPiece: null,
    };
  }

  const pieceMatch = text.match(/([\d.]+)\s*支/);
  if (pieceMatch) {
    return {
      quantityTon: null,
      quantityCase: null,
      quantityPiece: toNullableInt(pieceMatch[1]),
    };
  }

  return { quantityTon: null, quantityCase: null, quantityPiece: null };
}

function translateHoldOrderDeleteError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error || "");
  if (
    message.includes("delivery_order_loading_orders") ||
    message.includes("fk_delivery_loading_loading_order") ||
    message.includes("Cannot delete or update a parent row")
  ) {
    return "该留货清单下的装车单已被发货单引用，请先删除相关发货单后再删除留货清单";
  }
  return null;
}

let holdOrderSupplierColumnExistsCache: boolean | null = null;

async function hasHoldOrderSupplierColumn(executor: SqlExecutor = prisma) {
  if (holdOrderSupplierColumnExistsCache != null) {
    return holdOrderSupplierColumnExistsCache;
  }

  try {
    const rows = (await executor.$queryRawUnsafe(
      `SHOW COLUMNS FROM hold_orders LIKE 'supplier_name_snapshot'`
    )) as Array<{ Field?: string }>;
    holdOrderSupplierColumnExistsCache = rows.length > 0;
  } catch {
    holdOrderSupplierColumnExistsCache = false;
  }

  return holdOrderSupplierColumnExistsCache;
}

function mapOrderRow(row: HoldOrderSqlRow): HoldOrderListRow {
  return {
    id: Number(row.id),
    userId: Number(row.userId),
    listId: row.listId == null ? null : Number(row.listId),
    listNameSnapshot: toNullableString(row.listNameSnapshot),
    contractOrderId: row.contractOrderId == null ? null : Number(row.contractOrderId),
    contractNoSnapshot: toNullableString(row.contractNoSnapshot),
    buyerNameSnapshot: toNullableString(row.buyerNameSnapshot),
    supplierNameSnapshot: toNullableString(row.supplierNameSnapshot),
    factoryName: String(row.factoryName || "").trim(),
    itemCount: Number(row.itemCount || 0),
    remark: toNullableString(row.remark),
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  };
}

function mapOrderItemRow(row: HoldOrderItemSqlRow): HoldOrderItemDetail {
  return {
    id: Number(row.id),
    holdOrderId: Number(row.holdOrderId),
    productId: row.productId == null ? null : Number(row.productId),
    key: String(row.key || "").trim(),
    productNameSnapshot: String(row.productNameSnapshot || "").trim(),
    productCategorySnapshot: toNullableString(row.productCategorySnapshot),
    originalSpecSnapshot: toNullableString(row.originalSpecSnapshot),
    specSnapshot: toNullableString(row.specSnapshot),
    thicknessSnapshot: toNullableString(row.thicknessSnapshot),
    warehouseSnapshot: toNullableString(row.warehouseSnapshot),
    packCountPerUnit: toNullableString(row.packCountPerUnit),
    quantityTon: normalizePositiveNumber(row.quantityTon),
    quantityCase: normalizePositiveNumber(row.quantityCase),
    quantityPiece: toNullableInt(row.quantityPiece),
    unitPriceWithTax: toNullableNumber(row.unitPriceWithTax),
    unitPriceWithoutTax: toNullableNumber(row.unitPriceWithoutTax),
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  };
}

function normalizeCreateItems(items: HoldOrderCreatePayload["items"]) {
  return items
    .map((item) => ({
      key: String(item.key || "").trim(),
      productId: toNullableInt(item.productId),
      productNameSnapshot: toNullableString(item.productNameSnapshot),
      productCategorySnapshot: toNullableString(item.productCategorySnapshot),
      originalSpecSnapshot: toNullableString(item.originalSpecSnapshot),
      specSnapshot: toNullableString(item.specSnapshot),
      thicknessSnapshot: toNullableString(item.thicknessSnapshot),
      warehouseSnapshot: toNullableString(item.warehouseSnapshot),
      packCountPerUnit: toNullableString(item.packCountPerUnit),
      quantityTon: normalizePositiveNumber(item.quantityTon),
      quantityCase: normalizePositiveNumber(item.quantityCase),
      quantityPiece: toNullableInt(item.quantityPiece),
      unitPriceWithTax: toNullableNumber(item.unitPriceWithTax),
      unitPriceWithoutTax: toNullableNumber(item.unitPriceWithoutTax),
    }))
    .filter(
      (item) =>
        item.key &&
        (item.quantityTon != null || item.quantityCase != null || item.quantityPiece != null)
    );
}

function normalizeUpdateItems(items: NonNullable<HoldOrderUpdatePayload["items"]>) {
  return items
    .map((item) => ({
      key: String(item.key || "").trim(),
      specSnapshot: toNullableString(item.specSnapshot),
      quantityTon: normalizePositiveNumber(item.quantityTon),
      quantityCase: normalizePositiveNumber(item.quantityCase),
      quantityPiece: toNullableInt(item.quantityPiece),
    }))
    .filter(
      (item) =>
        item.key &&
        (item.quantityTon != null || item.quantityCase != null || item.quantityPiece != null)
    );
}

async function getContractMatchById(userId: number, contractOrderId: number) {
  const rows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        id,
        contract_no AS contractNo,
        buyer_name AS buyerName,
        source_favorite_list_id AS sourceFavoriteListId,
        status
      FROM contract_orders
      WHERE id = ?
        AND user_id = ?
      LIMIT 1
    `,
    contractOrderId,
    userId
  )) as ContractMatchRow[];

  return rows[0] || null;
}

export async function getHoldOrderByContractId(userId: number, contractOrderId: number) {
  const rows = (await prisma.$queryRawUnsafe(
    `
      SELECT id
      FROM hold_orders
      WHERE userId = ?
        AND contract_order_id = ?
      ORDER BY createdAt DESC, id DESC
      LIMIT 1
    `,
    userId,
    contractOrderId
  )) as Array<{ id: number }>;

  const holdOrderId = Number(rows[0]?.id || 0);
  if (!holdOrderId) return null;
  return getHoldOrderDetailById(userId, holdOrderId);
}

export async function createOrGetHoldOrderFromContract(userId: number, contractOrderId: number) {
  const existing = await getHoldOrderByContractId(userId, contractOrderId);
  if (existing) return existing;

  const contract = await getContractDetailById(userId, contractOrderId);
  if (!contract) {
    throw new Error("来源合同不存在");
  }
  if (contract.status !== "CONFIRMED") {
    throw new Error("请先确认合同后再生成留货单");
  }

  const items = contract.items
    .map((item) => {
      const quantity = parseContractItemQuantity({
        quantityText: item.quantityText,
        weight: item.weight,
      });

      return {
        key: String(item.key || `contract-item-${item.id}`),
        productId: item.productId,
        productNameSnapshot: item.productName,
        productCategorySnapshot: item.productName,
        originalSpecSnapshot: item.specDisplay || item.spec,
        specSnapshot: item.specDisplay || item.spec,
        thicknessSnapshot: item.thickness,
        warehouseSnapshot: null,
        packCountPerUnit: null,
        quantityTon: quantity.quantityTon,
        quantityCase: quantity.quantityCase,
        quantityPiece: quantity.quantityPiece,
      };
    })
    .filter(
      (item) =>
        item.productNameSnapshot &&
        (item.quantityTon != null || item.quantityCase != null || item.quantityPiece != null)
    );

  if (!items.length) {
    throw new Error("合同缺少可用于留货的明细数量");
  }

  const order = await createHoldOrder(userId, {
    listId: contract.sourceFavoriteListId,
    contractOrderId: contract.id,
    factoryName: "待填写",
    supplierNameSnapshot: null,
    remark: contract.remark,
    items,
  });

  if (!order) {
    throw new Error("留货单创建失败");
  }
  return order;
}

export async function listHoldOrdersByUser(userId: number, listId?: number | null) {
  const hasSupplierColumn = await hasHoldOrderSupplierColumn();
  const rows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        id,
        userId,
        listId,
        listNameSnapshot,
        contract_order_id AS contractOrderId,
        contract_no_snapshot AS contractNoSnapshot,
        buyer_name_snapshot AS buyerNameSnapshot,
        ${hasSupplierColumn ? "supplier_name_snapshot" : "NULL"} AS supplierNameSnapshot,
        factoryName,
        itemCount,
        remark,
        createdAt,
        updatedAt
      FROM hold_orders
      WHERE userId = ?
        AND (? IS NULL OR listId = ?)
      ORDER BY createdAt DESC, id DESC
    `,
    userId,
    listId ?? null,
    listId ?? null
  )) as HoldOrderSqlRow[];

  return rows.map(mapOrderRow);
}

export async function getHoldOrderDetailById(userId: number, holdOrderId: number) {
  const hasSupplierColumn = await hasHoldOrderSupplierColumn();
  const orderRows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        id,
        userId,
        listId,
        listNameSnapshot,
        contract_order_id AS contractOrderId,
        contract_no_snapshot AS contractNoSnapshot,
        buyer_name_snapshot AS buyerNameSnapshot,
        ${hasSupplierColumn ? "supplier_name_snapshot" : "NULL"} AS supplierNameSnapshot,
        factoryName,
        itemCount,
        remark,
        createdAt,
        updatedAt
      FROM hold_orders
      WHERE id = ?
        AND userId = ?
      LIMIT 1
    `,
    holdOrderId,
    userId
  )) as HoldOrderSqlRow[];

  const orderRow = orderRows[0];
  if (!orderRow) return null;

  const itemRows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        id, holdOrderId, productId, \`key\`, productNameSnapshot,
        product_category_snapshot AS productCategorySnapshot,
        original_spec_snapshot AS originalSpecSnapshot,
        specSnapshot,
        thickness_snapshot AS thicknessSnapshot,
        warehouseSnapshot,
        packCountPerUnit, quantityTon, quantityCase, quantityPiece, unitPriceWithTax,
        unitPriceWithoutTax, createdAt, updatedAt
      FROM hold_order_items
      WHERE holdOrderId = ?
      ORDER BY id ASC
    `,
    holdOrderId
  )) as HoldOrderItemSqlRow[];

  return {
    ...mapOrderRow(orderRow),
    items: itemRows.map(mapOrderItemRow),
  } satisfies HoldOrderDetail;
}

export async function createHoldOrder(userId: number, payload: HoldOrderCreatePayload) {
  const listId =
    payload.listId != null && Number.isInteger(Number(payload.listId)) && Number(payload.listId) > 0
      ? Number(payload.listId)
      : null;

  const contractOrderId = Number(payload.contractOrderId);
  if (!Number.isInteger(contractOrderId) || contractOrderId <= 0) {
    throw new Error("请选择合同");
  }

  const factoryName = String(payload.factoryName || "").trim();
  if (!factoryName) {
    throw new Error("留货地点不能为空");
  }

  const contract = await getContractMatchById(userId, contractOrderId);
  if (!contract) {
    throw new Error("合同不存在");
  }
  if (contract.status !== "CONFIRMED") {
    throw new Error("请先确认合同后再生成留货单");
  }
  if (
    listId != null &&
    contract.sourceFavoriteListId != null &&
    Number(contract.sourceFavoriteListId) > 0 &&
    Number(contract.sourceFavoriteListId) !== listId
  ) {
    throw new Error("所选合同与当前收藏清单不匹配");
  }
  const normalizedItems = normalizeCreateItems(payload.items || []);

  if (!normalizedItems.length) {
    throw new Error("请至少选择一项商品");
  }
  const list = listId != null ? await findFavoriteListById(userId, listId) : null;
  if (listId != null && !list) {
    throw new Error("客户清单不存在");
  }

  const itemMap =
    listId != null
      ? new Map((await listFavoriteListItems(userId, listId)).items.map((item) => [item.key, item]))
      : new Map<
          string,
          {
            productId: number | null;
            productName?: string | null;
            specification?: string | null;
          }
        >();

  if (listId != null) {
    for (const item of normalizedItems) {
      if (!itemMap.has(item.key)) {
        throw new Error("留货商品与当前清单不匹配");
      }
    }
  }

  const holdOrderId = await prisma.$transaction(async (tx) => {
    const hasSupplierColumn = await hasHoldOrderSupplierColumn(tx);
    if (hasSupplierColumn) {
      await tx.$executeRawUnsafe(
        `
          INSERT INTO hold_orders
            (
              userId, listId, listNameSnapshot, contract_order_id, contract_no_snapshot, buyer_name_snapshot,
              supplier_name_snapshot, factoryName, itemCount, remark, createdAt, updatedAt
            )
          VALUES
            (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
        `,
        userId,
        listId,
        list?.name || (contract.sourceFavoriteListId ? "来源合同" : "手录合同"),
        contractOrderId,
        contract.contractNo,
        toNullableString(contract.buyerName),
        toNullableString(payload.supplierNameSnapshot),
        factoryName,
        normalizedItems.length,
        toNullableString(payload.remark)
      );
    } else {
      await tx.$executeRawUnsafe(
        `
          INSERT INTO hold_orders
            (
              userId, listId, listNameSnapshot, contract_order_id, contract_no_snapshot, buyer_name_snapshot,
              factoryName, itemCount, remark, createdAt, updatedAt
            )
          VALUES
            (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
        `,
        userId,
        listId,
        list?.name || (contract.sourceFavoriteListId ? "来源合同" : "手录合同"),
        contractOrderId,
        contract.contractNo,
        toNullableString(contract.buyerName),
        factoryName,
        normalizedItems.length,
        toNullableString(payload.remark)
      );
    }

    const insertedRows = (await tx.$queryRawUnsafe(
      `
        SELECT LAST_INSERT_ID() AS id
      `
    )) as Array<{ id: number }>;

    const createdId = Number(insertedRows[0]?.id || 0);
    if (!createdId) {
      throw new Error("创建留货单失败");
    }

    for (const item of normalizedItems) {
      const source = itemMap.get(item.key);

      await tx.$executeRawUnsafe(
        `
          INSERT INTO hold_order_items
            (
              holdOrderId, productId, \`key\`, productNameSnapshot, product_category_snapshot,
              original_spec_snapshot, specSnapshot, thickness_snapshot, warehouseSnapshot,
              packCountPerUnit, quantityTon, quantityCase, quantityPiece, unitPriceWithTax,
              unitPriceWithoutTax, createdAt, updatedAt
            )
          VALUES
            (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
        `,
        createdId,
        source?.productId ?? item.productId ?? null,
        item.key,
        item.productNameSnapshot || source?.productName || "未命名商品",
        item.productCategorySnapshot || item.productNameSnapshot || source?.productName || "未命名商品",
        item.originalSpecSnapshot || item.specSnapshot || source?.specification,
        item.specSnapshot || source?.specification,
        item.thicknessSnapshot,
        item.warehouseSnapshot,
        item.packCountPerUnit,
        item.quantityTon,
        item.quantityCase,
        item.quantityPiece,
        item.unitPriceWithTax,
        item.unitPriceWithoutTax
      );
    }

    return createdId;
  });

  return getHoldOrderDetailById(userId, holdOrderId);
}

export async function updateHoldOrder(userId: number, holdOrderId: number, payload: HoldOrderUpdatePayload) {
  const existing = await getHoldOrderDetailById(userId, holdOrderId);
  if (!existing) {
    throw new Error("留货单不存在");
  }

  const nextFactoryName =
    payload.factoryName == null ? existing.factoryName : String(payload.factoryName).trim();
  if (!nextFactoryName) {
    throw new Error("留货地点不能为空");
  }

  const normalizedItems = Array.isArray(payload.items) ? normalizeUpdateItems(payload.items) : null;
  if (normalizedItems && normalizedItems.length === 0) {
    throw new Error("请至少保留一项商品");
  }

  const nextContractOrderId =
    payload.contractOrderId === undefined
      ? existing.contractOrderId
      : payload.contractOrderId
        ? Number(payload.contractOrderId)
        : null;

  let contractNoSnapshot = existing.contractNoSnapshot;
  let buyerNameSnapshot = existing.buyerNameSnapshot;
  const supplierNameSnapshot =
    payload.supplierNameSnapshot === undefined
      ? existing.supplierNameSnapshot
      : toNullableString(payload.supplierNameSnapshot);
  if (nextContractOrderId != null) {
    const contract = await getContractMatchById(userId, nextContractOrderId);
    if (!contract) {
      throw new Error("合同不存在");
    }
    if (contract.status !== "CONFIRMED") {
      throw new Error("请先确认合同后再关联留货单");
    }
    if (
      existing.listId != null &&
      contract.sourceFavoriteListId != null &&
      Number(contract.sourceFavoriteListId) > 0 &&
      Number(contract.sourceFavoriteListId) !== Number(existing.listId)
    ) {
      throw new Error("所选合同与当前收藏清单不匹配");
    }
    contractNoSnapshot = contract.contractNo;
    buyerNameSnapshot = toNullableString(contract.buyerName);
  } else if (payload.contractOrderId !== undefined) {
    contractNoSnapshot = null;
    buyerNameSnapshot = null;
  }

  await prisma.$transaction(async (tx) => {
    const hasSupplierColumn = await hasHoldOrderSupplierColumn(tx);
    if (hasSupplierColumn) {
      await tx.$executeRawUnsafe(
        `
          UPDATE hold_orders
          SET contract_order_id = ?, contract_no_snapshot = ?, buyer_name_snapshot = ?,
              supplier_name_snapshot = ?, factoryName = ?, remark = ?, updatedAt = NOW()
          WHERE id = ?
            AND userId = ?
        `,
        nextContractOrderId,
        contractNoSnapshot,
        buyerNameSnapshot,
        supplierNameSnapshot,
        nextFactoryName,
        payload.remark == null ? existing.remark : toNullableString(payload.remark),
        holdOrderId,
        userId
      );
    } else {
      await tx.$executeRawUnsafe(
        `
          UPDATE hold_orders
          SET contract_order_id = ?, contract_no_snapshot = ?, buyer_name_snapshot = ?,
              factoryName = ?, remark = ?, updatedAt = NOW()
          WHERE id = ?
            AND userId = ?
        `,
        nextContractOrderId,
        contractNoSnapshot,
        buyerNameSnapshot,
        nextFactoryName,
        payload.remark == null ? existing.remark : toNullableString(payload.remark),
        holdOrderId,
        userId
      );
    }

    if (normalizedItems) {
      const existingItemKeys = new Set(existing.items.map((item) => item.key));
      for (const item of normalizedItems) {
        if (!existingItemKeys.has(item.key)) {
          throw new Error("留货商品不存在");
        }
      }

      for (const item of normalizedItems) {
        await tx.$executeRawUnsafe(
          `
            UPDATE hold_order_items
            SET specSnapshot = ?, quantityTon = ?, quantityCase = ?, quantityPiece = ?, updatedAt = NOW()
            WHERE holdOrderId = ?
              AND \`key\` = ?
          `,
          item.specSnapshot ??
            existing.items.find((existingItem) => existingItem.key === item.key)?.specSnapshot,
          item.quantityTon,
          item.quantityCase,
          item.quantityPiece,
          holdOrderId,
          item.key
        );
      }
    }
  });

  return getHoldOrderDetailById(userId, holdOrderId);
}

export async function deleteHoldOrder(userId: number, holdOrderId: number) {
  const existing = await getHoldOrderDetailById(userId, holdOrderId);
  if (!existing) {
    throw new Error("留货单不存在");
  }

  try {
    await prisma.$executeRawUnsafe(
      `
        DELETE FROM hold_orders
        WHERE id = ?
          AND userId = ?
      `,
      holdOrderId,
      userId
    );
  } catch (error) {
    const translatedMessage = translateHoldOrderDeleteError(error);
    if (translatedMessage) {
      throw new Error(translatedMessage);
    }
    throw error;
  }

  return { id: holdOrderId };
}
