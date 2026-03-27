// src/lib/contracts.ts

import { findFavoriteListById } from "@/lib/favorite-lists";
import { prisma } from "@/lib/prisma";
import type {
  ContractDetail,
  ContractItemDetail,
  ContractItemInput,
  ContractListResult,
  ContractListRow,
  ContractPriceMode,
  ContractStatus,
  CreateContractPayload,
  UpdateContractPayload,
} from "@/types/contract";

type SqlDateValue = Date | string;

type ContractOrderSqlRow = {
  id: number;
  contractNo: string;
  userId: number;
  sourceType: string | null;
  sourceFavoriteListId: number | null;
  customerName: string | null;
  customerPhone: string | null;
  signDate: SqlDateValue | null;
  signPlace: string | null;
  deliveryPlace: string | null;
  sellerName: string | null;
  buyerName: string | null;
  contactPerson: string | null;
  contactPhone: string | null;
  priceMode: string | null;
  taxRate: string | number | null;
  paymentMode: string | null;
  isPriceLocked: boolean | number;
  status: string;
  totalWeight: string | number | null;
  totalAmount: string | number | null;
  remark: string | null;
  termsExtra: string | null;
  createdAt: SqlDateValue;
  updatedAt: SqlDateValue;
};

type ContractItemSqlRow = {
  id: number;
  contractOrderId: number;
  sourceType: string | null;
  sourceFavoriteItemId: number | null;
  productId: number | null;
  key: string | null;
  productName: string;
  spec: string | null;
  thickness: string | null;
  specDisplay: string | null;
  quantityText: string | null;
  weight: string | number | null;
  mappedPrice: string | number | null;
  contractPrice: string | number | null;
  amount: string | number | null;
  remark: string | null;
  sortOrder: number | null;
  createdAt: SqlDateValue;
  updatedAt: SqlDateValue;
};

function toIsoString(value: SqlDateValue | null) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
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

function toPositiveNumber(value: unknown) {
  const num = toNullableNumber(value);
  return num != null && num > 0 ? Math.round(num * 1000) / 1000 : null;
}

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

function normalizeStatus(value: unknown): ContractStatus {
  return value === "CONFIRMED" ? "CONFIRMED" : "DRAFT";
}

function normalizePriceMode(value: unknown): ContractPriceMode | null {
  return value === "EXCLUDED" || value === "INCLUDED" ? value : null;
}

