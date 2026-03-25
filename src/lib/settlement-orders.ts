// src/lib/settlement-orders.ts

import { prisma } from "@/lib/prisma";
import { formatShipmentQuantity } from "@/lib/delivery-order-format";
import { getDeliveryOrderDetailById } from "@/lib/delivery-orders";
import { getMeasurementMode } from "@/lib/measurement-mode";
import type {
  CreateSettlementOrderPayload,
  SettlementOrderDetail,
  SettlementOrderItemDetail,
  SettlementOrderListResult,
  SettlementOrderListRow,
  SettlementOrderStatus,
  SettlementPriceMode,
  UpdateSettlementOrderPayload,
} from "@/types/settlement-order";

type SqlDateValue = Date | string;

type SettlementOrderSqlRow = {
  id: number;
  settlementNo: string;
  contractId: number | null;
  contractNo: string | null;
  deliveryOrderId: number;
  deliveryNo: string | null;
  customerId: number | null;
  customerName: string | null;
  customerPhone: string | null;
  priceMode: string | null;
  taxRate: string | number | null;
  totalWeight: string | number | null;
  totalAmount: string | number | null;
  status: string;
  remark: string | null;
  createdAt: SqlDateValue;
  updatedAt: SqlDateValue;
};

type SettlementItemSqlRow = {
  id: number;
  settlementOrderId: number;
  deliveryOrderItemId: number | null;
  productId: number | null;
  key: string;
  productName: string;
  spec: string | null;
  quantityText: string | null;
  weight: string | number | null;
  contractPrice: string | number | null;
  finalPrice: string | number | null;
  priceDiff: string | number | null;
  priceMode: string | null;
  taxRate: string | number | null;
  amount: string | number | null;
  measurementMode: string | null;
  sortOrder: number | null;
  remark: string | null;
  createdAt: SqlDateValue;
  updatedAt: SqlDateValue;
};

