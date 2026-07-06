// src/lib/hold-orders.ts

import { toBusinessIsoString } from "@/lib/date";
import { resolveEffectivePackCountPerUnitText } from "@/lib/delivery-order-format";
import { getContractDetailById } from "@/lib/contracts";
import { resolveProductCode } from "@/lib/productCatalog";
import { prisma } from "@/lib/prisma";
import { findFavoriteListById, listFavoriteListItems } from "@/lib/favorite-lists";
import { isPipeType, isProfileType } from "@/lib/steelWeight";
import type {
  HoldOrderCreatePayload,
  HoldOrderDetail,
  HoldOrderItemDetail,
  HoldOrderListRow,
  HoldOrderStatus,
  HoldOrderUpdatePayload,
} from "@/types/hold-order";

type SqlDateValue = Date | string;
type SqlExecutor = {
  $queryRawUnsafe: (query: string, ...values: unknown[]) => Promise<unknown>;
  $executeRawUnsafe: (query: string, ...values: unknown[]) => Promise<unknown>;
};
type SqlQueryExecutor = Pick<SqlExecutor, "$queryRawUnsafe">;
type HoldOrderWriteOptions = {
  executor?: SqlExecutor;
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
  status: string | null;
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

type HeldItemUsageRow = {
  itemKey: string | null;
  heldQuantityTon: string | number | null;
  heldQuantityCase: string | number | null;
  heldQuantityPiece: number | null;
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
  return toBusinessIsoString(value) || new Date().toISOString();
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

function appendActionReason(baseRemark: string | null | undefined, label: string, reason: string) {
  const nextReason = String(reason || "").trim();
  if (!nextReason) return toNullableString(baseRemark);
  const current = String(baseRemark || "").trim();
  const note = `[${label}] ${nextReason}`;
  return current ? `${current}\n${note}` : note;
}

async function writeHoldOrderActionLog(
  userId: number,
  action: string,
  detail: string,
  executor: SqlExecutor = prisma
) {
  try {
    await executor.$executeRawUnsafe(
      `
        INSERT INTO operationlog (admin, action, detail, createdAt)
        VALUES (?, ?, ?, NOW())
      `,
      String(userId),
      action,
      detail
    );
  } catch {
    // ignore logging failures
  }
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

function resolveContractItemKey(input: { key?: string | null; id?: number | null }) {
  const key = String(input.key || "").trim();
  if (key) return key;
  const id = Number(input.id || 0);
  return Number.isInteger(id) && id > 0 ? `contract-item-${id}` : "";
}

type HoldQuantityMode = "TON" | "CASE" | "PIECE";

function resolveHoldQuantityMode(input: { productName?: string | null; key?: string | null }) {
  const productName = String(input.productName || "").trim();
  const keyText = String(input.key || "").trim();
  const keyHead = keyText.split("|")[0] || "";
  const productCode =
    resolveProductCode(productName) || resolveProductCode(keyHead) || resolveProductCode(keyText);

  if (
    productCode === "coil_galvanized" ||
    productCode === "coil_color" ||
    productName.includes("镀锌卷") ||
    productName.includes("彩涂卷") ||
    productName.includes("彩钢卷")
  ) {
    return "CASE" satisfies HoldQuantityMode;
  }

  if (productCode === "c_steel" || productCode === "z_steel" || productName.includes("带钢")) {
    return "TON" satisfies HoldQuantityMode;
  }

  if (
    isPipeType(productCode) ||
    (isProfileType(productCode) && productCode !== "c_steel" && productCode !== "z_steel") ||
    productName.includes("管") ||
    productName.includes("角钢") ||
    productName.includes("槽钢") ||
    productName.includes("工字钢") ||
    productName.includes("H型钢") ||
    productName.includes("h型钢")
  ) {
    return "PIECE" satisfies HoldQuantityMode;
  }

  return "TON" satisfies HoldQuantityMode;
}

function parseContractItemQuantity(input: {
  productName?: string | null;
  key?: string | null;
  quantityText?: string | null;
  quantityPiece?: number | null;
  weight?: number | null;
}) {
  const mode = resolveHoldQuantityMode(input);
  const weight = normalizePositiveNumber(input.weight);
  const text = String(input.quantityText || "").trim();
  const quantityPiece = toNullableInt(input.quantityPiece);

  if (mode === "CASE") {
    const caseMatch = text.match(/([\d.]+)\s*件(?!\s*\+)/);
    return {
      quantityTon: null,
      quantityCase: caseMatch ? normalizePositiveNumber(caseMatch[1]) : null,
      quantityPiece: null,
    };
  }

  if (mode === "PIECE") {
    const totalPieceMatch = text.match(/共\s*(\d+)\s*支/);
    const pieceMatch = text.match(/([\d.]+)\s*支(?!\s*\/\s*件)/);
    const parsedPiece =
      quantityPiece ??
      (totalPieceMatch
        ? toNullableInt(totalPieceMatch[1])
        : pieceMatch
          ? toNullableInt(pieceMatch[1])
          : null);
    return {
      quantityTon: parsedPiece == null ? weight : null,
      quantityCase: null,
      quantityPiece: parsedPiece,
    };
  }

  const tonMatch = text.match(/^([\d.]+)\s*(吨)?$/);
  return {
    quantityTon: weight ?? (tonMatch ? normalizePositiveNumber(tonMatch[1]) : null),
    quantityCase: null,
    quantityPiece: null,
  };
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
let holdOrderStatusColumnExistsCache: boolean | null = null;

async function hasHoldOrderSupplierColumn(executor: SqlQueryExecutor = prisma) {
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

async function hasHoldOrderStatusColumn(executor: SqlQueryExecutor = prisma) {
  if (holdOrderStatusColumnExistsCache != null) {
    return holdOrderStatusColumnExistsCache;
  }

  try {
    const rows = (await executor.$queryRawUnsafe(
      `SHOW COLUMNS FROM hold_orders LIKE 'status'`
    )) as Array<{ Field?: string }>;
    holdOrderStatusColumnExistsCache = rows.length > 0;
  } catch {
    holdOrderStatusColumnExistsCache = false;
  }

  return holdOrderStatusColumnExistsCache;
}

function normalizeHoldOrderStatus(value: unknown): HoldOrderStatus {
  return String(value || "")
    .trim()
    .toUpperCase() === "VOID"
    ? "VOID"
    : "ACTIVE";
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
    status: normalizeHoldOrderStatus(row.status),
    itemCount: Number(row.itemCount || 0),
    remark: toNullableString(row.remark),
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  };
}

function mapOrderItemRow(row: HoldOrderItemSqlRow): HoldOrderItemDetail {
  const productCategorySnapshot = toNullableString(row.productCategorySnapshot);
  const productNameSnapshot = String(row.productNameSnapshot || "").trim();
  const packCountPerUnit = toNullableString(
    resolveEffectivePackCountPerUnitText(row.packCountPerUnit, {
      productType: productCategorySnapshot,
      productName: productNameSnapshot,
    })
  );

  return {
    id: Number(row.id),
    holdOrderId: Number(row.holdOrderId),
    productId: row.productId == null ? null : Number(row.productId),
    key: String(row.key || "").trim(),
    productNameSnapshot,
    productCategorySnapshot,
    originalSpecSnapshot: toNullableString(row.originalSpecSnapshot),
    specSnapshot: toNullableString(row.specSnapshot),
    thicknessSnapshot: toNullableString(row.thicknessSnapshot),
    warehouseSnapshot: toNullableString(row.warehouseSnapshot),
    packCountPerUnit,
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
      id: toNullableInt(item.id),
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
    }))
    .filter(
      (item) =>
        (item.key || item.productNameSnapshot) &&
        (item.quantityTon != null || item.quantityCase != null || item.quantityPiece != null)
    );
}

async function getContractMatchById(
  userId: number,
  contractOrderId: number,
  executor: SqlQueryExecutor = prisma
) {
  const rows = (await executor.$queryRawUnsafe(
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
  const hasStatusColumn = await hasHoldOrderStatusColumn();
  const rows = (await prisma.$queryRawUnsafe(
    `
      SELECT id
      FROM hold_orders
      WHERE userId = ?
        AND contract_order_id = ?
        ${hasStatusColumn ? "AND status <> 'VOID'" : ""}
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

export async function listHeldItemKeysByContract(userId: number, contractOrderId: number) {
  const hasStatusColumn = await hasHoldOrderStatusColumn();
  const rows = (await prisma.$queryRawUnsafe(
    `
      SELECT DISTINCT hoi.\`key\` AS itemKey
      FROM hold_orders ho
      INNER JOIN hold_order_items hoi ON hoi.holdOrderId = ho.id
      WHERE ho.userId = ?
        AND ho.contract_order_id = ?
        ${hasStatusColumn ? "AND ho.status <> 'VOID'" : ""}
        AND hoi.\`key\` IS NOT NULL
        AND TRIM(hoi.\`key\`) <> ''
    `,
    userId,
    contractOrderId
  )) as Array<{ itemKey: string | null }>;

  return rows.map((row) => String(row.itemKey || "").trim()).filter(Boolean);
}

export async function listHeldItemUsageByContract(
  userId: number,
  contractOrderId: number,
  executor: SqlQueryExecutor = prisma
) {
  const hasStatusColumn = await hasHoldOrderStatusColumn(executor);
  const rows = (await executor.$queryRawUnsafe(
    `
      SELECT
        hoi.\`key\` AS itemKey,
        SUM(COALESCE(hoi.quantityTon, 0)) AS heldQuantityTon,
        SUM(COALESCE(hoi.quantityCase, 0)) AS heldQuantityCase,
        SUM(COALESCE(hoi.quantityPiece, 0)) AS heldQuantityPiece
      FROM hold_orders ho
      INNER JOIN hold_order_items hoi ON hoi.holdOrderId = ho.id
      WHERE ho.userId = ?
        AND ho.contract_order_id = ?
        ${hasStatusColumn ? "AND ho.status <> 'VOID'" : ""}
        AND hoi.\`key\` IS NOT NULL
        AND TRIM(hoi.\`key\`) <> ''
      GROUP BY hoi.\`key\`
    `,
    userId,
    contractOrderId
  )) as HeldItemUsageRow[];

  return rows
    .map((row) => ({
      key: String(row.itemKey || "").trim(),
      heldQuantityTon: normalizePositiveNumber(row.heldQuantityTon) || 0,
      heldQuantityCase: normalizePositiveNumber(row.heldQuantityCase) || 0,
      heldQuantityPiece: toNullableInt(row.heldQuantityPiece) || 0,
    }))
    .filter((row) => row.key);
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
        productName: item.productName,
        key: resolveContractItemKey(item),
        quantityText: item.quantityText,
        quantityPiece: item.quantityPiece,
        weight: item.weight,
      });

      return {
        key: resolveContractItemKey(item),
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

export async function listHoldOrdersByUser(
  userId: number,
  listId?: number | null,
  contractOrderId?: number | null
) {
  const hasSupplierColumn = await hasHoldOrderSupplierColumn();
  const hasStatusColumn = await hasHoldOrderStatusColumn();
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
        ${hasStatusColumn ? "status" : "'ACTIVE'"} AS status,
        itemCount,
        remark,
        createdAt,
        updatedAt
      FROM hold_orders
      WHERE userId = ?
        AND (? IS NULL OR listId = ?)
        AND (? IS NULL OR contract_order_id = ?)
      ORDER BY createdAt DESC, id DESC
    `,
    userId,
    listId ?? null,
    listId ?? null,
    contractOrderId ?? null,
    contractOrderId ?? null
  )) as HoldOrderSqlRow[];

  return rows.map(mapOrderRow);
}

export async function getHoldOrderDetailById(
  userId: number,
  holdOrderId: number,
  executor: SqlQueryExecutor = prisma
) {
  const hasSupplierColumn = await hasHoldOrderSupplierColumn(executor);
  const hasStatusColumn = await hasHoldOrderStatusColumn(executor);
  const orderRows = (await executor.$queryRawUnsafe(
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
        ${hasStatusColumn ? "status" : "'ACTIVE'"} AS status,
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

  const itemRows = (await executor.$queryRawUnsafe(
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

export async function createHoldOrder(
  userId: number,
  payload: HoldOrderCreatePayload,
  options: HoldOrderWriteOptions = {}
) {
  const executor = options.executor ?? prisma;
  const isSupplement = payload.isSupplement === true;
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

  const contract = await getContractMatchById(userId, contractOrderId, executor);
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

  const contractDetail = await getContractDetailById(userId, contractOrderId);
  if (!contractDetail) {
    throw new Error("合同不存在");
  }

  const heldUsage = await listHeldItemUsageByContract(userId, contractOrderId, executor);
  const heldUsageMap = new Map(heldUsage.map((item) => [item.key, item] as const));
  const contractItemMap = new Map(
    contractDetail.items.map((item) => {
      const key = resolveContractItemKey(item);
      const original = parseContractItemQuantity({
        productName: item.productName,
        key,
        quantityText: item.quantityText,
        quantityPiece: item.quantityPiece,
        weight: item.weight,
      });
      return [
        key,
        {
          key,
          originalQuantityTon: original.quantityTon || 0,
          originalQuantityCase: original.quantityCase || 0,
          originalQuantityPiece: original.quantityPiece || 0,
        },
      ] as const;
    })
  );

  for (const item of normalizedItems) {
    const contractItem = contractItemMap.get(item.key);
    if (!contractItem) {
      throw new Error("留货商品与合同明细不匹配");
    }

    const held = heldUsageMap.get(item.key);
    const remainingTon = Math.max(
      0,
      contractItem.originalQuantityTon - Number(held?.heldQuantityTon || 0)
    );
    const remainingCase = Math.max(
      0,
      contractItem.originalQuantityCase - Number(held?.heldQuantityCase || 0)
    );
    const remainingPiece = Math.max(
      0,
      contractItem.originalQuantityPiece - Number(held?.heldQuantityPiece || 0)
    );

    if (!isSupplement && item.quantityTon != null && item.quantityTon - remainingTon > 0.0001) {
      throw new Error(`${item.productNameSnapshot || "该商品"}留货吨数不能超过剩余可留数量`);
    }
    if (!isSupplement && item.quantityCase != null && item.quantityCase - remainingCase > 0.0001) {
      throw new Error(`${item.productNameSnapshot || "该商品"}留货件数不能超过剩余可留数量`);
    }
    if (!isSupplement && item.quantityPiece != null && item.quantityPiece > remainingPiece) {
      throw new Error(`${item.productNameSnapshot || "该商品"}留货支数不能超过剩余可留数量`);
    }
  }

  const runCreate = async (tx: SqlExecutor) => {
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
        item.productCategorySnapshot ||
          item.productNameSnapshot ||
          source?.productName ||
          "未命名商品",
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
  };

  const holdOrderId = options.executor
    ? await runCreate(options.executor)
    : await prisma.$transaction(runCreate);

  if (isSupplement || String(payload.remark || "").includes("补齐库存")) {
    await writeHoldOrderActionLog(
      userId,
      "hold_order_supplement_create",
      `留货单#${holdOrderId} 作为补差留货单创建，合同#${contractOrderId}，来源留货单#${Number(payload.sourceHoldOrderId || 0) || "—"}，备注：${toNullableString(payload.remark) || "—"}`,
      executor
    );
  }

  return getHoldOrderDetailById(userId, holdOrderId, executor);
}

export async function updateHoldOrder(
  userId: number,
  holdOrderId: number,
  payload: HoldOrderUpdatePayload,
  options: HoldOrderWriteOptions = {}
) {
  const executor = options.executor ?? prisma;
  const existing = await getHoldOrderDetailById(userId, holdOrderId, executor);
  if (!existing) {
    throw new Error("留货单不存在");
  }
  if (existing.status === "VOID") {
    throw new Error("已作废的留货单不允许编辑");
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
    const contract = await getContractMatchById(userId, nextContractOrderId, executor);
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

  const runUpdate = async (tx: SqlExecutor) => {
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
      const existingItemMap = new Map(existing.items.map((item) => [item.id, item] as const));
      const keepIds = new Set<number>();

      for (const [index, item] of normalizedItems.entries()) {
        const existingItem = item.id != null ? existingItemMap.get(item.id) : null;
        const itemKey =
          item.key || existingItem?.key || `hold-item-${holdOrderId}-${Date.now()}-${index + 1}`;
        const productNameSnapshot =
          item.productNameSnapshot || existingItem?.productNameSnapshot || "未命名商品";
        const productCategorySnapshot =
          item.productCategorySnapshot ||
          existingItem?.productCategorySnapshot ||
          productNameSnapshot;
        const originalSpecSnapshot =
          item.originalSpecSnapshot ||
          existingItem?.originalSpecSnapshot ||
          item.specSnapshot ||
          existingItem?.specSnapshot;
        const specSnapshot =
          item.specSnapshot ?? existingItem?.specSnapshot ?? originalSpecSnapshot;
        const thicknessSnapshot = item.thicknessSnapshot ?? existingItem?.thicknessSnapshot;
        const warehouseSnapshot = item.warehouseSnapshot ?? existingItem?.warehouseSnapshot;
        const packCountPerUnit = item.packCountPerUnit ?? existingItem?.packCountPerUnit;

        if (existingItem) {
          keepIds.add(existingItem.id);
          await tx.$executeRawUnsafe(
            `
              UPDATE hold_order_items
              SET productId = ?, \`key\` = ?, productNameSnapshot = ?, product_category_snapshot = ?,
                  original_spec_snapshot = ?, specSnapshot = ?, thickness_snapshot = ?, warehouseSnapshot = ?,
                  packCountPerUnit = ?, quantityTon = ?, quantityCase = ?, quantityPiece = ?, updatedAt = NOW()
              WHERE id = ?
                AND holdOrderId = ?
            `,
            item.productId ?? existingItem.productId,
            itemKey,
            productNameSnapshot,
            productCategorySnapshot,
            originalSpecSnapshot,
            specSnapshot,
            thicknessSnapshot,
            warehouseSnapshot,
            packCountPerUnit,
            item.quantityTon,
            item.quantityCase,
            item.quantityPiece,
            existingItem.id,
            holdOrderId
          );
          continue;
        }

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
              (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NOW(), NOW())
          `,
          holdOrderId,
          item.productId,
          itemKey,
          productNameSnapshot,
          productCategorySnapshot,
          originalSpecSnapshot,
          specSnapshot,
          thicknessSnapshot,
          warehouseSnapshot,
          packCountPerUnit,
          item.quantityTon,
          item.quantityCase,
          item.quantityPiece
        );
      }

      const deleteIds = existing.items.map((item) => item.id).filter((id) => !keepIds.has(id));
      for (const deleteId of deleteIds) {
        await tx.$executeRawUnsafe(
          `
            DELETE FROM hold_order_items
            WHERE id = ?
              AND holdOrderId = ?
          `,
          deleteId,
          holdOrderId
        );
      }

      await tx.$executeRawUnsafe(
        `
          UPDATE hold_orders
          SET itemCount = ?
          WHERE id = ?
            AND userId = ?
        `,
        normalizedItems.length,
        holdOrderId,
        userId
      );
    }
  };

  if (options.executor) {
    await runUpdate(options.executor);
  } else {
    await prisma.$transaction(runUpdate);
  }

  return getHoldOrderDetailById(userId, holdOrderId, executor);
}

export async function deleteHoldOrder(
  userId: number,
  holdOrderId: number,
  options: HoldOrderWriteOptions = {}
) {
  const executor = options.executor ?? prisma;
  const existing = await getHoldOrderDetailById(userId, holdOrderId, executor);
  if (!existing) {
    throw new Error("留货单不存在");
  }

  const deliveryRefRows = (await executor.$queryRawUnsafe(
    `
      SELECT COUNT(*) AS total
      FROM loading_orders lo
      INNER JOIN delivery_order_loading_orders dolo ON dolo.loading_order_id = lo.id
      WHERE lo.holdOrderId = ?
        AND lo.userId = ?
    `,
    holdOrderId,
    userId
  )) as Array<{ total: bigint | number }>;
  if (Number(deliveryRefRows[0]?.total || 0) > 0) {
    throw new Error("该留货清单下的装车单已被发货单引用，请先删除相关发货单后再删除留货清单");
  }

  try {
    await executor.$executeRawUnsafe(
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

export async function voidHoldOrder(
  userId: number,
  holdOrderId: number,
  reason?: string | null,
  options: HoldOrderWriteOptions = {}
) {
  const executor = options.executor ?? prisma;
  const existing = await getHoldOrderDetailById(userId, holdOrderId, executor);
  if (!existing) {
    throw new Error("留货单不存在");
  }
  if (existing.status === "VOID") {
    return existing;
  }
  const actionReason = String(reason || "").trim();
  if (!actionReason) {
    throw new Error("作废原因不能为空");
  }

  const hasStatusColumn = await hasHoldOrderStatusColumn(executor);
  if (!hasStatusColumn) {
    throw new Error("数据库尚未增加留货单状态字段，请先执行本次提供的 SQL");
  }

  const nextRemark = appendActionReason(existing.remark, "作废原因", actionReason);

  try {
    await executor.$executeRawUnsafe(
      `
        UPDATE hold_orders
        SET status = 'VOID',
            remark = ?,
            updatedAt = NOW()
        WHERE id = ?
          AND userId = ?
      `,
      nextRemark,
      holdOrderId,
      userId
    );
  } catch (error) {
    const translatedMessage = translateHoldOrderDeleteError(error);
    if (translatedMessage) {
      throw new Error(translatedMessage.replace("删除留货清单", "作废留货清单"));
    }
    throw error;
  }

  const updated = await getHoldOrderDetailById(userId, holdOrderId, executor);
  if (!updated) {
    throw new Error("留货单作废失败");
  }
  return updated;
}