function toDateOrNull(value?: string | null) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDatePrefix(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}${month}${day}`;
}

async function generateContractNo(tx: Pick<typeof prisma, "$queryRawUnsafe">, now: Date) {
  const prefix = `HT${formatDatePrefix(now)}`;
  const rows = (await tx.$queryRawUnsafe(
    `
      SELECT contract_no AS contractNo
      FROM contract_orders
      WHERE contract_no LIKE ?
      ORDER BY contract_no DESC
      LIMIT 1
      FOR UPDATE
    `,
    `${prefix}%`
  )) as Array<{ contractNo: string }>;
  const lastNo = String(rows[0]?.contractNo || "");
  const lastSeq = Number(lastNo.slice(prefix.length) || 0);
  return `${prefix}${String(lastSeq + 1).padStart(4, "0")}`;
}

function calculateItemAmount(weight: number | null, contractPrice: number | null) {
  if (weight == null || contractPrice == null) return null;
  return round2(weight * contractPrice);
}

function normalizeItems(items: ContractItemInput[]) {
  return items
    .map((item, index) => {
      const productName = String(item.productName || "").trim();
      if (!productName) return null;
      const weight = toPositiveNumber(item.weight);
      const mappedPrice = toNullableNumber(item.mappedPrice);
      const contractPrice = toNullableNumber(item.contractPrice);
      return {
        id: item.id ? Number(item.id) : null,
        sourceType: item.sourceType || null,
        sourceFavoriteItemId: item.sourceFavoriteItemId ? Number(item.sourceFavoriteItemId) : null,
        productId: item.productId ? Number(item.productId) : null,
        key: toNullableString(item.key),
        productName,
        spec: toNullableString(item.spec),
        thickness: toNullableString(item.thickness),
        specDisplay: toNullableString(item.specDisplay),
        quantityText: toNullableString(item.quantityText),
        weight,
        mappedPrice,
        contractPrice,
        amount: calculateItemAmount(weight, contractPrice),
        remark: toNullableString(item.remark),
        sortOrder: item.sortOrder == null ? index : Number(item.sortOrder),
      };
    })
    .filter(Boolean) as Array<{
      id: number | null;
      sourceType: string | null;
      sourceFavoriteItemId: number | null;
      productId: number | null;
      key: string | null;
      productName: string;
      spec: string | null;
      thickness: string | null;
      specDisplay: string | null;
      quantityText: string | null;
      weight: number | null;
      mappedPrice: number | null;
      contractPrice: number | null;
      amount: number | null;
      remark: string | null;
      sortOrder: number;
    }>;
}

function summarizeItems(items: Array<{ weight: number | null; amount: number | null }>) {
  const totalWeightRaw = items.reduce((sum, item) => sum + (item.weight || 0), 0);
  const totalAmountRaw = items.reduce((sum, item) => sum + (item.amount || 0), 0);
  return {
    totalWeight: totalWeightRaw > 0 ? Math.round(totalWeightRaw * 1000) / 1000 : null,
    totalAmount: totalAmountRaw > 0 ? round2(totalAmountRaw) : null,
  };
}

async function upsertContractCustomerProfile(
  tx: Pick<typeof prisma, "$queryRawUnsafe" | "$executeRawUnsafe">,
  userId: number,
  payload: {
    customerName?: string | null;
    customerPhone?: string | null;
    buyerName?: string | null;
    deliveryPlace?: string | null;
  }
) {
  const customerName = toNullableString(payload.customerName);
  const customerPhone = toNullableString(payload.customerPhone);
  const buyerName = toNullableString(payload.buyerName);
  const deliveryPlace = toNullableString(payload.deliveryPlace);
  const matchBuyerName = buyerName || customerName;
  const matchCustomerName = customerName || buyerName;

  if (!matchBuyerName && !matchCustomerName && !customerPhone) {
    return;
  }

  const rows = (await tx.$queryRawUnsafe(
    `
      SELECT id
      FROM contract_customer_profiles
      WHERE user_id = ?
        AND (
          (? IS NOT NULL AND buyer_name = ?)
          OR (? IS NOT NULL AND customer_name = ?)
        )
      ORDER BY updated_at DESC, id DESC
      LIMIT 1
    `,
    userId,
    matchBuyerName,
    matchBuyerName,
    matchCustomerName,
    matchCustomerName
  )) as Array<{ id: number }>;

  const existingId = Number(rows[0]?.id || 0);
  if (existingId > 0) {
    await tx.$executeRawUnsafe(
      `
        UPDATE contract_customer_profiles
        SET
          customer_name = ?,
          customer_phone = ?,
          buyer_name = ?,
          delivery_place = ?,
          updated_at = NOW()
        WHERE id = ? AND user_id = ?
      `,
      customerName,
      customerPhone,
      buyerName,
      deliveryPlace,
      existingId,
      userId
    );
    return;
  }

  await tx.$executeRawUnsafe(
    `
      INSERT INTO contract_customer_profiles (
        user_id,
        customer_name,
        customer_phone,
        buyer_name,
        delivery_place,
        created_at,
        updated_at
      ) VALUES (?, ?, ?, ?, ?, NOW(), NOW())
    `,
    userId,
    customerName,
    customerPhone,
    buyerName,
    deliveryPlace
  );
}

export async function getContractCustomerProfile(
  userId: number,
  params: { customerName?: string | null; buyerName?: string | null }
) {
  const buyerName = toNullableString(params.buyerName);
  const customerName = toNullableString(params.customerName);
  if (!buyerName && !customerName) return null;

  const rows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        id,
        customer_name AS customerName,
        customer_phone AS customerPhone,
        buyer_name AS buyerName,
        delivery_place AS deliveryPlace,
        created_at AS createdAt,
        updated_at AS updatedAt
      FROM contract_customer_profiles
      WHERE user_id = ?
        AND (
          (? IS NOT NULL AND buyer_name = ?)
          OR (? IS NOT NULL AND customer_name = ?)
        )
      ORDER BY updated_at DESC, id DESC
      LIMIT 1
    `,
    userId,
    buyerName,
    buyerName,
    customerName,
    customerName
  )) as Array<{
    id: number;
    customerName: string | null;
    customerPhone: string | null;
    buyerName: string | null;
    deliveryPlace: string | null;
    createdAt: SqlDateValue;
    updatedAt: SqlDateValue;
  }>;

  const row = rows[0];
  if (!row) return null;

  return {
    id: Number(row.id),
    customerName: toNullableString(row.customerName),
    customerPhone: toNullableString(row.customerPhone),
    buyerName: toNullableString(row.buyerName),
    deliveryPlace: toNullableString(row.deliveryPlace),
    createdAt: toIsoString(row.createdAt) || new Date().toISOString(),
    updatedAt: toIsoString(row.updatedAt) || new Date().toISOString(),
  };
}

