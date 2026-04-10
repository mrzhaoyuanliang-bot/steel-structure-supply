// src/lib/payment-records.ts

import { parseBusinessDate, toBusinessIsoString } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import {
  getSettlementOrderDetailById,
  reconcileSettlementPayments,
} from "@/lib/settlement-orders";
import type {
  CreatePaymentRecordPayload,
  PaymentMethod,
  PaymentRecordDetail,
  PaymentRecordListResult,
  PaymentRecordListRow,
  PaymentRecordStatus,
  UpdatePaymentRecordPayload,
} from "@/types/payment-record";

type SqlDateValue = Date | string;

type PaymentRecordSqlRow = {
  id: number;
  paymentNo: string;
  settlementOrderId: number;
  settlementNo: string | null;
  contractId: number | null;
  contractNo: string | null;
  customerName: string | null;
  paymentDate: SqlDateValue;
  paymentMethod: string;
  amount: string | number;
  accountName: string | null;
  accountNo: string | null;
  remark: string | null;
  status: string | null;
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

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

function appendActionReason(baseRemark: string | null | undefined, label: string, reason: string) {
  const nextReason = String(reason || "").trim();
  if (!nextReason) return toNullableString(baseRemark);
  const current = String(baseRemark || "").trim();
  const note = `[${label}] ${nextReason}`;
  return current ? `${current}\n${note}` : note;
}

function formatDatePrefix(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}${month}${day}`;
}

function normalizePaymentMethod(value: unknown): PaymentMethod {
  if (
    value === "BANK_TRANSFER" ||
    value === "WECHAT" ||
    value === "ALIPAY" ||
    value === "CASH"
  ) {
    return value;
  }
  return "OTHER";
}

function normalizePaymentStatus(value: unknown): PaymentRecordStatus {
  if (value === "DRAFT") return "DRAFT";
  if (value === "REVERSED") return "REVERSED";
  return "POSTED";
}

function mapPaymentRecordRow(row: PaymentRecordSqlRow): PaymentRecordListRow {
  return {
    id: Number(row.id),
    paymentNo: String(row.paymentNo || "").trim(),
    settlementOrderId: Number(row.settlementOrderId),
    settlementNo: toNullableString(row.settlementNo),
    contractId: row.contractId == null ? null : Number(row.contractId),
    contractNo: toNullableString(row.contractNo),
    customerName: toNullableString(row.customerName),
    paymentDate: toIsoString(row.paymentDate),
    paymentMethod: normalizePaymentMethod(row.paymentMethod),
    amount: round2(Number(row.amount || 0)),
    accountName: toNullableString(row.accountName),
    accountNo: toNullableString(row.accountNo),
    remark: toNullableString(row.remark),
    status: normalizePaymentStatus(row.status),
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  };
}

async function generatePaymentNo(tx: Pick<typeof prisma, "$queryRawUnsafe">, now: Date) {
  const prefix = `HK${formatDatePrefix(now)}`;
  const rows = (await tx.$queryRawUnsafe(
    `
      SELECT payment_no AS paymentNo
      FROM payment_records
      WHERE payment_no LIKE ?
      ORDER BY payment_no DESC
      LIMIT 1
      FOR UPDATE
    `,
    `${prefix}%`
  )) as Array<{ paymentNo: string }>;
  const lastNo = String(rows[0]?.paymentNo || "");
  const lastSeq = Number(lastNo.slice(prefix.length) || 0);
  return `${prefix}${String(lastSeq + 1).padStart(4, "0")}`;
}

function parseAmount(value: unknown) {
  const amount = toNullableNumber(value);
  if (amount == null || amount <= 0) {
    throw new Error("收款金额必须大于 0");
  }
  return round2(amount);
}

function parsePaymentDate(value: unknown) {
  const text = toNullableString(value);
  if (!text) {
    throw new Error("回款日期不能为空");
  }
  const date = parseBusinessDate(text);
  if (!date) {
    throw new Error("回款日期格式不正确");
  }
  return date;
}

async function assertSettlementOrder(userId: number, settlementOrderId: number) {
  const settlement = await getSettlementOrderDetailById(userId, settlementOrderId);
  if (!settlement) {
    throw new Error("关联结算单不存在");
  }
  return settlement;
}

export async function listPaymentRecordsByUser(
  userId: number,
  params: {
    page?: number | null;
    pageSize?: number | null;
    keyword?: string | null;
    settlementOrderId?: number | null;
  }
): Promise<PaymentRecordListResult> {
  const page = Math.max(1, Number(params.page || 1));
  const pageSize = Math.min(100, Math.max(1, Number(params.pageSize || 20)));
  const offset = (page - 1) * pageSize;
  const keyword = toNullableString(params.keyword);
  const settlementOrderId =
    Number.isInteger(Number(params.settlementOrderId)) && Number(params.settlementOrderId) > 0
      ? Number(params.settlementOrderId)
      : null;

  const where: string[] = ["pr.user_id = ?"];
  const values: Array<number | string> = [userId];

  if (keyword) {
    where.push(
      "(pr.payment_no LIKE ? OR so.settlement_no LIKE ? OR co.contract_no LIKE ? OR pr.customer_name LIKE ?)"
    );
    values.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
  }
  if (settlementOrderId) {
    where.push("pr.settlement_order_id = ?");
    values.push(settlementOrderId);
  }

  const whereSql = where.join(" AND ");

  const countRows = (await prisma.$queryRawUnsafe(
    `
      SELECT COUNT(*) AS total
      FROM payment_records pr
      LEFT JOIN settlement_orders so ON so.id = pr.settlement_order_id
      LEFT JOIN contract_orders co ON co.id = pr.contract_id
      WHERE ${whereSql}
    `,
    ...values
  )) as Array<{ total: bigint | number }>;

  const rows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        pr.id,
        pr.payment_no AS paymentNo,
        pr.settlement_order_id AS settlementOrderId,
        so.settlement_no AS settlementNo,
        pr.contract_id AS contractId,
        co.contract_no AS contractNo,
        pr.customer_name AS customerName,
        pr.payment_date AS paymentDate,
        pr.payment_method AS paymentMethod,
        pr.amount,
        pr.account_name AS accountName,
        pr.account_no AS accountNo,
        pr.remark,
        pr.status,
        pr.created_at AS createdAt,
        pr.updated_at AS updatedAt
      FROM payment_records pr
      LEFT JOIN settlement_orders so ON so.id = pr.settlement_order_id
      LEFT JOIN contract_orders co ON co.id = pr.contract_id
      WHERE ${whereSql}
      ORDER BY pr.payment_date DESC, pr.id DESC
      LIMIT ? OFFSET ?
    `,
    ...values,
    pageSize,
    offset
  )) as PaymentRecordSqlRow[];

  return {
    items: rows.map(mapPaymentRecordRow),
    total: Number(countRows[0]?.total || 0),
    page,
    pageSize,
  };
}