type ContractSnapshot = {
  contractId: number | null;
  contractNo: string | null;
  contractPrice: number | null;
  priceMode: SettlementPriceMode | null;
  taxRate: number | null;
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

function toPositiveNumber(value: unknown) {
  const num = toNullableNumber(value);
  return num != null && num > 0 ? Math.round(num * 1000) / 1000 : null;
}

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

function normalizeStatus(value: unknown): SettlementOrderStatus {
  return value === "PAID" || value === "RELEASED" ? value : "UNPAID";
}

function normalizePriceMode(value: unknown): SettlementPriceMode | null {
  return value === "INCLUDED" || value === "EXCLUDED" ? value : null;
}

function formatDatePrefix(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}${month}${day}`;
}

function mapOrderRow(row: SettlementOrderSqlRow): SettlementOrderListRow & { deliveryNo: string | null } {
  return {
    id: Number(row.id),
    settlementNo: String(row.settlementNo || "").trim(),
    contractId: row.contractId == null ? null : Number(row.contractId),
    contractNo: toNullableString(row.contractNo),
    deliveryOrderId: Number(row.deliveryOrderId),
    deliveryNo: toNullableString(row.deliveryNo),
    customerId: row.customerId == null ? null : Number(row.customerId),
    customerName: toNullableString(row.customerName),
    customerPhone: toNullableString(row.customerPhone),
    priceMode: normalizePriceMode(row.priceMode),
    taxRate: toNullableNumber(row.taxRate),
    totalWeight: toPositiveNumber(row.totalWeight),
    totalAmount: toNullableNumber(row.totalAmount),
    status: normalizeStatus(row.status),
    remark: toNullableString(row.remark),
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  };
}

function mapItemRow(row: SettlementItemSqlRow): SettlementOrderItemDetail {
  return {
    id: Number(row.id),
    settlementOrderId: Number(row.settlementOrderId),
    deliveryOrderItemId: row.deliveryOrderItemId == null ? null : Number(row.deliveryOrderItemId),
    productId: row.productId == null ? null : Number(row.productId),
    key: String(row.key || "").trim(),
    productName: String(row.productName || "").trim(),
    spec: toNullableString(row.spec),
    quantityText: toNullableString(row.quantityText),
    weight: toPositiveNumber(row.weight),
    contractPrice: toNullableNumber(row.contractPrice),
    finalPrice: toNullableNumber(row.finalPrice),
    priceDiff: toNullableNumber(row.priceDiff),
    priceMode: normalizePriceMode(row.priceMode),
    taxRate: toNullableNumber(row.taxRate),
    amount: toNullableNumber(row.amount),
    measurementMode: getMeasurementMode({
      measurementMode: row.measurementMode,
      productName: row.productName,
    }),
    sortOrder: Number(row.sortOrder || 0),
    remark: toNullableString(row.remark),
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  };
}

async function generateSettlementNo(tx: Pick<typeof prisma, "$queryRawUnsafe">, now: Date) {
  const prefix = `JS${formatDatePrefix(now)}`;
  const rows = (await tx.$queryRawUnsafe(
    `
      SELECT settlement_no AS settlementNo
      FROM settlement_orders
      WHERE settlement_no LIKE ?
      ORDER BY settlement_no DESC
      LIMIT 1
      FOR UPDATE
    `,
    `${prefix}%`
  )) as Array<{ settlementNo: string }>;
  const lastNo = String(rows[0]?.settlementNo || "");
  const lastSeq = Number(lastNo.slice(prefix.length) || 0);
  return `${prefix}${String(lastSeq + 1).padStart(4, "0")}`;
}

async function resolveCustomerPhone(customerId: number | null, fallbackPhone: string | null) {
  if (customerId) {
    const rows = (await prisma.$queryRawUnsafe(
      `
        SELECT phone
        FROM customer
        WHERE id = ?
        LIMIT 1
      `,
      customerId
    )) as Array<{ phone: string | null }>;
    const phone = toNullableString(rows[0]?.phone);
    if (phone) return phone;
  }
  return toNullableString(fallbackPhone);
}

async function resolveContractSnapshot(input: {
  userId: number;
  customerName: string | null;
  productId: number | null;
  key: string | null;
}): Promise<ContractSnapshot> {
  const customerName = toNullableString(input.customerName);
  const key = toNullableString(input.key);

  if (!customerName) {
    return {
      contractId: null,
      contractNo: null,
      contractPrice: null,
      priceMode: null,
      taxRate: null,
    };
  }

  if (key) {
    const rows = (await prisma.$queryRawUnsafe(
      `
        SELECT
          co.id AS contractId,
          co.contract_no AS contractNo,
          co.price_mode AS priceMode,
          co.tax_rate AS taxRate,
          ci.contract_price AS contractPrice
        FROM contract_orders co
        INNER JOIN contract_items ci ON ci.contract_order_id = co.id
        WHERE co.user_id = ?
          AND co.status = 'CONFIRMED'
          AND co.is_price_locked = 1
          AND co.customer_name = ?
          AND ci.\`key\` = ?
        ORDER BY co.sign_date DESC, co.id DESC, ci.sort_order ASC, ci.id ASC
        LIMIT 1
      `,
      input.userId,
      customerName,
      key
    )) as Array<{
      contractId: number;
      contractNo: string | null;
      priceMode: string | null;
      taxRate: string | number | null;
      contractPrice: string | number | null;
    }>;

    const matched = rows[0];
    if (matched) {
      return {
        contractId: Number(matched.contractId),
        contractNo: toNullableString(matched.contractNo),
        contractPrice: toNullableNumber(matched.contractPrice),
        priceMode: normalizePriceMode(matched.priceMode),
        taxRate: toNullableNumber(matched.taxRate),
      };
    }
  }

  if (input.productId) {
    const rows = (await prisma.$queryRawUnsafe(
      `
        SELECT
          co.id AS contractId,
          co.contract_no AS contractNo,
          co.price_mode AS priceMode,
          co.tax_rate AS taxRate,
          ci.contract_price AS contractPrice
        FROM contract_orders co
        INNER JOIN contract_items ci ON ci.contract_order_id = co.id
        WHERE co.user_id = ?
          AND co.status = 'CONFIRMED'
          AND co.is_price_locked = 1
          AND co.customer_name = ?
          AND ci.product_id = ?
        ORDER BY co.sign_date DESC, co.id DESC, ci.sort_order ASC, ci.id ASC
        LIMIT 1
      `,
      input.userId,
      customerName,
      input.productId
    )) as Array<{
      contractId: number;
      contractNo: string | null;
      priceMode: string | null;
      taxRate: string | number | null;
      contractPrice: string | number | null;
    }>;

    const matched = rows[0];
    if (matched) {
      return {
        contractId: Number(matched.contractId),
        contractNo: toNullableString(matched.contractNo),
        contractPrice: toNullableNumber(matched.contractPrice),
        priceMode: normalizePriceMode(matched.priceMode),
        taxRate: toNullableNumber(matched.taxRate),
      };
    }
  }

  return {
    contractId: null,
    contractNo: null,
    contractPrice: null,
    priceMode: null,
    taxRate: null,
  };
}