export async function deleteContractCustomerProfile(
  userId: number,
  params: { customerName?: string | null; buyerName?: string | null }
) {
  const buyerName = toNullableString(params.buyerName);
  const customerName = toNullableString(params.customerName);
  if (!buyerName && !customerName) {
    throw new Error("客户标识不能为空");
  }

  await prisma.$executeRawUnsafe(
    `
      DELETE FROM contract_customer_profiles
      WHERE user_id = ?
        AND (
          (? IS NOT NULL AND buyer_name = ?)
          OR (? IS NOT NULL AND customer_name = ?)
        )
    `,
    userId,
    buyerName,
    buyerName,
    customerName,
    customerName
  );

  return { ok: true };
}

function mapOrderRow(row: ContractOrderSqlRow): ContractListRow {
  return {
    id: Number(row.id),
    contractNo: String(row.contractNo || "").trim(),
    sourceType: toNullableString(row.sourceType) as ContractListRow["sourceType"],
    sourceFavoriteListId: row.sourceFavoriteListId == null ? null : Number(row.sourceFavoriteListId),
    customerName: toNullableString(row.customerName),
    customerPhone: toNullableString(row.customerPhone),
    signDate: toIsoString(row.signDate),
    signPlace: toNullableString(row.signPlace),
    deliveryPlace: toNullableString(row.deliveryPlace),
    sellerName: toNullableString(row.sellerName),
    buyerName: toNullableString(row.buyerName),
    contactPerson: toNullableString(row.contactPerson),
    contactPhone: toNullableString(row.contactPhone),
    priceMode: normalizePriceMode(row.priceMode),
    taxRate: toNullableNumber(row.taxRate),
    paymentMode: toNullableString(row.paymentMode),
    isPriceLocked: Boolean(row.isPriceLocked),
    status: normalizeStatus(row.status),
    totalWeight: toPositiveNumber(row.totalWeight),
    totalAmount: toNullableNumber(row.totalAmount),
    remark: toNullableString(row.remark),
    termsExtra: toNullableString(row.termsExtra),
    createdAt: toIsoString(row.createdAt) || new Date().toISOString(),
    updatedAt: toIsoString(row.updatedAt) || new Date().toISOString(),
  };
}