export async function getPaymentRecordDetailById(
  userId: number,
  paymentRecordId: number
): Promise<PaymentRecordDetail | null> {
  const rows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        pr.id,
        pr.payment_no AS paymentNo,
        pr.settlement_order_id AS settlementOrderId,
        so.settlement_no AS settlementNo,
        pr.contract_id AS contractId,
        co.contract_no AS contractNo,
        pr.customer_name AS customerName,
        pr.payment_date AS paymentDate,
        pr.payment_method AS paymentMethod,
        pr.amount,
        pr.account_name AS accountName,
        pr.account_no AS accountNo,
        pr.remark,
        pr.status,
        pr.created_at AS createdAt,
        pr.updated_at AS updatedAt
      FROM payment_records pr
      LEFT JOIN settlement_orders so ON so.id = pr.settlement_order_id
      LEFT JOIN contract_orders co ON co.id = pr.contract_id
      WHERE pr.id = ? AND pr.user_id = ?
      LIMIT 1
    `,
    paymentRecordId,
    userId
  )) as PaymentRecordSqlRow[];

  const row = rows[0];
  if (!row) return null;

  const base = mapPaymentRecordRow(row);
  const settlement = await getSettlementOrderDetailById(userId, base.settlementOrderId);

  if (!settlement) {
    return {
      ...base,
      settlementTotalAmount: 0,
      settlementPaidAmount: 0,
      settlementUnpaidAmount: 0,
      settlementPaymentStatus: "UNPAID",
      settlementPriceMode: null,
      settlementPaymentProgress: 0,
      settlementPendingAmount: 0,
      acceptedShortfallAmount: 0,
      isShortfallAccepted: false,
      shortfallRemark: null,
      isOverpaid: false,
      overpaidAmount: 0,
      salesInvoiceRequired: false,
      salesInvoiceAmount: 0,
      salesInvoiceCumulativeAmount: 0,
      contractCustomerName: null,
      isSettlementMissing: true,
    };
  }

  const salesInvoiceRequired = settlement.priceMode === "INCLUDED";
  const salesInvoiceAmount = salesInvoiceRequired && base.status === "POSTED" ? Number(base.amount || 0) : 0;
  const salesInvoiceCumulativeAmount = salesInvoiceRequired
    ? Number(settlement.paymentSummary.paidAmount || 0)
    : 0;

  return {
    ...base,
    settlementTotalAmount: Number(settlement.totalAmount || 0),
    settlementPaidAmount: Number(settlement.paymentSummary.paidAmount || 0),
    settlementUnpaidAmount: Number(settlement.paymentSummary.unpaidAmount || 0),
    settlementPaymentStatus: settlement.paymentSummary.paymentStatus,
    settlementPriceMode: settlement.priceMode,
    settlementPaymentProgress: Number(settlement.paymentSummary.paymentProgress || 0),
    settlementPendingAmount: Number(settlement.paymentSummary.pendingAmount || 0),
    acceptedShortfallAmount: Number(settlement.paymentSummary.acceptedShortfallAmount || 0),
    isShortfallAccepted: Boolean(settlement.paymentSummary.isShortfallAccepted),
    shortfallRemark: settlement.paymentSummary.shortfallRemark || null,
    isOverpaid: settlement.paymentSummary.isOverpaid,
    overpaidAmount: settlement.paymentSummary.overpaidAmount,
    salesInvoiceRequired,
    salesInvoiceAmount,
    salesInvoiceCumulativeAmount,
    contractCustomerName: settlement.customerName,
    isSettlementMissing: false,
  };
}

export async function createPaymentRecord(userId: number, payload: CreatePaymentRecordPayload) {
  const settlementOrderId = Number(payload.settlementOrderId);
  if (!Number.isInteger(settlementOrderId) || settlementOrderId <= 0) {
    throw new Error("结算单ID无效");
  }

  const settlement = await assertSettlementOrder(userId, settlementOrderId);
  const paymentDate = parsePaymentDate(payload.paymentDate);
  const amount = parseAmount(payload.amount);
  const paymentMethod = normalizePaymentMethod(payload.paymentMethod);
  const status = normalizePaymentStatus(payload.status);
  const accountName = toNullableString(payload.accountName);
  const accountNo = toNullableString(payload.accountNo);
  const remark = toNullableString(payload.remark);
  const now = new Date();

  let paymentRecordId = 0;
  await prisma.$transaction(async (tx) => {
    const paymentNo = await generatePaymentNo(tx, now);
    await tx.$executeRawUnsafe(
      `
        INSERT INTO payment_records (
          payment_no,
          settlement_order_id,
          contract_id,
          user_id,
          customer_name,
          payment_date,
          payment_method,
          amount,
          account_name,
          account_no,
          remark,
          status,
          created_at,
          updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
      `,
      paymentNo,
      settlementOrderId,
      settlement.contractId,
      userId,
      settlement.customerName,
      paymentDate,
      paymentMethod,
      amount,
      accountName,
      accountNo,
      remark,
      status
    );

    const idRows = (await tx.$queryRawUnsafe(
      `
        SELECT id
        FROM payment_records
        WHERE payment_no = ?
        LIMIT 1
      `,
      paymentNo
    )) as Array<{ id: number }>;
    paymentRecordId = Number(idRows[0]?.id || 0);
    if (!paymentRecordId) {
      throw new Error("回款单创建失败");
    }

    await reconcileSettlementPayments(userId, settlementOrderId, tx);
  });

  const created = await getPaymentRecordDetailById(userId, paymentRecordId);
  if (!created) {
    throw new Error("回款单创建失败");
  }
  return created;
}

export async function updatePaymentRecord(
  userId: number,
  paymentRecordId: number,
  payload: UpdatePaymentRecordPayload
) {
  const existing = await getPaymentRecordDetailById(userId, paymentRecordId);
  if (!existing) {
    throw new Error("回款单不存在");
  }

  const paymentDate =
    payload.paymentDate === undefined
      ? new Date(existing.paymentDate)
      : parsePaymentDate(payload.paymentDate);
  const amount = payload.amount === undefined ? existing.amount : parseAmount(payload.amount);
  const paymentMethod =
    payload.paymentMethod === undefined
      ? existing.paymentMethod
      : normalizePaymentMethod(payload.paymentMethod);
  const status =
    payload.status === undefined ? existing.status : normalizePaymentStatus(payload.status);
  const accountName =
    payload.accountName === undefined ? existing.accountName : toNullableString(payload.accountName);
  const accountNo =
    payload.accountNo === undefined ? existing.accountNo : toNullableString(payload.accountNo);
  const remark = payload.remark === undefined ? existing.remark : toNullableString(payload.remark);

  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(
      `
        UPDATE payment_records
        SET
          payment_date = ?,
          payment_method = ?,
          amount = ?,
          account_name = ?,
          account_no = ?,
          remark = ?,
          status = ?,
          updated_at = NOW()
        WHERE id = ? AND user_id = ?
      `,
      paymentDate,
      paymentMethod,
      amount,
      accountName,
      accountNo,
      remark,
      status,
      paymentRecordId,
      userId
    );

    await reconcileSettlementPayments(userId, existing.settlementOrderId, tx);
  });

  const updated = await getPaymentRecordDetailById(userId, paymentRecordId);
  if (!updated) {
    throw new Error("回款单更新失败");
  }
  return updated;
}

export async function deletePaymentRecord(userId: number, paymentRecordId: number) {
  const rows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        id,
        settlement_order_id AS settlementOrderId
      FROM payment_records
      WHERE id = ? AND user_id = ?
      LIMIT 1
    `,
    paymentRecordId,
    userId
  )) as Array<{ id: number; settlementOrderId: number }>;

  const existing = rows[0];
  if (!existing) {
    throw new Error("回款单不存在");
  }

  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(
      `
        DELETE FROM payment_records
        WHERE id = ? AND user_id = ?
      `,
      paymentRecordId,
      userId
    );

    const settlementRows = (await tx.$queryRawUnsafe(
      `
        SELECT id
        FROM settlement_orders
        WHERE id = ? AND user_id = ?
        LIMIT 1
      `,
      existing.settlementOrderId,
      userId
    )) as Array<{ id: number }>;

    if (settlementRows[0]?.id) {
      await reconcileSettlementPayments(userId, existing.settlementOrderId, tx);
    }
  });

  return { id: paymentRecordId, settlementOrderId: existing.settlementOrderId };
}