function buildSettlementQuantityText(input: {
  measurementMode?: string | null;
  productType?: string | null;
  productName?: string | null;
  packCountPerUnit?: string | null;
  quantityPiece?: number | null;
  quantityCase?: number | null;
  quantityTon?: number | null;
}) {
  return formatShipmentQuantity({
    measurementMode: input.measurementMode,
    productType: input.productType,
    productName: input.productName,
    packCountPerUnit: input.packCountPerUnit,
    quantityPiece: input.quantityPiece,
    quantityCase: input.quantityCase,
    quantityTon: input.quantityTon,
    showTotalPiece: true,
  });
}

function calculateAmount(weight: number | null, finalPrice: number | null) {
  if (weight == null || finalPrice == null) return null;
  return round2(weight * finalPrice);
}

export async function listSettlementOrdersByUser(
  userId: number,
  params: { page?: number | null; pageSize?: number | null; keyword?: string | null; status?: string | null }
): Promise<SettlementOrderListResult> {
  const page = Math.max(1, Number(params.page || 1));
  const pageSize = Math.min(100, Math.max(1, Number(params.pageSize || 20)));
  const offset = (page - 1) * pageSize;
  const keyword = toNullableString(params.keyword);
  const status = params.status === "PAID" || params.status === "RELEASED" || params.status === "UNPAID"
    ? params.status
    : null;

  const where: string[] = ["so.user_id = ?"];
  const values: Array<number | string> = [userId];

  if (keyword) {
    where.push("(so.settlement_no LIKE ? OR so.customer_name LIKE ? OR do.delivery_no LIKE ?)");
    values.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
  }
  if (status) {
    where.push("so.status = ?");
    values.push(status);
  }

  const whereSql = where.join(" AND ");

  const countRows = (await prisma.$queryRawUnsafe(
    `
      SELECT COUNT(*) AS total
      FROM settlement_orders so
      LEFT JOIN delivery_orders do ON do.id = so.delivery_order_id
      WHERE ${whereSql}
    `,
    ...values
  )) as Array<{ total: bigint | number }>;

  const rows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        so.id,
        so.settlement_no AS settlementNo,
        so.contract_id AS contractId,
        co.contract_no AS contractNo,
        so.delivery_order_id AS deliveryOrderId,
        do.delivery_no AS deliveryNo,
        so.customer_id AS customerId,
        so.customer_name AS customerName,
        so.customer_phone AS customerPhone,
        so.price_mode AS priceMode,
        so.tax_rate AS taxRate,
        so.total_weight AS totalWeight,
        so.total_amount AS totalAmount,
        so.status,
        so.remark,
        so.created_at AS createdAt,
        so.updated_at AS updatedAt
      FROM settlement_orders so
      LEFT JOIN delivery_orders do ON do.id = so.delivery_order_id
      LEFT JOIN contract_orders co ON co.id = so.contract_id
      WHERE ${whereSql}
      ORDER BY so.created_at DESC, so.id DESC
      LIMIT ? OFFSET ?
    `,
    ...values,
    pageSize,
    offset
  )) as SettlementOrderSqlRow[];

  return {
    items: rows.map((row) => {
      const mapped = mapOrderRow(row);
      return {
        id: mapped.id,
        settlementNo: mapped.settlementNo,
        contractId: mapped.contractId,
        contractNo: mapped.contractNo,
        deliveryOrderId: mapped.deliveryOrderId,
        customerId: mapped.customerId,
        customerName: mapped.customerName,
        customerPhone: mapped.customerPhone,
        priceMode: mapped.priceMode,
        taxRate: mapped.taxRate,
        totalWeight: mapped.totalWeight,
        totalAmount: mapped.totalAmount,
        status: mapped.status,
        remark: mapped.remark,
        createdAt: mapped.createdAt,
        updatedAt: mapped.updatedAt,
      };
    }),
    total: Number(countRows[0]?.total || 0),
    page,
    pageSize,
  };
}

export async function getSettlementOrderDetailById(userId: number, settlementOrderId: number): Promise<SettlementOrderDetail | null> {
  const orderRows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        so.id,
        so.settlement_no AS settlementNo,
        so.contract_id AS contractId,
        co.contract_no AS contractNo,
        so.delivery_order_id AS deliveryOrderId,
        do.delivery_no AS deliveryNo,
        so.customer_id AS customerId,
        so.customer_name AS customerName,
        so.customer_phone AS customerPhone,
        so.price_mode AS priceMode,
        so.tax_rate AS taxRate,
        so.total_weight AS totalWeight,
        so.total_amount AS totalAmount,
        so.status,
        so.remark,
        so.created_at AS createdAt,
        so.updated_at AS updatedAt
      FROM settlement_orders so
      LEFT JOIN delivery_orders do ON do.id = so.delivery_order_id
      LEFT JOIN contract_orders co ON co.id = so.contract_id
      WHERE so.id = ? AND so.user_id = ?
      LIMIT 1
    `,
    settlementOrderId,
    userId
  )) as SettlementOrderSqlRow[];

  const orderRow = orderRows[0];
  if (!orderRow) return null;

  const itemRows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        id,
        settlement_order_id AS settlementOrderId,
        delivery_order_item_id AS deliveryOrderItemId,
        product_id AS productId,
        \`key\`,
        product_name AS productName,
        spec,
        quantity_text AS quantityText,
        weight,
        contract_price AS contractPrice,
        final_price AS finalPrice,
        price_diff AS priceDiff,
        price_mode AS priceMode,
        tax_rate AS taxRate,
        amount,
        measurement_mode AS measurementMode,
        sort_order AS sortOrder,
        remark,
        created_at AS createdAt,
        updated_at AS updatedAt
      FROM settlement_items
      WHERE settlement_order_id = ?
      ORDER BY sort_order ASC, id ASC
    `,
    settlementOrderId
  )) as SettlementItemSqlRow[];

  const mapped = mapOrderRow(orderRow);
  return {
    id: mapped.id,
    settlementNo: mapped.settlementNo,
    contractId: mapped.contractId,
    contractNo: mapped.contractNo,
    deliveryOrderId: mapped.deliveryOrderId,
    deliveryNo: mapped.deliveryNo,
    customerId: mapped.customerId,
    customerName: mapped.customerName,
    customerPhone: mapped.customerPhone,
    priceMode: mapped.priceMode,
    taxRate: mapped.taxRate,
    totalWeight: mapped.totalWeight,
    totalAmount: mapped.totalAmount,
    status: mapped.status,
    remark: mapped.remark,
    createdAt: mapped.createdAt,
    updatedAt: mapped.updatedAt,
    items: itemRows.map(mapItemRow),
  };
}

