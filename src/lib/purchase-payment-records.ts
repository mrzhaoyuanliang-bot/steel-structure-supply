import { parseBusinessDate, toBusinessIsoString } from "@/lib/date";
import { getPurchaseOrderDetail } from "@/lib/purchase-orders";
import { prisma } from "@/lib/prisma";
import type { PaymentMethod, PaymentRecordStatus } from "@/types/payment-record";
import type {
  CreatePurchasePaymentRecordPayload,
  PurchasePaymentRecordDetail,
  PurchasePaymentRecordListRow,
  UpdatePurchasePaymentRecordPayload,
} from "@/types/purchase-payment-record";

type SqlDateValue = Date | string;

type PurchasePaymentRecordSqlRow = {
  id: number;
  paymentNo: string;
  purchaseOrderId: number;
  purchaseNo: string | null;
  contractId: number | null;
  contractNo: string | null;
  supplierName: string | null;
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

function formatDatePrefix(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}${month}${day}`;
}

function normalizePaymentMethod(value: unknown): PaymentMethod {
  if (value === "BANK_TRANSFER" || value === "WECHAT" || value === "ALIPAY" || value === "CASH") {
    return value;
  }
  return "OTHER";
}

function normalizePaymentStatus(value: unknown): PaymentRecordStatus {
  if (value === "DRAFT") return "DRAFT";
  if (value === "REVERSED") return "REVERSED";
  return "POSTED";
}

function mapRow(row: PurchasePaymentRecordSqlRow): PurchasePaymentRecordListRow {
  return {
    id: Number(row.id),
    paymentNo: String(row.paymentNo || "").trim(),
    purchaseOrderId: Number(row.purchaseOrderId),
    purchaseNo: toNullableString(row.purchaseNo),
    contractId: row.contractId == null ? null : Number(row.contractId),
    contractNo: toNullableString(row.contractNo),
    supplierName: toNullableString(row.supplierName),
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
  const prefix = `FK${formatDatePrefix(now)}`;
  const rows = (await tx.$queryRawUnsafe(
    `
      SELECT payment_no AS paymentNo
      FROM purchase_payment_records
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
    throw new Error("付款金额必须大于 0");
  }
  return round2(amount);
}

function parsePaymentDate(value: unknown) {
  const text = toNullableString(value);
  if (!text) {
    throw new Error("付款日期不能为空");
  }
  const date = parseBusinessDate(text);
  if (!date) {
    throw new Error("付款日期格式不正确");
  }
  return date;
}

async function assertPurchaseOrder(userId: number, purchaseOrderId: number) {
  const detail = await getPurchaseOrderDetail(userId, purchaseOrderId);
  if (!detail) {
    throw new Error("关联进货单不存在");
  }
  return detail;
}