function mapItemRow(row: ContractItemSqlRow): ContractItemDetail {
  return {
    id: Number(row.id),
    contractOrderId: Number(row.contractOrderId),
    sourceType: toNullableString(row.sourceType) as ContractItemDetail["sourceType"],
    sourceFavoriteItemId: row.sourceFavoriteItemId == null ? null : Number(row.sourceFavoriteItemId),
    productId: row.productId == null ? null : Number(row.productId),
    key: toNullableString(row.key),
    productName: String(row.productName || "").trim(),
    spec: toNullableString(row.spec),
    thickness: toNullableString(row.thickness),
    specDisplay: toNullableString(row.specDisplay),
    quantityText: toNullableString(row.quantityText),
    weight: toPositiveNumber(row.weight),
    mappedPrice: toNullableNumber(row.mappedPrice),
    contractPrice: toNullableNumber(row.contractPrice),
    amount: toNullableNumber(row.amount),
    remark: toNullableString(row.remark),
    sortOrder: Number(row.sortOrder || 0),
    createdAt: toIsoString(row.createdAt) || new Date().toISOString(),
    updatedAt: toIsoString(row.updatedAt) || new Date().toISOString(),
  };
}

async function assertFavoriteListOwnedByUser(userId: number, listId: number | null) {
  if (!listId) return null;
  const list = await findFavoriteListById(userId, listId);
  if (!list) {
    throw new Error("来源收藏清单不存在");
  }
  return list;
}

export async function listContractsByUser(
  userId: number,
  params: {
    page?: number | null;
    pageSize?: number | null;
    keyword?: string | null;
    status?: string | null;
    sourceFavoriteListId?: number | null;
  }
): Promise<ContractListResult> {
  const page = Math.max(1, Number(params.page || 1));
  const pageSize = Math.min(100, Math.max(1, Number(params.pageSize || 20)));
  const offset = (page - 1) * pageSize;
  const keyword = toNullableString(params.keyword);
  const status = params.status === "CONFIRMED" || params.status === "DRAFT" ? params.status : null;
  const sourceFavoriteListId =
    params.sourceFavoriteListId != null && Number(params.sourceFavoriteListId) > 0
      ? Number(params.sourceFavoriteListId)
      : null;

  const where: string[] = ["user_id = ?"];
  const values: Array<string | number> = [userId];
  if (keyword) {
    where.push("(contract_no LIKE ? OR customer_name LIKE ? OR buyer_name LIKE ?)");
    values.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
  }
  if (status) {
    where.push("status = ?");
    values.push(status);
  }
  if (sourceFavoriteListId) {
    where.push("source_favorite_list_id = ?");
    values.push(sourceFavoriteListId);
  }
  const whereSql = where.join(" AND ");

  const countRows = (await prisma.$queryRawUnsafe(
    `SELECT COUNT(*) AS total FROM contract_orders WHERE ${whereSql}`,
    ...values
  )) as Array<{ total: bigint | number }>;

  const rows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        id,
        contract_no AS contractNo,
        user_id AS userId,
        source_type AS sourceType,
        source_favorite_list_id AS sourceFavoriteListId,
        customer_name AS customerName,
        customer_phone AS customerPhone,
        sign_date AS signDate,
        sign_place AS signPlace,
        delivery_place AS deliveryPlace,
        seller_name AS sellerName,
        buyer_name AS buyerName,
        contact_person AS contactPerson,
        contact_phone AS contactPhone,
        price_mode AS priceMode,
        tax_rate AS taxRate,
        payment_mode AS paymentMode,
        is_price_locked AS isPriceLocked,
        status,
        total_weight AS totalWeight,
        total_amount AS totalAmount,
        remark,
        terms_extra AS termsExtra,
        created_at AS createdAt,
        updated_at AS updatedAt
      FROM contract_orders
      WHERE ${whereSql}
      ORDER BY created_at DESC, id DESC
      LIMIT ? OFFSET ?
    `,
    ...values,
    pageSize,
    offset
  )) as ContractOrderSqlRow[];

  return {
    items: rows.map(mapOrderRow),
    total: Number(countRows[0]?.total || 0),
    page,
    pageSize,
  };
}

export async function getContractDetailById(userId: number, contractId: number): Promise<ContractDetail | null> {
  const rows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        id,
        contract_no AS contractNo,
        user_id AS userId,
        source_type AS sourceType,
        source_favorite_list_id AS sourceFavoriteListId,
        customer_name AS customerName,
        customer_phone AS customerPhone,
        sign_date AS signDate,
        sign_place AS signPlace,
        seller_name AS sellerName,
        buyer_name AS buyerName,
        contact_person AS contactPerson,
        contact_phone AS contactPhone,
        price_mode AS priceMode,
        tax_rate AS taxRate,
        payment_mode AS paymentMode,
        is_price_locked AS isPriceLocked,
        status,
        total_weight AS totalWeight,
        total_amount AS totalAmount,
        remark,
        terms_extra AS termsExtra,
        created_at AS createdAt,
        updated_at AS updatedAt
      FROM contract_orders
      WHERE id = ? AND user_id = ?
      LIMIT 1
    `,
    contractId,
    userId
  )) as ContractOrderSqlRow[];

  const row = rows[0];
  if (!row) return null;

  const itemRows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        id,
        contract_order_id AS contractOrderId,
        source_type AS sourceType,
        source_favorite_item_id AS sourceFavoriteItemId,
        product_id AS productId,
        \`key\` AS \`key\`,
        product_name AS productName,
        spec,
        thickness,
        spec_display AS specDisplay,
        quantity_text AS quantityText,
        weight,
        mapped_price AS mappedPrice,
        contract_price AS contractPrice,
        amount,
        remark,
        sort_order AS sortOrder,
        created_at AS createdAt,
        updated_at AS updatedAt
      FROM contract_items
      WHERE contract_order_id = ?
      ORDER BY sort_order ASC, id ASC
    `,
    contractId
  )) as ContractItemSqlRow[];

  const mapped = mapOrderRow(row);
  const list = mapped.sourceFavoriteListId
    ? await findFavoriteListById(userId, mapped.sourceFavoriteListId)
    : null;

  return {
    ...mapped,
    listNameSnapshot: list?.name || null,
    items: itemRows.map(mapItemRow),
  };
}