export async function createSettlementOrder(userId: number, payload: CreateSettlementOrderPayload) {
  const deliveryOrderId = Number(payload.deliveryOrderId);
  if (!Number.isInteger(deliveryOrderId) || deliveryOrderId <= 0) {
    throw new Error("发货单ID无效");
  }

  const delivery = await getDeliveryOrderDetailById(userId, deliveryOrderId);
  if (!delivery) {
    throw new Error("发货单不存在");
  }

  const existsRows = (await prisma.$queryRawUnsafe(
    `
      SELECT id
      FROM settlement_orders
      WHERE delivery_order_id = ?
      LIMIT 1
    `,
    deliveryOrderId
  )) as Array<{ id: number }>;
  if (existsRows[0]?.id) {
    throw new Error("该发货单已生成结算单");
  }

  const customerPhone = await resolveCustomerPhone(delivery.customerId, delivery.consigneePhone);

  const itemSnapshots = await Promise.all(
    delivery.items.map(async (item, index) => {
      const snapshot = await resolveContractSnapshot({
        userId,
        customerName: delivery.customerNameSnapshot,
        productId: item.productId,
        key: item.key,
      });
      if (snapshot.contractId == null || snapshot.contractPrice == null) {
        throw new Error(
          `${item.productNameSnapshot || "该发货明细"}未匹配到已确认合同价格，请先确认合同后再生成结算单`
        );
      }
      const quantityText = buildSettlementQuantityText({
        measurementMode: item.measurementMode,
        productType: item.productType,
        productName: item.productNameSnapshot,
        packCountPerUnit: item.packCountPerUnit,
        quantityPiece: item.quantityPiece,
        quantityCase: item.quantityCase,
        quantityTon: item.quantityTon,
      });
      const weight = toPositiveNumber(item.lineWeightTon);
      const contractPrice = toNullableNumber(snapshot.contractPrice);
      const finalPrice = contractPrice;
      return {
        contractId: snapshot.contractId,
        contractNo: snapshot.contractNo,
        deliveryOrderItemId: item.id,
        productId: item.productId,
        key: item.key,
        productName: item.productNameSnapshot,
        spec: item.specSnapshot,
        quantityText,
        weight,
        contractPrice,
        finalPrice,
        priceDiff: contractPrice != null ? 0 : null,
        priceMode: snapshot.priceMode,
        taxRate: snapshot.taxRate,
        amount: calculateAmount(weight, finalPrice),
        measurementMode: item.measurementMode,
        sortOrder: index,
        remark: item.remark,
      };
    })
  );

  const totalWeight = itemSnapshots.reduce((sum, item) => sum + (item.weight || 0), 0) || null;
  const totalAmountRaw = itemSnapshots.reduce((sum, item) => sum + (item.amount || 0), 0);
  const totalAmount = totalAmountRaw > 0 ? round2(totalAmountRaw) : null;
  const contractIds = Array.from(
    new Set(
      itemSnapshots
        .map((item) => item.contractId)
        .filter((value): value is number => Number.isInteger(value) && value > 0)
    )
  );
  if (contractIds.length !== 1) {
    throw new Error("当前发货单匹配到多个合同，暂不允许跨合同生成结算单，请先按合同拆分发货");
  }
  const priceMode =
    itemSnapshots.find((item) => item.priceMode)?.priceMode || null;
  const taxRate =
    itemSnapshots.find((item) => item.taxRate != null)?.taxRate ?? null;
  const contractId = contractIds[0];

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    const settlementNo = await generateSettlementNo(tx, now);
    await tx.$executeRawUnsafe(
      `
        INSERT INTO settlement_orders (
          settlement_no,
          contract_id,
          delivery_order_id,
          user_id,
          customer_id,
          customer_name,
          customer_phone,
          price_mode,
          tax_rate,
          total_weight,
          total_amount,
          status,
          remark,
          created_at,
          updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
      `,
      settlementNo,
      contractId,
      deliveryOrderId,
      userId,
      delivery.customerId,
      toNullableString(delivery.customerNameSnapshot),
      customerPhone,
      priceMode,
      taxRate,
      totalWeight,
      totalAmount,
      "UNPAID",
      null
    );

    const insertedRows = (await tx.$queryRawUnsafe(
      `
        SELECT id
        FROM settlement_orders
        WHERE delivery_order_id = ?
        LIMIT 1
      `,
      deliveryOrderId
    )) as Array<{ id: number }>;
    const settlementOrderId = insertedRows[0]?.id;
    if (!settlementOrderId) {
      throw new Error("结算单创建失败");
    }

    for (const item of itemSnapshots) {
      await tx.$executeRawUnsafe(
        `
          INSERT INTO settlement_items (
            settlement_order_id,
            delivery_order_item_id,
            product_id,
            \`key\`,
            product_name,
            spec,
            quantity_text,
            weight,
            contract_price,
            final_price,
            price_diff,
            price_mode,
            tax_rate,
            amount,
            measurement_mode,
            sort_order,
            remark,
            created_at,
            updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
        `,
        settlementOrderId,
        item.deliveryOrderItemId,
        item.productId,
        item.key,
        item.productName,
        item.spec,
        item.quantityText,
        item.weight,
        item.contractPrice,
        item.finalPrice,
        item.priceDiff,
        item.priceMode,
        item.taxRate,
        item.amount,
        item.measurementMode,
        item.sortOrder,
        item.remark
      );
    }
  });

  const createdRows = (await prisma.$queryRawUnsafe(
    `
      SELECT id
      FROM settlement_orders
      WHERE delivery_order_id = ?
      LIMIT 1
    `,
    deliveryOrderId
  )) as Array<{ id: number }>;

  const created = await getSettlementOrderDetailById(userId, Number(createdRows[0]?.id));
  if (!created) {
    throw new Error("结算单创建失败");
  }
  return created;
}