async function getPurchasePaymentAggregate(purchaseOrderId: number) {
  const rows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        COALESCE(SUM(CASE WHEN status = 'POSTED' THEN amount ELSE 0 END), 0) AS paidAmount
      FROM purchase_payment_records
      WHERE purchase_order_id = ?
    `,
    purchaseOrderId
  )) as Array<{ paidAmount: string | number | null }>;
  return {
    paidAmount: round2(Number(rows[0]?.paidAmount || 0)),
  };
}

function computeSummary(params: {
  cargoAmount: number;
  feeAmount: number;
  paidAmount: number;
  acceptedShortfallAmount?: number;
}) {
  const payableTotalAmount = round2(params.cargoAmount + params.feeAmount);
  const acceptedShortfallAmount = Math.max(0, round2(Number(params.acceptedShortfallAmount || 0)));
  const effectivePaidAmount = round2(params.paidAmount + acceptedShortfallAmount);
  const pendingAmount = round2(Math.max(0, payableTotalAmount - params.paidAmount));
  const unpaidAmount = round2(Math.max(0, payableTotalAmount - effectivePaidAmount));
  const overpaidAmount =
    params.paidAmount > payableTotalAmount ? round2(params.paidAmount - payableTotalAmount) : 0;
  const paymentProgress =
    payableTotalAmount > 0
      ? Math.min(100, round2((effectivePaidAmount / payableTotalAmount) * 100))
      : 0;
  const paymentStatus =
    effectivePaidAmount <= 0
      ? "UNPAID"
      : effectivePaidAmount < payableTotalAmount
        ? "PARTIAL"
        : "PAID";
  return {
    payableTotalAmount,
    effectivePaidAmount,
    pendingAmount,
    unpaidAmount,
    overpaidAmount,
    paymentProgress,
    paymentStatus,
    acceptedShortfallAmount,
  } as const;
}

export async function getPurchasePaymentRecordDetailById(
  userId: number,
  paymentRecordId: number
): Promise<PurchasePaymentRecordDetail | null> {
  const rows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        ppr.id,
        ppr.payment_no AS paymentNo,
        ppr.purchase_order_id AS purchaseOrderId,
        po.purchase_no AS purchaseNo,
        ppr.contract_id AS contractId,
        ho.contract_no_snapshot AS contractNo,
        ppr.supplier_name AS supplierName,
        ppr.payment_date AS paymentDate,
        ppr.payment_method AS paymentMethod,
        ppr.amount,
        ppr.account_name AS accountName,
        ppr.account_no AS accountNo,
        ppr.remark,
        ppr.status,
        ppr.created_at AS createdAt,
        ppr.updated_at AS updatedAt
      FROM purchase_payment_records ppr
      LEFT JOIN purchase_orders po ON po.id = ppr.purchase_order_id
      LEFT JOIN hold_orders ho ON ho.id = po.hold_order_id
      WHERE ppr.id = ? AND ppr.user_id = ?
      LIMIT 1
    `,
    paymentRecordId,
    userId
  )) as PurchasePaymentRecordSqlRow[];

  const row = rows[0];
  if (!row) return null;

  const base = mapRow(row);
  const purchase = await getPurchaseOrderDetail(userId, base.purchaseOrderId);
  if (!purchase) {
    return {
      ...base,
      payableCargoAmount: 0,
      payableFeeAmount: 0,
      payableTotalAmount: 0,
      paidAmount: 0,
      effectivePaidAmount: 0,
      pendingAmount: 0,
      unpaidAmount: 0,
      paymentProgress: 0,
      paymentStatus: "UNPAID",
      acceptedShortfallAmount: 0,
      shortfallRemark: null,
      shortfallClosedAt: null,
      isOverpaid: false,
      overpaidAmount: 0,
      taxMode: null,
      isPurchaseOrderMissing: true,
    };
  }

  const cargoAmount = round2(Number(purchase.order.totalAmount || 0));
  const feeAmount = round2(
    purchase.order.fees.reduce((sum, fee) => sum + Number(fee.amount || 0), 0)
  );
  const aggregate = await getPurchasePaymentAggregate(base.purchaseOrderId);
  const summary = computeSummary({
    cargoAmount,
    feeAmount,
    paidAmount: aggregate.paidAmount,
    acceptedShortfallAmount: purchase.order.acceptedShortfallAmount,
  });

  return {
    ...base,
    payableCargoAmount: cargoAmount,
    payableFeeAmount: feeAmount,
    payableTotalAmount: summary.payableTotalAmount,
    paidAmount: aggregate.paidAmount,
    effectivePaidAmount: summary.effectivePaidAmount,
    pendingAmount: summary.pendingAmount,
    unpaidAmount: summary.unpaidAmount,
    paymentProgress: summary.paymentProgress,
    paymentStatus: summary.paymentStatus,
    acceptedShortfallAmount: summary.acceptedShortfallAmount,
    shortfallRemark: purchase.order.shortfallRemark,
    shortfallClosedAt: purchase.order.shortfallClosedAt,
    isOverpaid: summary.overpaidAmount > 0,
    overpaidAmount: summary.overpaidAmount,
    taxMode: purchase.order.taxMode,
    isPurchaseOrderMissing: false,
  };
}