export async function reversePaymentRecord(userId: number, paymentRecordId: number, reason?: string | null) {
  const existing = await getPaymentRecordDetailById(userId, paymentRecordId);
  if (!existing) {
    throw new Error("回款单不存在");
  }
  if (existing.status === "DRAFT") {
    throw new Error("草稿回款单请直接删除，无需冲销");
  }
  if (existing.status === "REVERSED") {
    throw new Error("该回款单已冲销");
  }
  const actionReason = String(reason || "").trim();
  if (!actionReason) {
    throw new Error("冲销原因不能为空");
  }
  const nextRemark = appendActionReason(existing.remark, "冲销原因", actionReason);

  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(
      `
        UPDATE payment_records
        SET status = 'REVERSED',
            remark = ?,
            updated_at = NOW()
        WHERE id = ? AND user_id = ?
      `,
      nextRemark,
      paymentRecordId,
      userId
    );

    const settlementRows = (await tx.$queryRawUnsafe(
      `
        SELECT id
        FROM settlement_orders
        WHERE id = ? AND user_id = ?
        LIMIT 1
      `,
      existing.settlementOrderId,
      userId
    )) as Array<{ id: number }>;

    if (settlementRows[0]?.id) {
      await reconcileSettlementPayments(userId, existing.settlementOrderId, tx);
    }
  });

  const updated = await getPaymentRecordDetailById(userId, paymentRecordId);
  if (!updated) {
    throw new Error("回款单冲销失败");
  }
  return updated;
}