export async function createContract(userId: number, payload: CreateContractPayload) {
  const sourceFavoriteListId = payload.sourceFavoriteListId ? Number(payload.sourceFavoriteListId) : null;
  await assertFavoriteListOwnedByUser(userId, sourceFavoriteListId);

  const items = normalizeItems(payload.items || []);
  if (!items.length) {
    throw new Error("合同明细不能为空");
  }

  const nextStatus = normalizeStatus(payload.status);
  const isPriceLocked = payload.isPriceLocked === true || nextStatus === "CONFIRMED";
  const summary = summarizeItems(items);
  const now = new Date();

  let createdId: number | null = null;
  await prisma.$transaction(async (tx) => {
    const contractNo = await generateContractNo(tx, now);
    await tx.$executeRawUnsafe(
      `
        INSERT INTO contract_orders (
          contract_no,
          user_id,
          source_type,
          source_favorite_list_id,
          customer_name,
      customer_phone,
      sign_date,
      sign_place,
      delivery_place,
      seller_name,
          buyer_name,
          contact_person,
          contact_phone,
          price_mode,
          tax_rate,
          payment_mode,
          is_price_locked,
          status,
          total_weight,
          total_amount,
          remark,
          terms_extra,
          created_at,
          updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
      `,
      contractNo,
      userId,
      payload.sourceType || (sourceFavoriteListId ? "FAVORITE_LIST" : "MANUAL"),
      sourceFavoriteListId,
      toNullableString(payload.customerName),
      toNullableString(payload.customerPhone),
      toDateOrNull(payload.signDate),
      toNullableString(payload.signPlace),
      toNullableString(payload.deliveryPlace),
      toNullableString(payload.sellerName),
      toNullableString(payload.buyerName),
      toNullableString(payload.contactPerson),
      toNullableString(payload.contactPhone),
      normalizePriceMode(payload.priceMode),
      toNullableNumber(payload.taxRate),
      toNullableString(payload.paymentMode),
      isPriceLocked ? 1 : 0,
      nextStatus,
      summary.totalWeight,
      summary.totalAmount,
      toNullableString(payload.remark),
      toNullableString(payload.termsExtra)
    );

    const rows = (await tx.$queryRawUnsafe(
      `SELECT id FROM contract_orders WHERE contract_no = ? LIMIT 1`,
      contractNo
    )) as Array<{ id: number }>;
    createdId = Number(rows[0]?.id || 0);
    if (!createdId) throw new Error("合同创建失败");

    await upsertContractCustomerProfile(tx, userId, {
      customerName: payload.customerName,
      customerPhone: payload.customerPhone,
      buyerName: payload.buyerName,
      deliveryPlace: payload.deliveryPlace,
    });

    for (const item of items) {
      await tx.$executeRawUnsafe(
        `
          INSERT INTO contract_items (
            contract_order_id,
            source_type,
            source_favorite_item_id,
            product_id,
            \`key\`,
            product_name,
            spec,
            thickness,
            spec_display,
            quantity_text,
            weight,
            mapped_price,
            contract_price,
            amount,
            remark,
            sort_order,
            created_at,
            updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
        `,
        createdId,
        item.sourceType,
        item.sourceFavoriteItemId,
        item.productId,
        item.key,
        item.productName,
        item.spec,
        item.thickness,
        item.specDisplay,
        item.quantityText,
        item.weight,
        item.mappedPrice,
        item.contractPrice,
        item.amount,
        item.remark,
        item.sortOrder
      );
    }
  });

  return getContractDetailById(userId, Number(createdId));
}