export async function updateSettlementOrder(
  userId: number,
  settlementOrderId: number,
  payload: UpdateSettlementOrderPayload
) {
  const existing = await getSettlementOrderDetailById(userId, settlementOrderId);
  if (!existing) {
    throw new Error("结算单不存在");
  }

  if (payload.status === "RELEASED" && existing.status !== "PAID") {
    throw new Error("未付款不能放车");
  }

  const nextRemark = payload.remark === undefined ? existing.remark : toNullableString(payload.remark);
  const nextStatus = payload.status ? normalizeStatus(payload.status) : existing.status;
  const totalWeight = existing.items.reduce((sum, item) => sum + (item.weight || 0), 0) || null;
  const totalAmountRaw = existing.items.reduce((sum, item) => sum + (item.amount || 0), 0);
  const totalAmount = totalAmountRaw > 0 ? round2(totalAmountRaw) : null;

  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(
      `
        UPDATE settlement_orders
        SET status = ?, remark = ?, total_weight = ?, total_amount = ?, updated_at = NOW()
        WHERE id = ? AND user_id = ?
      `,
      nextStatus,
      nextRemark,
      totalWeight,
      totalAmount,
      settlementOrderId,
      userId
    );
  });

  const updated = await getSettlementOrderDetailById(userId, settlementOrderId);
  if (!updated) {
    throw new Error("结算单更新失败");
  }
  return updated;
}

export async function deleteSettlementOrder(userId: number, settlementOrderId: number) {
  const existing = await getSettlementOrderDetailById(userId, settlementOrderId);
  if (!existing) {
    throw new Error("结算单不存在");
  }

  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`DELETE FROM settlement_items WHERE settlement_order_id = ?`, settlementOrderId);
    await tx.$executeRawUnsafe(`DELETE FROM settlement_orders WHERE id = ? AND user_id = ?`, settlementOrderId, userId);
  });

  return { id: settlementOrderId };
}
