import { prisma } from "@/lib/prisma";
import { getPurchaseOrderDetail } from "@/lib/purchase-orders";
import { getSettlementOrderDetailById } from "@/lib/settlement-orders";
import type {
  ContractProfitSummary,
  ProfitFeeDetail,
  ProfitFeeInput,
  ProfitFeeType,
  ProfitOrderPaymentStatus,
} from "@/types/profit";

type ProfitFeeSqlRow = {
  id: number;
  contractOrderId: number;
  feeType: string;
  amount: string | number | null;
  remark: string | null;
  sortOrder: number | null;
  createdAt: Date;
  updatedAt: Date;
};

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

function toNullableNumber(value: unknown) {
  if (value == null || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function toNullableString(value: unknown) {
  const text = String(value ?? "").trim();
  return text || null;
}

function isMissingColumnOrTable(error: unknown) {
  const message = error instanceof Error ? error.message : String(error || "");
  return (
    message.includes("Unknown column") ||
    message.includes("doesn't exist") ||
    message.includes("does not exist") ||
    message.includes("Table")
  );
}

function aggregatePaymentStatus(values: ProfitOrderPaymentStatus[]) {
  if (values.length === 0) return "未生成";
  if (values.every((value) => value === "PAID")) return "已完成";
  if (values.some((value) => value === "PARTIAL" || value === "PAID")) return "进行中";
  return "未开始";
}

function resolveAggregatePaymentStatus<
  T extends { paymentStatus: ProfitOrderPaymentStatus; totalAmount: number },
>(rows: T[]) {
  const effectiveRows = rows.filter((row) => Number(row.totalAmount || 0) > 0.0001);
  return aggregatePaymentStatus(
    (effectiveRows.length > 0 ? effectiveRows : rows).map((row) => row.paymentStatus)
  );
}

function getResultTone(value: number) {
  if (value > 0.0001) return "profit" as const;
  if (value < -0.0001) return "loss" as const;
  return "flat" as const;
}

function normalizeProfitFeeType(value: unknown): ProfitFeeType {
  if (
    value === "SHORT_HAUL" ||
    value === "PROCESSING" ||
    value === "PROCESSING_REBATE" ||
    value === "DELIVERY" ||
    value === "TAX" ||
    value === "INPUT_TAX_CREDIT" ||
    value === "OUTPUT_INVOICE_COST"
  ) {
    return value;
  }
  return "OTHER";
}

function getProfitFeeSignedAmount(
  fee: Pick<ProfitFeeInput | ProfitFeeDetail, "feeType" | "amount">
) {
  const amount = Number(fee.amount || 0);
  return fee.feeType === "PROCESSING_REBATE" || fee.feeType === "INPUT_TAX_CREDIT"
    ? -amount
    : amount;
}

function mapProfitFeeRow(row: ProfitFeeSqlRow): ProfitFeeDetail {
  return {
    id: Number(row.id),
    contractOrderId: Number(row.contractOrderId),
    feeType: normalizeProfitFeeType(row.feeType),
    amount: toNullableNumber(row.amount),
    remark: toNullableString(row.remark),
    sortOrder: Number(row.sortOrder || 0),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function listContractProfitFees(contractId: number) {
  try {
    const rows = (await prisma.$queryRawUnsafe(
      `
        SELECT
          id,
          contract_order_id AS contractOrderId,
          fee_type AS feeType,
          amount,
          remark,
          sort_order AS sortOrder,
          created_at AS createdAt,
          updated_at AS updatedAt
        FROM contract_profit_fees
        WHERE contract_order_id = ?
        ORDER BY sort_order ASC, id ASC
      `,
      contractId
    )) as ProfitFeeSqlRow[];
    return rows.map(mapProfitFeeRow);
  } catch (error) {
    if (isMissingColumnOrTable(error)) return [];
    throw error;
  }
}

function normalizeProfitFeeInput(input: ProfitFeeInput, index: number): ProfitFeeInput {
  return {
    id: input.id,
    feeType: normalizeProfitFeeType(input.feeType),
    amount: toNullableNumber(input.amount),
    remark: toNullableString(input.remark),
    sortOrder: Number.isInteger(input.sortOrder) ? Number(input.sortOrder) : index,
  };
}

export async function saveContractProfitFees(
  userId: number,
  contractId: number,
  fees: ProfitFeeInput[]
) {
  const contract = await prisma.contractOrder.findFirst({
    where: { id: contractId, userId },
    select: { id: true },
  });

  if (!contract) {
    throw new Error("合同不存在");
  }

  const normalizedFees = fees
    .map(normalizeProfitFeeInput)
    .filter((fee) => fee.amount != null || fee.remark || fee.feeType);

  try {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        `
          DELETE FROM contract_profit_fees
          WHERE contract_order_id = ?
        `,
        contractId
      );

      for (const [index, fee] of normalizedFees.entries()) {
        await tx.$executeRawUnsafe(
          `
            INSERT INTO contract_profit_fees (
              contract_order_id,
              fee_type,
              amount,
              remark,
              sort_order,
              created_at,
              updated_at
            ) VALUES (?, ?, ?, ?, ?, NOW(), NOW())
          `,
          contractId,
          fee.feeType,
          fee.amount == null ? null : Number(fee.amount),
          fee.remark || null,
          Number.isInteger(fee.sortOrder) ? Number(fee.sortOrder) : index
        );
      }
    });
  } catch (error) {
    if (isMissingColumnOrTable(error)) {
      throw new Error("利润费用表尚未创建，请先执行 SQL DDL");
    }
    throw error;
  }
}

export async function getContractProfitSummary(
  userId: number,
  contractId: number
): Promise<ContractProfitSummary | null> {
  const contract = await prisma.contractOrder.findFirst({
    where: { id: contractId, userId },
    select: {
      id: true,
      contractNo: true,
      customerName: true,
      buyerName: true,
      updatedAt: true,
    },
  });

  if (!contract) return null;

  const [settlementRefs, purchaseRefs, fees] = await Promise.all([
    prisma.settlementOrder.findMany({
      where: {
        userId,
        OR: [{ contractId }, { deliveryOrder: { contractOrderId: contractId } }],
      },
      select: { id: true },
      distinct: ["id"],
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    }),
    prisma.purchaseOrder.findMany({
      where: { userId, contractId },
      select: { id: true },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    }),
    listContractProfitFees(contractId),
  ]);

  const [settlementDetails, purchaseDetails] = await Promise.all([
    Promise.all(
      settlementRefs.map(async (row) => getSettlementOrderDetailById(userId, Number(row.id)))
    ),
    Promise.all(purchaseRefs.map(async (row) => getPurchaseOrderDetail(userId, Number(row.id)))),
  ]);

  const settlements = settlementDetails.filter((row): row is NonNullable<typeof row> =>
    Boolean(row)
  );
  const purchases = purchaseDetails.filter((row): row is NonNullable<typeof row> => Boolean(row));

  const settlementOrders = settlements.map((detail) => ({
    id: detail.id,
    settlementNo: detail.settlementNo,
    customerName: detail.customerName,
    priceMode: detail.priceMode,
    cargoAmount: round2(Number(detail.cargoAmount || 0)),
    totalFees: round2(Number(detail.totalFees || 0)),
    totalAmount: round2(Number(detail.totalAmount || 0)),
    paidAmount: round2(Number(detail.paymentSummary.paidAmount || 0)),
    effectivePaidAmount: round2(Number(detail.paymentSummary.effectivePaidAmount || 0)),
    unpaidAmount: round2(Number(detail.paymentSummary.unpaidAmount || 0)),
    acceptedShortfallAmount: round2(Number(detail.paymentSummary.acceptedShortfallAmount || 0)),
    paymentStatus: detail.paymentSummary.paymentStatus,
    updatedAt: detail.updatedAt,
    href: `/favorites/settlement-orders/${detail.id}`,
  }));

  const purchaseOrders = purchases.map(({ order }) => {
    const totalFees = round2(order.fees.reduce((sum, fee) => sum + Number(fee.amount || 0), 0));
    return {
      id: order.id,
      purchaseNo: order.purchaseNo,
      supplierName: order.supplierNameSnapshot,
      taxMode: order.taxMode,
      cargoAmount: round2(Number(order.totalAmount || 0)),
      totalFees,
      totalAmount: round2(Number(order.totalAmount || 0) + totalFees),
      paidAmount: round2(Number(order.paidAmount || 0)),
      effectivePaidAmount: round2(Number(order.effectivePaidAmount || 0)),
      unpaidAmount: round2(Number(order.unpaidAmount || 0)),
      acceptedShortfallAmount: round2(Number(order.acceptedShortfallAmount || 0)),
      paymentStatus: order.paymentStatus,
      updatedAt: order.updatedAt,
      href: `/favorites/payables/${order.id}`,
    };
  });

  const sales = settlementOrders.reduce(
    (acc, item) => ({
      orderCount: acc.orderCount + 1,
      cargoAmount: round2(acc.cargoAmount + item.cargoAmount),
      totalFees: round2(acc.totalFees + item.totalFees),
      totalAmount: round2(acc.totalAmount + item.totalAmount),
      paidAmount: round2(acc.paidAmount + item.paidAmount),
      effectivePaidAmount: round2(acc.effectivePaidAmount + item.effectivePaidAmount),
      unpaidAmount: round2(acc.unpaidAmount + item.unpaidAmount),
      acceptedShortfallAmount: round2(acc.acceptedShortfallAmount + item.acceptedShortfallAmount),
    }),
    {
      orderCount: 0,
      cargoAmount: 0,
      totalFees: 0,
      totalAmount: 0,
      paidAmount: 0,
      effectivePaidAmount: 0,
      unpaidAmount: 0,
      acceptedShortfallAmount: 0,
    }
  );

  const purchase = purchaseOrders.reduce(
    (acc, item) => ({
      orderCount: acc.orderCount + 1,
      cargoAmount: round2(acc.cargoAmount + item.cargoAmount),
      totalFees: round2(acc.totalFees + item.totalFees),
      totalAmount: round2(acc.totalAmount + item.totalAmount),
      paidAmount: round2(acc.paidAmount + item.paidAmount),
      effectivePaidAmount: round2(acc.effectivePaidAmount + item.effectivePaidAmount),
      unpaidAmount: round2(acc.unpaidAmount + item.unpaidAmount),
      acceptedShortfallAmount: round2(acc.acceptedShortfallAmount + item.acceptedShortfallAmount),
    }),
    {
      orderCount: 0,
      cargoAmount: 0,
      totalFees: 0,
      totalAmount: 0,
      paidAmount: 0,
      effectivePaidAmount: 0,
      unpaidAmount: 0,
      acceptedShortfallAmount: 0,
    }
  );

  const expenseAmount = round2(fees.reduce((sum, fee) => sum + getProfitFeeSignedAmount(fee), 0));
  const bookProfit = round2(sales.totalAmount - purchase.totalAmount);
  const netProfit = round2(bookProfit - expenseAmount);
  const cashNetAmount = round2(sales.paidAmount - purchase.paidAmount);
  const closingNetAmount = round2(sales.effectivePaidAmount - purchase.effectivePaidAmount);
  const pendingNetAmount = round2(sales.unpaidAmount - purchase.unpaidAmount);
  const tone = getResultTone(netProfit);
  const latestUpdatedAt = [
    contract.updatedAt.toISOString(),
    ...settlementOrders.map((item) => item.updatedAt),
    ...purchaseOrders.map((item) => item.updatedAt),
    ...fees.map((item) => item.updatedAt),
  ]
    .sort()
    .at(-1);

  return {
    contractId: contract.id,
    contractNo: contract.contractNo,
    customerName: contract.customerName,
    buyerName: contract.buyerName,
    updatedAt: latestUpdatedAt || contract.updatedAt.toISOString(),
    sales: {
      ...sales,
      paymentStatusLabel: resolveAggregatePaymentStatus(settlementOrders),
    },
    purchase: {
      ...purchase,
      paymentStatusLabel: resolveAggregatePaymentStatus(purchaseOrders),
    },
    profitFees: {
      itemCount: fees.length,
      totalAmount: expenseAmount,
    },
    result: {
      statusLabel:
        sales.orderCount > 0 && purchase.orderCount > 0
          ? tone === "profit"
            ? "净盈利"
            : tone === "loss"
              ? "净亏损"
              : "净持平"
          : "待形成完整链路",
      tone,
      bookProfit,
      bookProfitRate: sales.totalAmount > 0 ? round2((bookProfit / sales.totalAmount) * 100) : null,
      netProfit,
      netProfitRate: sales.totalAmount > 0 ? round2((netProfit / sales.totalAmount) * 100) : null,
      expenseAmount,
      cashNetAmount,
      closingNetAmount,
      pendingNetAmount,
    },
    fees,
    settlementOrders,
    purchaseOrders,
  };
}