export async function updateContract(userId: number, contractId: number, payload: UpdateContractPayload) {
  const existing = await getContractDetailById(userId, contractId);
  if (!existing) throw new Error("合同不存在");

  const nextStatus = normalizeStatus(payload.status ?? existing.status);
  const willLockPrice = existing.isPriceLocked || payload.isPriceLocked === true || nextStatus === "CONFIRMED";
  const sourceFavoriteListId =
    payload.sourceFavoriteListId === undefined
      ? existing.sourceFavoriteListId
      : payload.sourceFavoriteListId
        ? Number(payload.sourceFavoriteListId)
        : null;
  await assertFavoriteListOwnedByUser(userId, sourceFavoriteListId);

  let items = existing.items.map((item) => ({
    id: item.id,
    sourceType: item.sourceType,
    sourceFavoriteItemId: item.sourceFavoriteItemId,
    productId: item.productId,
    key: item.key,
    productName: item.productName,
    spec: item.spec,
    thickness: item.thickness,
    specDisplay: item.specDisplay,
    quantityText: item.quantityText,
    weight: item.weight,
    mappedPrice: item.mappedPrice,
    contractPrice: item.contractPrice,
    amount: item.amount,
    remark: item.remark,
    sortOrder: item.sortOrder,
  })) as ReturnType<typeof normalizeItems>;

  if (payload.items) {
    if (existing.isPriceLocked) {
      throw new Error("已确认合同不允许修改价格或明细");
    }
    items = normalizeItems(payload.items);
    if (!items.length) {
      throw new Error("合同明细不能为空");
    }
  }

  const summary = summarizeItems(items);

  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(
      `
        UPDATE contract_orders
        SET
          source_type = ?,
          source_favorite_list_id = ?,
          customer_name = ?,
      customer_phone = ?,
      sign_date = ?,
      sign_place = ?,
      delivery_place = ?,
      seller_name = ?,
          buyer_name = ?,
          contact_person = ?,
          contact_phone = ?,
          price_mode = ?,
          tax_rate = ?,
          payment_mode = ?,
          is_price_locked = ?,
          status = ?,
          total_weight = ?,
          total_amount = ?,
          remark = ?,
          terms_extra = ?,
          updated_at = NOW()
        WHERE id = ? AND user_id = ?
      `,
      payload.sourceType || existing.sourceType,
      sourceFavoriteListId,
      payload.customerName === undefined ? existing.customerName : toNullableString(payload.customerName),
      payload.customerPhone === undefined ? existing.customerPhone : toNullableString(payload.customerPhone),
      payload.signDate === undefined ? toDateOrNull(existing.signDate) : toDateOrNull(payload.signDate),
      payload.signPlace === undefined ? existing.signPlace : toNullableString(payload.signPlace),
      payload.deliveryPlace === undefined ? existing.deliveryPlace : toNullableString(payload.deliveryPlace),
      payload.sellerName === undefined ? existing.sellerName : toNullableString(payload.sellerName),
      payload.buyerName === undefined ? existing.buyerName : toNullableString(payload.buyerName),
      payload.contactPerson === undefined ? existing.contactPerson : toNullableString(payload.contactPerson),
      payload.contactPhone === undefined ? existing.contactPhone : toNullableString(payload.contactPhone),
      payload.priceMode === undefined ? existing.priceMode : normalizePriceMode(payload.priceMode),
      payload.taxRate === undefined ? existing.taxRate : toNullableNumber(payload.taxRate),
      payload.paymentMode === undefined ? existing.paymentMode : toNullableString(payload.paymentMode),
      willLockPrice ? 1 : 0,
      nextStatus,
      summary.totalWeight,
      summary.totalAmount,
      payload.remark === undefined ? existing.remark : toNullableString(payload.remark),
      payload.termsExtra === undefined ? existing.termsExtra : toNullableString(payload.termsExtra),
      contractId,
      userId
    );

    await upsertContractCustomerProfile(tx, userId, {
      customerName: payload.customerName === undefined ? existing.customerName : payload.customerName,
      customerPhone: payload.customerPhone === undefined ? existing.customerPhone : payload.customerPhone,
      buyerName: payload.buyerName === undefined ? existing.buyerName : payload.buyerName,
      deliveryPlace: payload.deliveryPlace === undefined ? existing.deliveryPlace : payload.deliveryPlace,
    });

    if (payload.items) {
      await tx.$executeRawUnsafe(`DELETE FROM contract_items WHERE contract_order_id = ?`, contractId);
      for (const item of items) {
        await tx.$executeRawUnsafe(
          `
            INSERT INTO contract_items (
              contract_order_id,
              source_type,
              source_favorite_item_id,
              product_id,
              \`key\`,
              product_name,
              spec,
              thickness,
              spec_display,
              quantity_text,
              weight,
              mapped_price,
              contract_price,
              amount,
              remark,
              sort_order,
              created_at,
              updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
          `,
          contractId,
          item.sourceType,
          item.sourceFavoriteItemId,
          item.productId,
          item.key,
          item.productName,
          item.spec,
          item.thickness,
          item.specDisplay,
          item.quantityText,
          item.weight,
          item.mappedPrice,
          item.contractPrice,
          item.amount,
          item.remark,
          item.sortOrder
        );
      }
    }
  });

  return getContractDetailById(userId, contractId);
}

export async function deleteContract(userId: number, contractId: number) {
  const existing = await getContractDetailById(userId, contractId);
  if (!existing) throw new Error("合同不存在");

  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`DELETE FROM contract_items WHERE contract_order_id = ?`, contractId);
    await tx.$executeRawUnsafe(`DELETE FROM contract_orders WHERE id = ? AND user_id = ?`, contractId, userId);
  });

  return { id: contractId };
}