export async function listPurchasePaymentRecordsByUser(
  userId: number,
  params?: { purchaseOrderId?: number | null; contractId?: number | null }
) {
  const purchaseOrderId =
    Number.isInteger(Number(params?.purchaseOrderId)) && Number(params?.purchaseOrderId) > 0
      ? Number(params?.purchaseOrderId)
      : null;
  const contractId =
    Number.isInteger(Number(params?.contractId)) && Number(params?.contractId) > 0
      ? Number(params?.contractId)
      : null;

  const rows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        ppr.id,
        ppr.payment_no AS paymentNo,
        ppr.purchase_order_id AS purchaseOrderId,
        po.purchase_no AS purchaseNo,
        ppr.contract_id AS contractId,
        ho.contract_no_snapshot AS contractNo,
        ppr.supplier_name AS supplierName,
        ppr.payment_date AS paymentDate,
        ppr.payment_method AS paymentMethod,
        ppr.amount,
        ppr.account_name AS accountName,
        ppr.account_no AS accountNo,
        ppr.remark,
        ppr.status,
        ppr.created_at AS createdAt,
        ppr.updated_at AS updatedAt
      FROM purchase_payment_records ppr
      LEFT JOIN purchase_orders po ON po.id = ppr.purchase_order_id
      LEFT JOIN hold_orders ho ON ho.id = po.hold_order_id
      WHERE ppr.user_id = ?
        AND (? IS NULL OR ppr.purchase_order_id = ?)
        AND (? IS NULL OR ppr.contract_id = ?)
      ORDER BY ppr.payment_date DESC, ppr.id DESC
    `,
    userId,
    purchaseOrderId,
    purchaseOrderId,
    contractId,
    contractId
  )) as PurchasePaymentRecordSqlRow[];

  return rows.map(mapRow);
}

export async function createPurchasePaymentRecord(
  userId: number,
  payload: CreatePurchasePaymentRecordPayload
) {
  const purchaseOrderId = Number(payload.purchaseOrderId || 0);
  if (!Number.isInteger(purchaseOrderId) || purchaseOrderId <= 0) {
    throw new Error("进货单 ID 无效");
  }

  const purchase = await assertPurchaseOrder(userId, purchaseOrderId);
  const paymentDate = parsePaymentDate(payload.paymentDate);
  const amount = parseAmount(payload.amount);
  const paymentMethod = normalizePaymentMethod(payload.paymentMethod);
  const status = normalizePaymentStatus(payload.status);
  const supplierName = purchase.order.supplierNameSnapshot || "待填写供应商";
  const now = new Date();

  const recordId = await prisma.$transaction(async (tx) => {
    const paymentNo = await generatePaymentNo(tx, now);
    await tx.$executeRawUnsafe(
      `
        INSERT INTO purchase_payment_records (
          payment_no,
          purchase_order_id,
          contract_id,
          user_id,
          supplier_name,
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
      purchaseOrderId,
      purchase.order.contractId,
      userId,
      supplierName,
      paymentDate,
      paymentMethod,
      amount,
      toNullableString(payload.accountName),
      toNullableString(payload.accountNo),
      toNullableString(payload.remark),
      status
    );
    const rows = (await tx.$queryRawUnsafe(`SELECT LAST_INSERT_ID() AS id`)) as Array<{
      id: bigint | number;
    }>;
    return Number(rows[0]?.id || 0);
  });

  const created = await getPurchasePaymentRecordDetailById(userId, recordId);
  if (!created) {
    throw new Error("付款单创建失败");
  }
  return created;
}

export async function updatePurchasePaymentRecord(
  userId: number,
  paymentRecordId: number,
  payload: UpdatePurchasePaymentRecordPayload
) {
  const existing = await getPurchasePaymentRecordDetailById(userId, paymentRecordId);
  if (!existing) {
    throw new Error("付款单不存在");
  }
  if (existing.status === "REVERSED") {
    throw new Error("已冲销付款单不可修改");
  }

  const paymentDate =
    payload.paymentDate === undefined
      ? parsePaymentDate(existing.paymentDate)
      : parsePaymentDate(payload.paymentDate);
  const paymentMethod =
    payload.paymentMethod === undefined
      ? existing.paymentMethod
      : normalizePaymentMethod(payload.paymentMethod);
  const amount = payload.amount === undefined ? existing.amount : parseAmount(payload.amount);
  const status =
    payload.status === undefined ? existing.status : normalizePaymentStatus(payload.status);

  await prisma.$executeRawUnsafe(
    `
      UPDATE purchase_payment_records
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
    toNullableString(payload.accountName) ?? existing.accountName,
    toNullableString(payload.accountNo) ?? existing.accountNo,
    payload.remark === undefined ? existing.remark : toNullableString(payload.remark),
    status,
    paymentRecordId,
    userId
  );

  const updated = await getPurchasePaymentRecordDetailById(userId, paymentRecordId);
  if (!updated) {
    throw new Error("付款单更新失败");
  }
  return updated;
}

export async function deletePurchasePaymentRecord(userId: number, paymentRecordId: number) {
  const existing = await getPurchasePaymentRecordDetailById(userId, paymentRecordId);
  if (!existing) {
    throw new Error("付款单不存在");
  }

  await prisma.$executeRawUnsafe(
    `
      DELETE FROM purchase_payment_records
      WHERE id = ? AND user_id = ?
    `,
    paymentRecordId,
    userId
  );

  return { ok: true, purchaseOrderId: existing.purchaseOrderId };
}
