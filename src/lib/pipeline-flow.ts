// src/lib/pipeline-flow.ts

import { formatDateTimeInShanghai } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import { getAdminBillingOverview } from "@/lib/admin-billing";
import type {
  PipelineDocumentType,
  PipelineFlow,
  PipelineNextAction,
  PipelineNextActionKey,
  PipelineNode,
  PipelineNodeState,
  PipelinePreviewTarget,
  PipelineStageKey,
} from "@/types/pipeline-flow";

const MAIN_STAGE_ORDER: PipelineStageKey[] = ["contract", "hold", "inventory", "loading"];
const SALES_BRANCH_STAGE_ORDER: PipelineStageKey[] = [
  "delivery",
  "settlement",
  "payment",
  "salesInvoice",
];
const PURCHASE_BRANCH_STAGE_ORDER: PipelineStageKey[] = [
  "purchase",
  "payable",
  "purchasePayment",
  "invoice",
];
const PROFIT_STAGE_ORDER: PipelineStageKey[] = ["profit"];

const STAGE_LABELS: Record<PipelineStageKey, string> = {
  contract: "合同",
  hold: "留货",
  inventory: "库存",
  loading: "装车",
  delivery: "发货",
  settlement: "结算",
  payment: "收款",
  salesInvoice: "应开发票",
  purchase: "进货单",
  payable: "应付货款",
  purchasePayment: "付款",
  invoice: "应收发票",
  profit: "利润",
};

type ContractRef = {
  id: number;
  userId: number;
  ownerPhone: string | null;
  contractNo: string;
  customerName: string | null;
  buyerName: string | null;
  totalAmount: number | null;
  closeType: string | null;
  updatedAt: Date;
};

type HoldRef = {
  id: number;
  contractOrderId: number | null;
  createdAt: Date;
};

type LoadingRef = {
  id: number;
  holdOrderId: number | null;
  contractOrderId: number | null;
  createdAt: Date;
};

type InventoryRef = {
  id: number;
  contractId: number | null;
  holdOrderId: number | null;
  createdAt: Date;
};

type PurchaseRef = {
  id: number;
  contractId: number | null;
  holdOrderId: number | null;
  sourceLoadingOrderId: number | null;
  inventoryId: number | null;
  supplierNameSnapshot: string | null;
  status: string | null;
  taxMode: string | null;
  qty: number | null;
  weight: number | null;
  unit: string | null;
  totalAmount: number | null;
  paidAmount: number | null;
  acceptedShortfallAmount: number | null;
  paymentStatus: "UNPAID" | "PARTIAL" | "PAID";
  createdAt: Date;
  updatedAt: Date;
};

type PurchaseSummaryRef = {
  orderCount: number;
  paymentRecordCount: number;
  totalAmount: number;
  supplierName: string | null;
  totalQuantity: number | null;
  totalWeightTon: number | null;
  quantityUnit: string | null;
  paidAmount: number;
  unpaidAmount: number;
  paymentStatus: "UNPAID" | "PARTIAL" | "PAID";
  invoiceRequiredOrderCount: number;
  invoiceRequiredAmount: number;
};

type DeliveryRef = {
  id: number;
  deliveryNo: string;
  holdOrderId: number | null;
  contractOrderId: number | null;
  updatedAt: Date;
  loadingOrderIds: number[];
};

type SettlementRef = {
  id: number;
  deliveryOrderId: number;
  contractId: number | null;
  status: string | null;
  priceMode: string | null;
  paymentStatus: string;
  paidAmount: number | null;
  totalAmount: number | null;
  acceptedShortfallAmount: number | null;
  updatedAt: Date;
};

type PaymentRef = {
  id: number;
  settlementOrderId: number | null;
  contractId: number | null;
  paymentType: string | null;
  status: string | null;
  createdAt: Date;
  updatedAt: Date;
};

type PurchasePaymentRef = {
  id: number;
  purchaseOrderId: number;
  createdAt: Date;
  updatedAt: Date;
};

type FlowPreviewTarget = PipelinePreviewTarget | null;

type FlowContext = {
  contract: ContractRef | null;
  hold: HoldRef | null;
  inventory: InventoryRef | null;
  purchase: PurchaseRef | null;
  purchaseSummary: PurchaseSummaryRef | null;
  loading: LoadingRef | null;
  delivery: DeliveryRef | null;
  settlement: SettlementRef | null;
  payment: PaymentRef | null;
  purchasePayment: PurchasePaymentRef | null;
  currentStageKey: PipelineStageKey;
  previewTarget: FlowPreviewTarget;
};

type ResolvePipelineFlowParams = {
  userId: number;
  docType: PipelineDocumentType;
  docId: number;
  previewTarget?: FlowPreviewTarget;
};

function toNumber(value: unknown) {
  if (value == null) return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

function formatPipelineAmount(value: number | null) {
  return new Intl.NumberFormat("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

function formatPipelineNumber(value: number | null, maximumFractionDigits = 3) {
  if (value == null || value <= 0) return null;
  return new Intl.NumberFormat("zh-CN", {
    maximumFractionDigits,
  }).format(value);
}

function buildPipelinePurchaseQuantityText(summary: PurchaseSummaryRef | null) {
  if (!summary) return null;
  const pieces =
    summary.totalQuantity != null && summary.quantityUnit
      ? `${formatPipelineNumber(summary.totalQuantity, 3)}${summary.quantityUnit}`
      : null;
  const weight =
    summary.totalWeightTon != null ? `${formatPipelineNumber(summary.totalWeightTon, 3)}吨` : null;
  return [pieces, weight].filter(Boolean).join(" · ") || null;
}

function buildPipelinePurchaseWeightText(purchase: PurchaseRef | null) {
  const weightText = formatPipelineNumber(purchase?.weight ?? null, 3);
  return weightText ? `${weightText}吨` : null;
}

function getContractCloseStatusLabel(value?: string | null) {
  if (value === "NORMAL") return "正常完结";
  if (value === "TOLERANCE") return "尾差完结";
  if (value === "MANUAL_SHORT_CLOSE") return "手动短结";
  return "未完结";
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

function routeForStage(key: PipelineStageKey, id: number | null) {
  if (!id) return null;
  if (key === "contract") return `/favorites/contracts/${id}`;
  if (key === "hold") return `/favorites/hold-orders/${id}`;
  if (key === "inventory") return `/favorites/inventory`;
  if (key === "purchase") return `/favorites/purchase-orders/${id}`;
  if (key === "payable") return `/favorites/payables/${id}`;
  if (key === "purchasePayment") return `/favorites/purchase-payment-records/${id}`;
  if (key === "loading") return `/favorites/loading-orders/${id}`;
  if (key === "delivery") return `/favorites/delivery-orders/${id}`;
  if (key === "settlement") return `/favorites/settlement-orders/${id}`;
  if (key === "profit") return `/favorites/profits/${id}`;
  if (key === "salesInvoice" || key === "invoice") {
    return null;
  }
  return `/favorites/payment-records/${id}`;
}

function buildInventoryListHref(params: { contractId?: number | null; holdId?: number | null }) {
  const query = new URLSearchParams();
  if (params.contractId) query.set("contractId", String(params.contractId));
  if (!params.contractId && params.holdId) query.set("holdOrderId", String(params.holdId));
  const queryText = query.toString();
  return queryText ? `/favorites/inventory?${queryText}` : "/favorites/inventory";
}

function actionHref(
  key: PipelineNextActionKey,
  params: { contractId: number; holdId?: number | null; inventoryId?: number | null }
) {
  if (key === "hold") return `/favorites/hold-orders/create?contractId=${params.contractId}`;
  if (key === "inventory") {
    return buildInventoryListHref({
      contractId: params.contractId,
      holdId: params.holdId,
    });
  }
  if (key === "purchase") {
    return buildInventoryListHref({
      contractId: params.contractId,
      holdId: params.holdId,
    });
  }
  if (key === "loading") {
    return buildInventoryListHref({
      contractId: params.contractId,
      holdId: params.holdId,
    });
  }
  return `/favorites/delivery-orders/create?contractId=${params.contractId}`;
}

function uniqueStageKeys(values: PipelineStageKey[]) {
  return Array.from(new Set(values));
}

function isSalesInvoiceRequired(ctx: FlowContext) {
  return ctx.settlement?.priceMode === "INCLUDED";
}

function isPurchaseInvoiceRequired(ctx: FlowContext) {
  if (ctx.purchaseSummary) {
    return ctx.purchaseSummary.invoiceRequiredOrderCount > 0;
  }
  return ctx.purchase?.taxMode === "incl_tax";
}

function hasPaymentProgress(ctx: FlowContext) {
  return (
    !!ctx.payment ||
    (!!ctx.settlement &&
      (ctx.settlement.paymentStatus !== "UNPAID" || (ctx.settlement.paidAmount || 0) > 0))
  );
}

function hasPurchasePaymentProgress(ctx: FlowContext) {
  return (
    !!ctx.purchasePayment ||
    Number(ctx.purchase?.paidAmount || 0) > 0 ||
    Number(ctx.purchase?.acceptedShortfallAmount || 0) > 0 ||
    Number(ctx.purchaseSummary?.paidAmount || 0) > 0
  );
}

function isSalesPaymentSettled(ctx: FlowContext) {
  if (!ctx.settlement) return false;
  const totalAmount = Math.max(0, Number(ctx.settlement.totalAmount || 0));
  const effectivePaidAmount = round2(
    Number(ctx.settlement.paidAmount || 0) + Number(ctx.settlement.acceptedShortfallAmount || 0)
  );
  if (totalAmount <= 0) return ctx.settlement.paymentStatus === "PAID";
  return ctx.settlement.paymentStatus === "PAID" || effectivePaidAmount >= totalAmount;
}

function isPurchasePaymentSettled(ctx: FlowContext) {
  return Boolean(ctx.purchaseSummary && ctx.purchaseSummary.paymentStatus === "PAID");
}

function getPurchasePaymentStatus(paidAmount: number | null, totalAmount: number | null) {
  const paid = Number(paidAmount || 0);
  const total = Number(totalAmount || 0);
  if (paid <= 0) return "UNPAID" as const;
  if (total <= 0) return "PARTIAL" as const;
  return paid < total ? ("PARTIAL" as const) : ("PAID" as const);
}

function isPurchaseReadyForPayable(status?: string | null) {
  const normalized = String(status || "")
    .trim()
    .toUpperCase();
  return normalized === "CONFIRMED" || normalized === "COMPLETED";
}

function buildPurchaseSummary(
  purchases: PurchaseRef[],
  purchasePayments: PurchasePaymentRef[]
): PurchaseSummaryRef | null {
  if (purchases.length === 0) return null;
  const invoiceEligiblePurchases = purchases.filter((item) => item.taxMode === "incl_tax");
  const totalAmount = round2(
    purchases.reduce((sum, item) => sum + Number(item.totalAmount || 0), 0)
  );
  const supplierNames = Array.from(
    new Set(purchases.map((item) => String(item.supplierNameSnapshot || "").trim()).filter(Boolean))
  );
  const quantityUnits = Array.from(
    new Set(purchases.map((item) => String(item.unit || "").trim()).filter(Boolean))
  );
  const totalQuantity = purchases.reduce((sum, item) => sum + Number(item.qty || 0), 0);
  const totalWeightTon = purchases.reduce((sum, item) => sum + Number(item.weight || 0), 0);
  const paidAmount = round2(purchases.reduce((sum, item) => sum + Number(item.paidAmount || 0), 0));
  const acceptedShortfallAmount = round2(
    purchases.reduce((sum, item) => sum + Number(item.acceptedShortfallAmount || 0), 0)
  );
  const effectivePaidAmount = round2(paidAmount + acceptedShortfallAmount);
  const unpaidAmount = round2(Math.max(0, totalAmount - effectivePaidAmount));
  return {
    orderCount: purchases.length,
    paymentRecordCount: purchasePayments.length,
    totalAmount,
    supplierName:
      supplierNames.length === 0
        ? null
        : supplierNames.length === 1
          ? supplierNames[0]
          : `${supplierNames[0]}等${supplierNames.length}家`,
    totalQuantity: totalQuantity > 0 ? totalQuantity : null,
    totalWeightTon: totalWeightTon > 0 ? totalWeightTon : null,
    quantityUnit: quantityUnits.length === 1 ? quantityUnits[0] : null,
    paidAmount,
    unpaidAmount,
    paymentStatus: getPurchasePaymentStatus(effectivePaidAmount, totalAmount),
    invoiceRequiredOrderCount: invoiceEligiblePurchases.length,
    invoiceRequiredAmount: round2(
      invoiceEligiblePurchases.reduce((sum, item) => sum + Number(item.paidAmount || 0), 0)
    ),
  };
}

function buildPayableMetaText(purchaseSummary: PurchaseSummaryRef | null) {
  if (!purchaseSummary || purchaseSummary.orderCount <= 0) return null;
  const prefix = `${purchaseSummary.orderCount}张`;
  if (purchaseSummary.paymentStatus === "PAID") {
    return `${prefix} · 已付 ¥${formatPipelineAmount(purchaseSummary.paidAmount)}`;
  }
  if (purchaseSummary.paymentStatus === "PARTIAL") {
    return `${prefix} · 已付 ¥${formatPipelineAmount(purchaseSummary.paidAmount)} / 待付 ¥${formatPipelineAmount(purchaseSummary.unpaidAmount)}`;
  }
  return `${prefix} · 应付 ¥${formatPipelineAmount(purchaseSummary.totalAmount)}`;
}

function buildSettlementMetaText(settlement: SettlementRef | null) {
  if (!settlement) return null;
  const totalAmount = Math.max(0, Number(settlement.totalAmount || 0));
  const paidAmount = Math.max(0, Number(settlement.paidAmount || 0));
  const shortfallAmount = Math.max(0, Number(settlement.acceptedShortfallAmount || 0));
  const effectivePaidAmount = round2(paidAmount + shortfallAmount);
  const unpaidAmount = round2(Math.max(0, totalAmount - effectivePaidAmount));
  const shortfallText =
    shortfallAmount > 0 ? ` · 抹零 ¥${formatPipelineAmount(shortfallAmount)}` : "";

  if (
    settlement.paymentStatus === "PAID" ||
    (totalAmount > 0 && effectivePaidAmount >= totalAmount)
  ) {
    return `已收 ¥${formatPipelineAmount(paidAmount)}${shortfallText}`;
  }
  if (settlement.paymentStatus === "PARTIAL" || effectivePaidAmount > 0) {
    return `已收 ¥${formatPipelineAmount(paidAmount)}${shortfallText} / 待收 ¥${formatPipelineAmount(unpaidAmount)}`;
  }
  return `应收 ¥${formatPipelineAmount(totalAmount)}`;
}

function latestByDate<T extends { updatedAt?: Date; createdAt?: Date }>(rows: T[]) {
  return (
    [...rows].sort((a, b) => {
      const aTime = a.updatedAt?.getTime() || a.createdAt?.getTime() || 0;
      const bTime = b.updatedAt?.getTime() || b.createdAt?.getTime() || 0;
      return bTime - aTime;
    })[0] || null
  );
}

async function getContractRef(userId: number, contractId: number): Promise<ContractRef | null> {
  const [row, closureRows] = await Promise.all([
    prisma.contractOrder.findFirst({
      where: { id: contractId, userId },
      select: {
        id: true,
        userId: true,
        contractNo: true,
        customerName: true,
        buyerName: true,
        totalAmount: true,
        updatedAt: true,
        user: {
          select: {
            phone: true,
          },
        },
      },
    }),
    prisma
      .$queryRawUnsafe(
        `
        SELECT close_type AS closeType
        FROM contract_closures
        WHERE contract_order_id = ?
        LIMIT 1
      `,
        contractId
      )
      .catch((error) => {
        if (isMissingColumnOrTable(error)) return [] as Array<{ closeType: string | null }>;
        throw error;
      }) as Promise<Array<{ closeType: string | null }>>,
  ]);

  if (!row) return null;
  return {
    id: row.id,
    userId: row.userId,
    ownerPhone: row.user.phone,
    contractNo: row.contractNo,
    customerName: row.customerName,
    buyerName: row.buyerName,
    totalAmount: toNumber(row.totalAmount),
    closeType: closureRows[0]?.closeType || null,
    updatedAt: row.updatedAt,
  };
}

async function getHoldRef(userId: number, holdId: number): Promise<HoldRef | null> {
  const row = await prisma.holdOrder.findFirst({
    where: { id: holdId, userId },
    select: { id: true, contractOrderId: true, createdAt: true },
  });
  return row
    ? {
        id: row.id,
        contractOrderId: row.contractOrderId,
        createdAt: row.createdAt,
      }
    : null;
}

async function getLoadingRef(userId: number, loadingId: number): Promise<LoadingRef | null> {
  const row = await prisma.loadingOrder.findFirst({
    where: { id: loadingId, userId },
    select: { id: true, holdOrderId: true, contractOrderId: true, createdAt: true },
  });
  return row
    ? {
        id: row.id,
        holdOrderId: row.holdOrderId,
        contractOrderId: row.contractOrderId,
        createdAt: row.createdAt,
      }
    : null;
}

async function getInventoryRef(userId: number, inventoryId: number): Promise<InventoryRef | null> {
  try {
    const rows = (await prisma.$queryRawUnsafe(
      `
        SELECT
          id,
          contract_id AS contractId,
          hold_order_id AS holdOrderId,
          created_at AS createdAt
        FROM inventories
        WHERE id = ? AND user_id = ?
        LIMIT 1
      `,
      inventoryId,
      userId
    )) as Array<{
      id: number;
      contractId: number | null;
      holdOrderId: number | null;
      createdAt: Date;
    }>;
    const row = rows[0];
    return row
      ? {
          id: row.id,
          contractId: row.contractId,
          holdOrderId: row.holdOrderId,
          createdAt: row.createdAt,
        }
      : null;
  } catch (error) {
    if (isMissingColumnOrTable(error)) return null;
    throw error;
  }
}

async function getPurchaseRef(userId: number, purchaseId: number): Promise<PurchaseRef | null> {
  try {
    const rows = (await prisma.$queryRawUnsafe(
      `
        SELECT
          id,
          contract_id AS contractId,
          hold_order_id AS holdOrderId,
          source_loading_order_id AS sourceLoadingOrderId,
          inventory_id AS inventoryId,
          supplier_name_snapshot AS supplierNameSnapshot,
          status,
          tax_mode AS taxMode,
          qty,
          weight,
          unit,
          COALESCE(amount_incl_tax, amount_excl_tax, 0) +
            COALESCE((
              SELECT SUM(pof.amount)
              FROM purchase_order_fees pof
              WHERE pof.purchase_order_id = purchase_orders.id
            ), 0) AS totalAmount,
          (
            SELECT COALESCE(SUM(CASE WHEN status = 'POSTED' THEN amount ELSE 0 END), 0)
            FROM purchase_payment_records
            WHERE purchase_order_id = purchase_orders.id
          ) AS paidAmount,
          COALESCE((
            SELECT SUM(popa.accepted_shortfall_amount)
            FROM purchase_order_payment_adjustments popa
            WHERE popa.purchase_order_id = purchase_orders.id
          ), 0) AS acceptedShortfallAmount,
          created_at AS createdAt,
          updated_at AS updatedAt
        FROM purchase_orders
        WHERE id = ? AND user_id = ?
        LIMIT 1
      `,
      purchaseId,
      userId
    )) as Array<{
      id: number;
      contractId: number | null;
      holdOrderId: number | null;
      sourceLoadingOrderId: number | null;
      inventoryId: number | null;
      supplierNameSnapshot: string | null;
      status: string | null;
      taxMode: string | null;
      qty: string | number | null;
      weight: string | number | null;
      unit: string | null;
      totalAmount: string | number | null;
      paidAmount: string | number | null;
      acceptedShortfallAmount: string | number | null;
      createdAt: Date;
      updatedAt: Date;
    }>;
    const row = rows[0];
    return row
      ? {
          id: row.id,
          contractId: row.contractId,
          holdOrderId: row.holdOrderId,
          sourceLoadingOrderId: row.sourceLoadingOrderId,
          inventoryId: row.inventoryId,
          supplierNameSnapshot: row.supplierNameSnapshot,
          status: row.status,
          taxMode: row.taxMode,
          qty: toNumber(row.qty),
          weight: toNumber(row.weight),
          unit: row.unit,
          totalAmount: toNumber(row.totalAmount),
          paidAmount: toNumber(row.paidAmount),
          acceptedShortfallAmount: toNumber(row.acceptedShortfallAmount),
          paymentStatus: getPurchasePaymentStatus(
            round2(
              Number(toNumber(row.paidAmount) || 0) +
                Number(toNumber(row.acceptedShortfallAmount) || 0)
            ),
            toNumber(row.totalAmount)
          ),
          createdAt: row.createdAt,
          updatedAt: row.updatedAt,
        }
      : null;
  } catch (error) {
    if (isMissingColumnOrTable(error)) return null;
    throw error;
  }
}

async function getDeliveryRef(userId: number, deliveryId: number): Promise<DeliveryRef | null> {
  const row = await prisma.deliveryOrder.findFirst({
    where: { id: deliveryId, userId },
    select: {
      id: true,
      deliveryNo: true,
      holdOrderId: true,
      contractOrderId: true,
      updatedAt: true,
      loadingOrders: {
        select: {
          loadingOrderId: true,
        },
      },
    },
  });

  return row
    ? {
        id: row.id,
        deliveryNo: row.deliveryNo,
        holdOrderId: row.holdOrderId,
        contractOrderId: row.contractOrderId,
        updatedAt: row.updatedAt,
        loadingOrderIds: row.loadingOrders.map((item) => item.loadingOrderId),
      }
    : null;
}

async function getSettlementRef(
  userId: number,
  settlementId: number
): Promise<SettlementRef | null> {
  try {
    const rows = (await prisma.$queryRawUnsafe(
      `
        SELECT
          id,
          delivery_order_id AS deliveryOrderId,
          contract_id AS contractId,
          status,
          price_mode AS priceMode,
          payment_status AS paymentStatus,
          paid_amount AS paidAmount,
          total_amount AS totalAmount,
          accepted_shortfall_amount AS acceptedShortfallAmount,
          updated_at AS updatedAt
        FROM settlement_orders
        WHERE id = ? AND user_id = ?
        LIMIT 1
      `,
      settlementId,
      userId
    )) as Array<{
      id: number;
      deliveryOrderId: number;
      contractId: number | null;
      status: string | null;
      priceMode: "INCLUDED" | "EXCLUDED" | null;
      paymentStatus: string;
      paidAmount: string | number | null;
      totalAmount: string | number | null;
      acceptedShortfallAmount: string | number | null;
      updatedAt: Date;
    }>;
    const row = rows[0];
    return row
      ? {
          id: row.id,
          deliveryOrderId: row.deliveryOrderId,
          contractId: row.contractId,
          status: row.status,
          priceMode:
            row.priceMode === "INCLUDED" || row.priceMode === "EXCLUDED" ? row.priceMode : null,
          paymentStatus: row.paymentStatus,
          paidAmount: toNumber(row.paidAmount),
          totalAmount: toNumber(row.totalAmount),
          acceptedShortfallAmount: toNumber(row.acceptedShortfallAmount),
          updatedAt: row.updatedAt,
        }
      : null;
  } catch (error) {
    if (!isMissingColumnOrTable(error)) throw error;
    const row = await prisma.settlementOrder.findFirst({
      where: { id: settlementId, userId },
      select: {
        id: true,
        deliveryOrderId: true,
        contractId: true,
        status: true,
        priceMode: true,
        paymentStatus: true,
        paidAmount: true,
        totalAmount: true,
        acceptedShortfallAmount: true,
        updatedAt: true,
      },
    });
    return row
      ? {
          id: row.id,
          deliveryOrderId: row.deliveryOrderId,
          contractId: row.contractId,
          status: row.status,
          priceMode:
            row.priceMode === "INCLUDED" || row.priceMode === "EXCLUDED" ? row.priceMode : null,
          paymentStatus: row.paymentStatus,
          paidAmount: toNumber(row.paidAmount),
          totalAmount: toNumber(row.totalAmount),
          acceptedShortfallAmount: 0,
          updatedAt: row.updatedAt,
        }
      : null;
  }
}

async function getPaymentRef(userId: number, paymentId: number): Promise<PaymentRef | null> {
  let rows: Array<{
    id: number;
    settlementOrderId: number | null;
    contractId: number | null;
    paymentType: string | null;
    status: string | null;
    createdAt: Date;
    updatedAt: Date;
  }> = [];
  try {
    rows = (await prisma.$queryRawUnsafe(
      `
        SELECT
          id,
          settlement_order_id AS settlementOrderId,
          contract_id AS contractId,
          payment_type AS paymentType,
          status,
          created_at AS createdAt,
          updated_at AS updatedAt
        FROM payment_records
        WHERE id = ? AND user_id = ?
        LIMIT 1
      `,
      paymentId,
      userId
    )) as typeof rows;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error || "");
    if (message.includes("payment_type")) {
      rows = (await prisma.$queryRawUnsafe(
        `
          SELECT
            id,
            settlement_order_id AS settlementOrderId,
            contract_id AS contractId,
            'GOODS' AS paymentType,
            status,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM payment_records
          WHERE id = ? AND user_id = ?
          LIMIT 1
        `,
        paymentId,
        userId
      )) as typeof rows;
    } else if (isMissingColumnOrTable(error)) {
      return null;
    } else {
      throw error;
    }
  }
  const row = rows[0];
  return row
    ? {
        id: row.id,
        settlementOrderId: row.settlementOrderId,
        contractId: row.contractId,
        paymentType: row.paymentType,
        status: row.status,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      }
    : null;
}

async function getPurchasePaymentRef(
  userId: number,
  paymentId: number
): Promise<PurchasePaymentRef | null> {
  let rows: Array<{
    id: number;
    purchaseOrderId: number;
    createdAt: Date;
    updatedAt: Date;
  }> = [];
  try {
    rows = (await prisma.$queryRawUnsafe(
      `
        SELECT
          id,
          purchase_order_id AS purchaseOrderId,
          created_at AS createdAt,
          updated_at AS updatedAt
        FROM purchase_payment_records
        WHERE id = ? AND user_id = ?
        LIMIT 1
      `,
      paymentId,
      userId
    )) as typeof rows;
  } catch (error) {
    if (isMissingColumnOrTable(error)) return null;
    throw error;
  }
  const row = rows[0];
  return row
    ? {
        id: row.id,
        purchaseOrderId: row.purchaseOrderId,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      }
    : null;
}

async function getContractChainRefs(userId: number, contractId: number) {
  const [
    holds,
    inventories,
    purchases,
    loadings,
    deliveries,
    settlements,
    payments,
    purchasePayments,
  ] = await Promise.all([
    prisma.holdOrder.findMany({
      where: { userId, contractOrderId: contractId },
      select: { id: true, contractOrderId: true, createdAt: true },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    }),
    (async () => {
      try {
        return (await prisma.$queryRawUnsafe(
          `
              SELECT
                id,
                contract_id AS contractId,
                hold_order_id AS holdOrderId,
                created_at AS createdAt
              FROM inventories
              WHERE user_id = ? AND contract_id = ?
              ORDER BY created_at DESC, id DESC
            `,
          userId,
          contractId
        )) as InventoryRef[];
      } catch (error) {
        if (isMissingColumnOrTable(error)) return [];
        throw error;
      }
    })(),
    (async () => {
      try {
        return (await prisma.$queryRawUnsafe(
          `
              SELECT
                id,
                contract_id AS contractId,
                hold_order_id AS holdOrderId,
                source_loading_order_id AS sourceLoadingOrderId,
                inventory_id AS inventoryId,
                supplier_name_snapshot AS supplierNameSnapshot,
                status,
                tax_mode AS taxMode,
                qty,
                weight,
                unit,
                COALESCE(amount_incl_tax, amount_excl_tax, 0) +
                  COALESCE((
                    SELECT SUM(pof.amount)
                    FROM purchase_order_fees pof
                    WHERE pof.purchase_order_id = purchase_orders.id
                  ), 0) AS totalAmount,
                (
                  SELECT COALESCE(SUM(CASE WHEN status = 'POSTED' THEN amount ELSE 0 END), 0)
                  FROM purchase_payment_records
                  WHERE purchase_order_id = purchase_orders.id
                ) AS paidAmount,
                COALESCE((
                  SELECT SUM(popa.accepted_shortfall_amount)
                  FROM purchase_order_payment_adjustments popa
                  WHERE popa.purchase_order_id = purchase_orders.id
                ), 0) AS acceptedShortfallAmount,
                created_at AS createdAt,
                updated_at AS updatedAt
              FROM purchase_orders
              WHERE user_id = ? AND contract_id = ?
              ORDER BY updated_at DESC, id DESC
            `,
          userId,
          contractId
        )) as PurchaseRef[];
      } catch (error) {
        if (isMissingColumnOrTable(error)) return [];
        throw error;
      }
    })(),
    prisma.loadingOrder.findMany({
      where: { userId, contractOrderId: contractId },
      select: { id: true, holdOrderId: true, contractOrderId: true, createdAt: true },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    }),
    prisma.deliveryOrder.findMany({
      where: { userId, contractOrderId: contractId },
      select: {
        id: true,
        deliveryNo: true,
        holdOrderId: true,
        contractOrderId: true,
        updatedAt: true,
        loadingOrders: { select: { loadingOrderId: true } },
      },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    }),
    prisma.settlementOrder.findMany({
      where: {
        userId,
        OR: [{ contractId }, { deliveryOrder: { contractOrderId: contractId } }],
      },
      select: {
        id: true,
        deliveryOrderId: true,
        contractId: true,
        status: true,
        priceMode: true,
        paymentStatus: true,
        paidAmount: true,
        totalAmount: true,
        acceptedShortfallAmount: true,
        updatedAt: true,
      },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    }),
    (async () => {
      try {
        return (await prisma.$queryRawUnsafe(
          `
              SELECT
                pr.id,
                pr.settlement_order_id AS settlementOrderId,
                pr.contract_id AS contractId,
                pr.payment_type AS paymentType,
                pr.status,
                pr.created_at AS createdAt,
                pr.updated_at AS updatedAt
              FROM payment_records pr
              WHERE pr.user_id = ?
                AND pr.contract_id = ?
                AND pr.status = 'POSTED'
              ORDER BY pr.payment_date DESC, pr.id DESC
            `,
          userId,
          contractId
        )) as Array<{
          id: number;
          settlementOrderId: number | null;
          contractId: number | null;
          paymentType: string | null;
          status: string | null;
          createdAt: Date;
          updatedAt: Date;
        }>;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error || "");
        if (message.includes("payment_type")) {
          return (await prisma.$queryRawUnsafe(
            `
                SELECT
                  pr.id,
                  pr.settlement_order_id AS settlementOrderId,
                  pr.contract_id AS contractId,
                  'GOODS' AS paymentType,
                  pr.status,
                  pr.created_at AS createdAt,
                  pr.updated_at AS updatedAt
                FROM payment_records pr
                WHERE pr.user_id = ?
                  AND pr.contract_id = ?
                  AND pr.status = 'POSTED'
                ORDER BY pr.payment_date DESC, pr.id DESC
              `,
            userId,
            contractId
          )) as Array<{
            id: number;
            settlementOrderId: number | null;
            contractId: number | null;
            paymentType: string | null;
            status: string | null;
            createdAt: Date;
            updatedAt: Date;
          }>;
        }
        if (isMissingColumnOrTable(error)) return [];
        throw error;
      }
    })(),
    (async () => {
      try {
        return (await prisma.$queryRawUnsafe(
          `
              SELECT
                ppr.id,
                ppr.purchase_order_id AS purchaseOrderId,
                ppr.created_at AS createdAt,
                ppr.updated_at AS updatedAt
              FROM purchase_payment_records ppr
              INNER JOIN purchase_orders po ON po.id = ppr.purchase_order_id
              WHERE ppr.user_id = ?
                AND po.contract_id = ?
              ORDER BY ppr.payment_date DESC, ppr.id DESC
            `,
          userId,
          contractId
        )) as Array<{ id: number; purchaseOrderId: number; createdAt: Date; updatedAt: Date }>;
      } catch (error) {
        if (isMissingColumnOrTable(error)) return [];
        throw error;
      }
    })(),
  ]);

  return {
    holds: holds.map((row) => ({
      id: row.id,
      contractOrderId: row.contractOrderId,
      createdAt: row.createdAt,
    })),
    inventories: inventories.map((row) => ({
      id: row.id,
      contractId: row.contractId,
      holdOrderId: row.holdOrderId,
      createdAt: row.createdAt,
    })),
    purchases: purchases.map((row) => ({
      id: row.id,
      contractId: row.contractId,
      holdOrderId: row.holdOrderId,
      sourceLoadingOrderId: row.sourceLoadingOrderId,
      inventoryId: row.inventoryId,
      supplierNameSnapshot: row.supplierNameSnapshot,
      status: row.status,
      taxMode: row.taxMode,
      qty: toNumber(row.qty),
      weight: toNumber(row.weight),
      unit: row.unit,
      totalAmount: toNumber(row.totalAmount),
      paidAmount: toNumber(row.paidAmount),
      acceptedShortfallAmount: toNumber(row.acceptedShortfallAmount),
      paymentStatus: getPurchasePaymentStatus(
        round2(
          Number(toNumber(row.paidAmount) || 0) + Number(toNumber(row.acceptedShortfallAmount) || 0)
        ),
        toNumber(row.totalAmount)
      ),
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    })),
    loadings: loadings.map((row) => ({
      id: row.id,
      holdOrderId: row.holdOrderId,
      contractOrderId: row.contractOrderId,
      createdAt: row.createdAt,
    })),
    deliveries: deliveries.map((row) => ({
      id: row.id,
      deliveryNo: row.deliveryNo,
      holdOrderId: row.holdOrderId,
      contractOrderId: row.contractOrderId,
      updatedAt: row.updatedAt,
      loadingOrderIds: row.loadingOrders.map((item) => item.loadingOrderId),
    })),
    settlements: settlements.map((row) => ({
      id: row.id,
      deliveryOrderId: row.deliveryOrderId,
      contractId: row.contractId,
      status: row.status,
      priceMode:
        row.priceMode === "INCLUDED" || row.priceMode === "EXCLUDED" ? row.priceMode : null,
      paymentStatus: row.paymentStatus,
      paidAmount: toNumber(row.paidAmount),
      totalAmount: toNumber(row.totalAmount),
      acceptedShortfallAmount: toNumber(row.acceptedShortfallAmount),
      updatedAt: row.updatedAt,
    })),
    payments: payments.map((row) => ({
      id: row.id,
      settlementOrderId: row.settlementOrderId,
      contractId: row.contractId,
      paymentType: row.paymentType,
      status: row.status,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    })),
    purchasePayments: purchasePayments.map((row) => ({
      id: row.id,
      purchaseOrderId: row.purchaseOrderId,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    })),
  };
}

async function buildFlowContext({
  userId,
  docType,
  docId,
  previewTarget = null,
}: ResolvePipelineFlowParams): Promise<FlowContext | null> {
  if (docType === "contract") {
    const contract = await getContractRef(userId, docId);
    if (!contract) return null;
    const refs = await getContractChainRefs(userId, contract.id);
    const purchaseSummary = buildPurchaseSummary(refs.purchases, refs.purchasePayments);

    const settlement = latestByDate(refs.settlements);
    const payment =
      settlement != null
        ? latestByDate(refs.payments.filter((item) => item.settlementOrderId === settlement.id))
        : latestByDate(refs.payments);
    const purchase =
      settlement || payment ? latestByDate(refs.purchases) : latestByDate(refs.purchases);
    const delivery =
      settlement != null
        ? refs.deliveries.find((item) => item.id === settlement.deliveryOrderId) || null
        : latestByDate(refs.deliveries);
    const loading =
      purchase?.sourceLoadingOrderId != null
        ? refs.loadings.find((item) => item.id === purchase.sourceLoadingOrderId) || null
        : delivery && delivery.loadingOrderIds.length > 0
          ? refs.loadings.find((item) => item.id === delivery.loadingOrderIds[0]) || null
          : latestByDate(refs.loadings);
    const inventory =
      purchase?.inventoryId != null
        ? refs.inventories.find((item) => item.id === purchase.inventoryId) || null
        : latestByDate(refs.inventories);
    const hold =
      delivery?.holdOrderId != null
        ? refs.holds.find((item) => item.id === delivery.holdOrderId) || null
        : loading?.holdOrderId != null
          ? refs.holds.find((item) => item.id === loading.holdOrderId) || null
          : delivery || loading || settlement
            ? null
            : latestByDate(refs.holds);

    return {
      contract,
      hold,
      inventory,
      purchase,
      purchaseSummary,
      loading,
      delivery,
      settlement,
      payment,
      purchasePayment:
        purchase != null
          ? latestByDate(
              refs.purchasePayments.filter((item) => item.purchaseOrderId === purchase.id)
            )
          : latestByDate(refs.purchasePayments),
      currentStageKey: "contract",
      previewTarget,
    };
  }

  if (docType === "profit") {
    const contract = await getContractRef(userId, docId);
    if (!contract) return null;
    const refs = await getContractChainRefs(userId, contract.id);
    const purchaseSummary = buildPurchaseSummary(refs.purchases, refs.purchasePayments);

    const settlement = latestByDate(refs.settlements);
    const payment =
      settlement != null
        ? latestByDate(refs.payments.filter((item) => item.settlementOrderId === settlement.id))
        : latestByDate(refs.payments);
    const purchase = latestByDate(refs.purchases);
    const delivery =
      settlement != null
        ? refs.deliveries.find((item) => item.id === settlement.deliveryOrderId) || null
        : latestByDate(refs.deliveries);
    const loading =
      purchase?.sourceLoadingOrderId != null
        ? refs.loadings.find((item) => item.id === purchase.sourceLoadingOrderId) || null
        : delivery && delivery.loadingOrderIds.length > 0
          ? refs.loadings.find((item) => item.id === delivery.loadingOrderIds[0]) || null
          : latestByDate(refs.loadings);
    const inventory =
      purchase?.inventoryId != null
        ? refs.inventories.find((item) => item.id === purchase.inventoryId) || null
        : latestByDate(refs.inventories);
    const hold =
      delivery?.holdOrderId != null
        ? refs.holds.find((item) => item.id === delivery.holdOrderId) || null
        : loading?.holdOrderId != null
          ? refs.holds.find((item) => item.id === loading.holdOrderId) || null
          : latestByDate(refs.holds);

    return {
      contract,
      hold,
      inventory,
      purchase,
      purchaseSummary,
      loading,
      delivery,
      settlement,
      payment,
      purchasePayment:
        purchase != null
          ? latestByDate(
              refs.purchasePayments.filter((item) => item.purchaseOrderId === purchase.id)
            )
          : latestByDate(refs.purchasePayments),
      currentStageKey: "profit",
      previewTarget,
    };
  }

  if (docType === "hold") {
    const hold = await getHoldRef(userId, docId);
    if (!hold || !hold.contractOrderId) return null;
    const contract = await getContractRef(userId, hold.contractOrderId);
    if (!contract) return null;
    const refs = await getContractChainRefs(userId, contract.id);
    const purchaseSummary = buildPurchaseSummary(refs.purchases, refs.purchasePayments);
    const inventory =
      latestByDate(refs.inventories.filter((item) => item.holdOrderId === hold.id)) ||
      latestByDate(refs.inventories);
    const purchase =
      inventory != null
        ? latestByDate(refs.purchases.filter((item) => item.inventoryId === inventory.id))
        : latestByDate(refs.purchases.filter((item) => item.holdOrderId === hold.id));
    const loading =
      purchase?.sourceLoadingOrderId != null
        ? refs.loadings.find((item) => item.id === purchase.sourceLoadingOrderId) || null
        : latestByDate(refs.loadings.filter((item) => item.holdOrderId === hold.id)) ||
          latestByDate(refs.loadings);
    const delivery =
      latestByDate(refs.deliveries.filter((item) => item.holdOrderId === hold.id)) ||
      (loading
        ? latestByDate(refs.deliveries.filter((item) => item.loadingOrderIds.includes(loading.id)))
        : null);
    const settlement =
      delivery != null
        ? refs.settlements.find((item) => item.deliveryOrderId === delivery.id) || null
        : null;
    const payment =
      settlement != null
        ? latestByDate(refs.payments.filter((item) => item.settlementOrderId === settlement.id))
        : null;

    return {
      contract,
      hold,
      inventory,
      purchase,
      purchaseSummary,
      loading,
      delivery,
      settlement,
      payment,
      purchasePayment:
        purchase != null
          ? latestByDate(
              refs.purchasePayments.filter((item) => item.purchaseOrderId === purchase.id)
            )
          : null,
      currentStageKey: "hold",
      previewTarget,
    };
  }

  if (docType === "loading") {
    const loading = await getLoadingRef(userId, docId);
    if (!loading || !loading.contractOrderId) return null;
    const contract = await getContractRef(userId, loading.contractOrderId);
    if (!contract) return null;
    const refs = await getContractChainRefs(userId, contract.id);
    const purchaseSummary = buildPurchaseSummary(refs.purchases, refs.purchasePayments);
    const hold =
      loading.holdOrderId != null
        ? refs.holds.find((item) => item.id === loading.holdOrderId) || null
        : latestByDate(refs.holds);
    const delivery =
      latestByDate(refs.deliveries.filter((item) => item.loadingOrderIds.includes(loading.id))) ||
      null;
    const settlement =
      delivery != null
        ? refs.settlements.find((item) => item.deliveryOrderId === delivery.id) || null
        : null;
    const payment =
      settlement != null
        ? latestByDate(refs.payments.filter((item) => item.settlementOrderId === settlement.id))
        : null;

    return {
      contract,
      hold,
      inventory:
        latestByDate(refs.inventories.filter((item) => item.holdOrderId === hold?.id)) ||
        latestByDate(refs.inventories) ||
        null,
      purchase:
        latestByDate(refs.purchases.filter((item) => item.sourceLoadingOrderId === loading.id)) ||
        latestByDate(refs.purchases) ||
        null,
      purchaseSummary,
      loading,
      delivery,
      settlement,
      payment,
      purchasePayment:
        latestByDate(
          refs.purchasePayments.filter(
            (item) =>
              item.purchaseOrderId ===
              (latestByDate(refs.purchases.filter((row) => row.sourceLoadingOrderId === loading.id))
                ?.id || 0)
          )
        ) || null,
      currentStageKey: "loading",
      previewTarget,
    };
  }

  if (docType === "delivery") {
    const delivery = await getDeliveryRef(userId, docId);
    if (!delivery || !delivery.contractOrderId) return null;
    const contract = await getContractRef(userId, delivery.contractOrderId);
    if (!contract) return null;
    const refs = await getContractChainRefs(userId, contract.id);
    const purchaseSummary = buildPurchaseSummary(refs.purchases, refs.purchasePayments);
    const loading =
      delivery.loadingOrderIds.length > 0
        ? refs.loadings.find((item) => item.id === delivery.loadingOrderIds[0]) || null
        : null;
    const hold =
      delivery.holdOrderId != null
        ? refs.holds.find((item) => item.id === delivery.holdOrderId) || null
        : loading?.holdOrderId != null
          ? refs.holds.find((item) => item.id === loading.holdOrderId) || null
          : latestByDate(refs.holds);
    const settlement =
      refs.settlements.find((item) => item.deliveryOrderId === delivery.id) || null;
    const payment =
      settlement != null
        ? latestByDate(refs.payments.filter((item) => item.settlementOrderId === settlement.id))
        : null;

    return {
      contract,
      hold,
      inventory:
        latestByDate(refs.inventories.filter((item) => item.holdOrderId === hold?.id)) ||
        latestByDate(refs.inventories) ||
        null,
      purchase:
        loading != null
          ? latestByDate(
              refs.purchases.filter((item) => item.sourceLoadingOrderId === loading.id)
            ) || latestByDate(refs.purchases)
          : latestByDate(refs.purchases) || null,
      purchaseSummary,
      loading,
      delivery,
      settlement,
      payment,
      purchasePayment:
        latestByDate(
          refs.purchasePayments.filter(
            (item) =>
              item.purchaseOrderId ===
              ((loading != null
                ? latestByDate(
                    refs.purchases.filter((row) => row.sourceLoadingOrderId === loading.id)
                  ) || latestByDate(refs.purchases)
                : latestByDate(refs.purchases)
              )?.id || 0)
          )
        ) || null,
      currentStageKey: "delivery",
      previewTarget,
    };
  }

  if (docType === "inventory") {
    const inventory = await getInventoryRef(userId, docId);
    if (!inventory || !inventory.contractId) return null;
    const contract = await getContractRef(userId, inventory.contractId);
    if (!contract) return null;
    const refs = await getContractChainRefs(userId, contract.id);
    const purchaseSummary = buildPurchaseSummary(refs.purchases, refs.purchasePayments);
    const hold =
      inventory.holdOrderId != null
        ? refs.holds.find((item) => item.id === inventory.holdOrderId) || null
        : null;
    const purchase =
      latestByDate(refs.purchases.filter((item) => item.inventoryId === inventory.id)) || null;
    const loading =
      hold != null
        ? latestByDate(refs.loadings.filter((item) => item.holdOrderId === hold.id))
        : latestByDate(refs.loadings);
    const delivery =
      loading != null
        ? latestByDate(refs.deliveries.filter((item) => item.loadingOrderIds.includes(loading.id)))
        : null;
    const settlement =
      delivery != null
        ? refs.settlements.find((item) => item.deliveryOrderId === delivery.id) || null
        : null;
    const payment =
      settlement != null
        ? latestByDate(refs.payments.filter((item) => item.settlementOrderId === settlement.id))
        : null;

    return {
      contract,
      hold,
      inventory,
      purchase,
      purchaseSummary,
      loading,
      delivery,
      settlement,
      payment,
      purchasePayment:
        latestByDate(
          refs.purchasePayments.filter((item) => item.purchaseOrderId === (purchase?.id || 0))
        ) || null,
      currentStageKey: "inventory",
      previewTarget,
    };
  }

  if (docType === "purchase") {
    const purchase = await getPurchaseRef(userId, docId);
    if (!purchase || !purchase.contractId) return null;
    const contract = await getContractRef(userId, purchase.contractId);
    if (!contract) return null;
    const refs = await getContractChainRefs(userId, contract.id);
    const purchaseSummary = buildPurchaseSummary(refs.purchases, refs.purchasePayments);
    const hold =
      purchase.holdOrderId != null
        ? refs.holds.find((item) => item.id === purchase.holdOrderId) || null
        : null;
    const inventory =
      purchase.inventoryId != null
        ? refs.inventories.find((item) => item.id === purchase.inventoryId) || null
        : latestByDate(refs.inventories.filter((item) => item.holdOrderId === hold?.id));
    const loading =
      purchase.sourceLoadingOrderId != null
        ? refs.loadings.find((item) => item.id === purchase.sourceLoadingOrderId) || null
        : hold != null
          ? latestByDate(refs.loadings.filter((item) => item.holdOrderId === hold.id))
          : latestByDate(refs.loadings);
    const delivery =
      loading != null
        ? latestByDate(refs.deliveries.filter((item) => item.loadingOrderIds.includes(loading.id)))
        : null;
    const settlement =
      delivery != null
        ? refs.settlements.find((item) => item.deliveryOrderId === delivery.id) || null
        : null;
    const payment =
      settlement != null
        ? latestByDate(refs.payments.filter((item) => item.settlementOrderId === settlement.id))
        : null;

    return {
      contract,
      hold,
      inventory,
      purchase,
      purchaseSummary,
      loading,
      delivery,
      settlement,
      payment,
      purchasePayment:
        latestByDate(
          refs.purchasePayments.filter((item) => item.purchaseOrderId === purchase.id)
        ) || null,
      currentStageKey: "purchase",
      previewTarget,
    };
  }

  if (docType === "payable") {
    const purchase = await getPurchaseRef(userId, docId);
    if (!purchase || !purchase.contractId) return null;
    const contract = await getContractRef(userId, purchase.contractId);
    if (!contract) return null;
    const refs = await getContractChainRefs(userId, contract.id);
    const purchaseSummary = buildPurchaseSummary(refs.purchases, refs.purchasePayments);
    const hold =
      purchase.holdOrderId != null
        ? refs.holds.find((item) => item.id === purchase.holdOrderId) || null
        : null;
    const inventory =
      purchase.inventoryId != null
        ? refs.inventories.find((item) => item.id === purchase.inventoryId) || null
        : latestByDate(refs.inventories.filter((item) => item.holdOrderId === hold?.id));
    const loading =
      purchase.sourceLoadingOrderId != null
        ? refs.loadings.find((item) => item.id === purchase.sourceLoadingOrderId) || null
        : hold != null
          ? latestByDate(refs.loadings.filter((item) => item.holdOrderId === hold.id))
          : latestByDate(refs.loadings);
    const delivery =
      loading != null
        ? latestByDate(refs.deliveries.filter((item) => item.loadingOrderIds.includes(loading.id)))
        : null;
    const settlement =
      delivery != null
        ? refs.settlements.find((item) => item.deliveryOrderId === delivery.id) || null
        : null;
    const payment =
      settlement != null
        ? latestByDate(refs.payments.filter((item) => item.settlementOrderId === settlement.id))
        : null;

    return {
      contract,
      hold,
      inventory,
      purchase,
      purchaseSummary,
      loading,
      delivery,
      settlement,
      payment,
      purchasePayment:
        latestByDate(
          refs.purchasePayments.filter((item) => item.purchaseOrderId === purchase.id)
        ) || null,
      currentStageKey: previewTarget === "purchasePayment" ? "purchasePayment" : "payable",
      previewTarget,
    };
  }

  if (docType === "purchasePayment") {
    const purchasePayment = await getPurchasePaymentRef(userId, docId);
    if (!purchasePayment) return null;
    const purchase = await getPurchaseRef(userId, purchasePayment.purchaseOrderId);
    if (!purchase || !purchase.contractId) return null;
    const contract = await getContractRef(userId, purchase.contractId);
    if (!contract) return null;
    const refs = await getContractChainRefs(userId, contract.id);
    const purchaseSummary = buildPurchaseSummary(refs.purchases, refs.purchasePayments);
    const hold =
      purchase.holdOrderId != null
        ? refs.holds.find((item) => item.id === purchase.holdOrderId) || null
        : null;
    const inventory =
      purchase.inventoryId != null
        ? refs.inventories.find((item) => item.id === purchase.inventoryId) || null
        : latestByDate(refs.inventories.filter((item) => item.holdOrderId === hold?.id));
    const loading =
      purchase.sourceLoadingOrderId != null
        ? refs.loadings.find((item) => item.id === purchase.sourceLoadingOrderId) || null
        : hold != null
          ? latestByDate(refs.loadings.filter((item) => item.holdOrderId === hold.id))
          : latestByDate(refs.loadings);
    const delivery =
      loading != null
        ? latestByDate(refs.deliveries.filter((item) => item.loadingOrderIds.includes(loading.id)))
        : null;
    const settlement =
      delivery != null
        ? refs.settlements.find((item) => item.deliveryOrderId === delivery.id) || null
        : null;
    const payment =
      settlement != null
        ? latestByDate(refs.payments.filter((item) => item.settlementOrderId === settlement.id))
        : null;

    return {
      contract,
      hold,
      inventory,
      purchase,
      purchaseSummary,
      loading,
      delivery,
      settlement,
      payment,
      purchasePayment,
      currentStageKey: "purchasePayment",
      previewTarget,
    };
  }

  const payment = docType === "payment" ? await getPaymentRef(userId, docId) : null;
  const settlement =
    docType === "payment"
      ? payment
        ? payment.settlementOrderId
          ? await getSettlementRef(userId, payment.settlementOrderId)
          : null
        : null
      : await getSettlementRef(userId, docId);
  if (docType === "payment" && payment && !settlement) {
    if (!payment.contractId) return null;
    const contract = await getContractRef(userId, payment.contractId);
    if (!contract) return null;
    const refs = await getContractChainRefs(userId, contract.id);
    const delivery = latestByDate(refs.deliveries);
    const loading =
      delivery && delivery.loadingOrderIds.length > 0
        ? refs.loadings.find((item) => item.id === delivery.loadingOrderIds[0]) || null
        : latestByDate(refs.loadings);
    const hold =
      delivery?.holdOrderId != null
        ? refs.holds.find((item) => item.id === delivery.holdOrderId) || null
        : loading?.holdOrderId != null
          ? refs.holds.find((item) => item.id === loading.holdOrderId) || null
          : latestByDate(refs.holds);
    return {
      contract,
      hold,
      inventory:
        latestByDate(refs.inventories.filter((item) => item.holdOrderId === hold?.id)) || null,
      purchase: latestByDate(refs.purchases) || null,
      purchaseSummary: buildPurchaseSummary(refs.purchases, refs.purchasePayments),
      loading,
      delivery,
      settlement: null,
      payment,
      purchasePayment: latestByDate(refs.purchasePayments),
      currentStageKey: "payment",
      previewTarget,
    };
  }
  if (!settlement) return null;
  const delivery = await getDeliveryRef(userId, settlement.deliveryOrderId);
  if (!delivery || !delivery.contractOrderId) return null;
  const contract = await getContractRef(userId, delivery.contractOrderId);
  if (!contract) return null;
  const refs = await getContractChainRefs(userId, contract.id);
  const loading =
    delivery.loadingOrderIds.length > 0
      ? refs.loadings.find((item) => item.id === delivery.loadingOrderIds[0]) || null
      : null;
  const hold =
    delivery.holdOrderId != null
      ? refs.holds.find((item) => item.id === delivery.holdOrderId) || null
      : loading?.holdOrderId != null
        ? refs.holds.find((item) => item.id === loading.holdOrderId) || null
        : null;

  return {
    contract,
    hold,
    inventory:
      latestByDate(refs.inventories.filter((item) => item.holdOrderId === hold?.id)) || null,
    purchase:
      loading != null
        ? latestByDate(refs.purchases.filter((item) => item.sourceLoadingOrderId === loading.id)) ||
          latestByDate(refs.purchases)
        : latestByDate(refs.purchases) || null,
    purchaseSummary: buildPurchaseSummary(refs.purchases, refs.purchasePayments),
    loading,
    delivery,
    settlement,
    payment:
      payment ||
      latestByDate(refs.payments.filter((item) => item.settlementOrderId === settlement.id)),
    purchasePayment: latestByDate(refs.purchasePayments),
    currentStageKey: docType,
    previewTarget,
  };
}

function buildActualPathKeys(ctx: FlowContext) {
  const keys: PipelineStageKey[] = ["contract"];
  if (ctx.hold) keys.push("hold");
  if (ctx.inventory) keys.push("inventory");
  if (ctx.loading) keys.push("loading");
  if (ctx.delivery) keys.push("delivery");
  if (ctx.settlement) keys.push("settlement");
  if (hasPaymentProgress(ctx)) keys.push("payment");
  if (ctx.purchase) keys.push("purchase");
  if (isSalesInvoiceRequired(ctx) && hasPaymentProgress(ctx)) keys.push("salesInvoice");
  if (
    ctx.purchase &&
    (ctx.currentStageKey === "payable" ||
      ctx.currentStageKey === "purchasePayment" ||
      hasPurchasePaymentProgress(ctx) ||
      isPurchaseReadyForPayable(ctx.purchase.status))
  ) {
    keys.push("payable");
  }
  if (hasPurchasePaymentProgress(ctx)) keys.push("purchasePayment");
  if (
    isPurchaseInvoiceRequired(ctx) &&
    Number(ctx.purchaseSummary?.invoiceRequiredAmount || 0) > 0
  ) {
    keys.push("invoice");
  }
  const salesSideReadyForProfit =
    isSalesPaymentSettled(ctx) && (keys.includes("salesInvoice") || !isSalesInvoiceRequired(ctx));
  const purchaseSideReadyForProfit =
    isPurchasePaymentSettled(ctx) && (keys.includes("invoice") || !isPurchaseInvoiceRequired(ctx));
  if (salesSideReadyForProfit && purchaseSideReadyForProfit) {
    keys.push("profit");
  }
  return uniqueStageKeys(keys);
}

function buildSummaryPathKeys(ctx: FlowContext, actualPathKeys: PipelineStageKey[]) {
  const previewTarget = ctx.previewTarget;
  if (previewTarget === "hold") {
    return ["contract", "hold"] satisfies PipelineStageKey[];
  }
  if (previewTarget === "inventory") {
    return ["contract", "hold", "inventory"] satisfies PipelineStageKey[];
  }
  if (previewTarget === "purchase") {
    return ["contract", "hold", "inventory", "loading", "purchase"] satisfies PipelineStageKey[];
  }
  if (previewTarget === "purchasePayment") {
    return [
      "contract",
      "hold",
      "inventory",
      "loading",
      "purchase",
      "payable",
      "purchasePayment",
    ] satisfies PipelineStageKey[];
  }
  if (previewTarget === "loading") {
    return [
      "contract",
      "hold",
      "inventory",
      "loading",
      "delivery",
      "settlement",
      "payment",
      "salesInvoice",
      "purchase",
      "payable",
      "purchasePayment",
      ...(isPurchaseInvoiceRequired(ctx) ? (["invoice"] as PipelineStageKey[]) : []),
      "profit",
    ] satisfies PipelineStageKey[];
  }
  if (previewTarget === "delivery") {
    return [
      "contract",
      "hold",
      "inventory",
      "loading",
      "delivery",
      "settlement",
      "payment",
      "salesInvoice",
      "purchase",
      "payable",
      "purchasePayment",
      ...(isPurchaseInvoiceRequired(ctx) ? (["invoice"] as PipelineStageKey[]) : []),
      "profit",
    ] satisfies PipelineStageKey[];
  }

  if (ctx.settlement) {
    return uniqueStageKeys([
      ...actualPathKeys.filter((key) => key !== "payment"),
      "payment",
      ...(isSalesInvoiceRequired(ctx) ? (["salesInvoice"] as PipelineStageKey[]) : []),
      "payable",
      "purchasePayment",
      ...(isPurchaseInvoiceRequired(ctx) ? (["invoice"] as PipelineStageKey[]) : []),
      "profit",
    ]);
  }
  if (ctx.delivery) {
    return uniqueStageKeys([
      ...actualPathKeys,
      "settlement",
      "payment",
      ...(isSalesInvoiceRequired(ctx) ? (["salesInvoice"] as PipelineStageKey[]) : []),
      "payable",
      "purchasePayment",
      ...(isPurchaseInvoiceRequired(ctx) ? (["invoice"] as PipelineStageKey[]) : []),
      "profit",
    ]);
  }
  if (ctx.loading) {
    return uniqueStageKeys([
      ...actualPathKeys,
      "delivery",
      "settlement",
      "payment",
      ...(isSalesInvoiceRequired(ctx) ? (["salesInvoice"] as PipelineStageKey[]) : []),
      "purchase",
      "payable",
      "purchasePayment",
      ...(isPurchaseInvoiceRequired(ctx) ? (["invoice"] as PipelineStageKey[]) : []),
      "profit",
    ]);
  }
  if (ctx.purchase) {
    return uniqueStageKeys([
      ...actualPathKeys,
      "delivery",
      "settlement",
      "payment",
      ...(isSalesInvoiceRequired(ctx) ? (["salesInvoice"] as PipelineStageKey[]) : []),
      "payable",
      "purchasePayment",
      ...(isPurchaseInvoiceRequired(ctx) ? (["invoice"] as PipelineStageKey[]) : []),
      "profit",
    ]);
  }
  if (ctx.inventory) {
    return uniqueStageKeys([
      ...actualPathKeys,
      "loading",
      "delivery",
      "settlement",
      "payment",
      ...(isSalesInvoiceRequired(ctx) ? (["salesInvoice"] as PipelineStageKey[]) : []),
      "purchase",
      "payable",
      "purchasePayment",
      ...(isPurchaseInvoiceRequired(ctx) ? (["invoice"] as PipelineStageKey[]) : []),
      "profit",
    ]);
  }
  if (ctx.hold) {
    return uniqueStageKeys([
      ...actualPathKeys,
      "inventory",
      "loading",
      "delivery",
      "settlement",
      "payment",
      ...(isSalesInvoiceRequired(ctx) ? (["salesInvoice"] as PipelineStageKey[]) : []),
      "purchase",
      "payable",
      "purchasePayment",
      ...(isPurchaseInvoiceRequired(ctx) ? (["invoice"] as PipelineStageKey[]) : []),
      "profit",
    ]);
  }
  return uniqueStageKeys([
    ...actualPathKeys,
    "purchase",
    "payable",
    "purchasePayment",
    ...(isPurchaseInvoiceRequired(ctx) ? (["invoice"] as PipelineStageKey[]) : []),
    "profit",
  ]);
}

function buildNextActions(ctx: FlowContext): PipelineNextAction[] {
  const contractId = ctx.contract?.id || null;
  if (!contractId) return [];

  const keys: PipelineNextActionKey[] = [];
  if (!ctx.hold && !ctx.inventory && !ctx.purchase && !ctx.loading && !ctx.delivery) {
    keys.push("hold");
  } else if (ctx.hold && !ctx.inventory && !ctx.purchase) {
    keys.push("inventory");
  } else if (ctx.inventory && !ctx.loading && !ctx.delivery) {
    keys.push("loading");
  } else if (ctx.loading && !ctx.purchase && !ctx.delivery) {
    keys.push("purchase", "delivery");
  } else if (ctx.purchase && !ctx.delivery) {
    keys.push("delivery");
  } else if (ctx.hold && !ctx.loading && !ctx.delivery) {
    keys.push("loading");
  } else if (ctx.loading && !ctx.delivery) {
    keys.push("delivery");
  }

  return keys.map((key) => ({
    key,
    label:
      key === "hold"
        ? "进入留货"
        : key === "inventory"
          ? "进入库存"
          : key === "purchase"
            ? "进入进货单"
            : key === "loading"
              ? "进入装车"
              : "进入发货",
    href: actionHref(key, {
      contractId,
      holdId: ctx.hold?.id || null,
      inventoryId: ctx.inventory?.id || null,
    }),
  }));
}

function buildNodeState(params: {
  key: PipelineStageKey;
  ctx: FlowContext;
  actualPathKeys: PipelineStageKey[];
  summaryPathKeys: PipelineStageKey[];
  sequence: PipelineStageKey[];
  optionalKeys?: PipelineStageKey[];
}) {
  const { key, ctx, actualPathKeys, summaryPathKeys, sequence, optionalKeys = [] } = params;
  if (ctx.currentStageKey === key) return "current" satisfies PipelineNodeState;
  if (actualPathKeys.includes(key)) return "completed" satisfies PipelineNodeState;

  const currentIndex = sequence.indexOf(ctx.currentStageKey);
  const keyIndex = sequence.indexOf(key);
  const actualIndexes = actualPathKeys
    .map((item) => sequence.indexOf(item))
    .filter((index) => index >= 0);
  const lastActualIndex = actualIndexes.length > 0 ? Math.max(...actualIndexes) : -1;
  const hasLaterActual = actualIndexes.some((index) => index > keyIndex);
  const isOptionalStage = optionalKeys.includes(key);

  if (isOptionalStage && hasLaterActual) {
    return "skipped" satisfies PipelineNodeState;
  }

  if (
    summaryPathKeys.includes(key) &&
    (keyIndex > currentIndex || (currentIndex === -1 && keyIndex > lastActualIndex))
  ) {
    return "upcoming" satisfies PipelineNodeState;
  }

  return isOptionalStage
    ? ("optional" satisfies PipelineNodeState)
    : ("upcoming" satisfies PipelineNodeState);
}

function buildNodes(
  ctx: FlowContext,
  actualPathKeys: PipelineStageKey[],
  summaryPathKeys: PipelineStageKey[]
) {
  const paymentExists = hasPaymentProgress(ctx);
  const salesInvoiceJudged = Boolean(ctx.settlement);
  const salesInvoiceRequired = isSalesInvoiceRequired(ctx);
  const salesInvoiceAmount = Math.max(0, Number(ctx.settlement?.paidAmount || 0));
  const purchaseInvoiceJudged = Boolean(ctx.purchaseSummary?.orderCount || ctx.purchase);
  const purchaseInvoiceRequired = isPurchaseInvoiceRequired(ctx);
  const purchaseSummary = ctx.purchaseSummary;
  const purchaseInvoiceAmount = Math.max(0, Number(purchaseSummary?.invoiceRequiredAmount || 0));

  const stageIds: Record<PipelineStageKey, number | null> = {
    contract: ctx.contract?.id || null,
    hold: ctx.hold?.id || null,
    inventory: ctx.inventory?.id || null,
    loading: ctx.loading?.id || null,
    delivery: ctx.delivery?.id || null,
    settlement: ctx.settlement?.id || null,
    payment: paymentExists ? ctx.payment?.id || null : null,
    salesInvoice: null,
    purchase: ctx.purchase?.id || null,
    payable: ctx.purchase?.id || null,
    purchasePayment: ctx.purchasePayment?.id || null,
    invoice: null,
    profit: ctx.contract?.id || null,
  };

  const buildSequence = (sequence: PipelineStageKey[], optionalKeys: PipelineStageKey[] = []) =>
    sequence.map((key) => {
      const entityId = stageIds[key];
      const href =
        key === "inventory"
          ? buildInventoryListHref({
              contractId: ctx.contract?.id || null,
              holdId: ctx.inventory?.holdOrderId || ctx.hold?.id || null,
            })
          : key === "payment" && hasPaymentProgress(ctx)
            ? ctx.contract?.id
              ? `/favorites/payment-records?contractId=${ctx.contract.id}`
              : routeForStage(key, entityId)
            : key === "purchasePayment" && Number(purchaseSummary?.paymentRecordCount || 0) > 0
              ? ctx.contract?.id
                ? `/favorites/purchase-payment-records?contractId=${ctx.contract.id}`
                : routeForStage(key, entityId)
              : key === "payment" && !ctx.payment?.id
                ? ctx.settlement?.id
                  ? `/favorites/receivables?settlementOrderId=${ctx.settlement.id}`
                  : ctx.contract?.id
                    ? `/favorites/receivables?contractId=${ctx.contract.id}`
                    : null
                : key === "purchasePayment" &&
                    !ctx.purchasePayment?.id &&
                    ctx.purchase?.id &&
                    purchaseSummary?.paymentStatus === "PAID"
                  ? `/favorites/payables/${ctx.purchase.id}`
                  : key === "purchasePayment" && !ctx.purchasePayment?.id && ctx.purchase?.id
                    ? `/favorites/purchase-payment-records/create?purchaseOrderId=${ctx.purchase.id}`
                    : routeForStage(key, entityId);
      const state = buildNodeState({
        key,
        ctx,
        actualPathKeys,
        summaryPathKeys,
        sequence,
        optionalKeys,
      });
      const purchasePaymentState =
        key === "purchasePayment" &&
        purchaseSummary &&
        purchaseSummary.orderCount > 0 &&
        purchaseSummary.paymentStatus !== "PAID" &&
        (ctx.currentStageKey === "purchasePayment" || Boolean(ctx.purchasePayment?.id))
          ? ("current" satisfies PipelineNodeState)
          : state;
      const metaText =
        key === "salesInvoice"
          ? !salesInvoiceJudged
            ? "待判断"
            : salesInvoiceRequired
              ? `应开 ¥${formatPipelineAmount(salesInvoiceAmount)}`
              : "无需开票"
          : key === "invoice"
            ? !purchaseInvoiceJudged
              ? "待判断"
              : purchaseInvoiceRequired
                ? `应收 ¥${formatPipelineAmount(purchaseInvoiceAmount)}`
                : "无需收票"
            : null;
      const hint =
        href || key === "contract"
          ? null
          : key === "salesInvoice" || key === "invoice" || key === "profit"
            ? key === "salesInvoice"
              ? !salesInvoiceJudged
                ? "需先生成结算单后判断是否需要给客户开发票"
                : salesInvoiceRequired
                  ? `映射节点：按已入账回款计算应开票金额，当前应开 ¥${formatPipelineAmount(salesInvoiceAmount)}`
                  : "本单为不含税结算，无需给客户开发票"
              : key === "invoice"
                ? !purchaseInvoiceJudged
                  ? "需先生成进货单后判断是否需要向供应商收票"
                  : purchaseInvoiceRequired
                    ? `映射节点：按已付含税货款计算应收发票金额，当前应收 ¥${formatPipelineAmount(purchaseInvoiceAmount)}`
                    : "本单为不含税进货，无需向供应商收票"
                : "该环节暂未接入实体单据"
            : key === "payable"
              ? ctx.purchase?.id
                ? "进入应付货款"
                : "需先生成进货单"
              : key === "purchasePayment"
                ? ctx.purchase?.id
                  ? "进入供应商付款单"
                  : "需先生成应付货款"
                : key === "hold" || key === "inventory" || key === "purchase" || key === "loading"
                  ? "该可选环节未使用"
                  : "该环节尚未生成";

      return {
        key,
        label: STAGE_LABELS[key],
        state: purchasePaymentState,
        metaText:
          key === "settlement"
            ? buildSettlementMetaText(ctx.settlement)
            : key === "payable"
              ? buildPayableMetaText(purchaseSummary)
              : key === "purchasePayment"
                ? purchaseSummary && purchaseSummary.orderCount > 0
                  ? purchaseSummary.paymentStatus === "PAID"
                    ? "完成付款"
                    : purchaseSummary.paymentStatus === "PARTIAL"
                      ? `部分付款 · ${purchaseSummary.paymentRecordCount}笔`
                      : purchaseSummary.paymentRecordCount > 0
                        ? `未付 · ${purchaseSummary.paymentRecordCount}笔`
                        : "未付"
                  : null
                : metaText,
        href,
        entityId,
        isClickable: Boolean(href),
        isInActualPath: actualPathKeys.includes(key),
        hint,
      } satisfies PipelineNode;
    });

  const mainNodes = buildSequence(MAIN_STAGE_ORDER, ["hold", "inventory"]);
  const salesBranchNodes = buildSequence(
    SALES_BRANCH_STAGE_ORDER,
    salesInvoiceRequired ? [] : ["salesInvoice"]
  );
  const purchaseBranchNodes = buildSequence(PURCHASE_BRANCH_STAGE_ORDER, [
    "purchase",
    "payable",
    "purchasePayment",
    ...(purchaseInvoiceRequired ? [] : (["invoice"] as PipelineStageKey[])),
  ]);
  const profitNode = buildSequence(PROFIT_STAGE_ORDER)[0] || null;

  return {
    nodes: [
      ...mainNodes,
      ...salesBranchNodes,
      ...purchaseBranchNodes,
      ...(profitNode ? [profitNode] : []),
    ],
    mainNodes,
    salesBranchNodes,
    purchaseBranchNodes,
    profitNode,
  };
}

function buildSummaryText() {
  return [
    MAIN_STAGE_ORDER.map((key) => STAGE_LABELS[key]).join(" → "),
    `销售链：${SALES_BRANCH_STAGE_ORDER.map((key) => STAGE_LABELS[key]).join(" → ")}`,
    `采购链：${PURCHASE_BRANCH_STAGE_ORDER.map((key) => STAGE_LABELS[key]).join(" → ")}`,
    `合流：${PROFIT_STAGE_ORDER.map((key) => STAGE_LABELS[key]).join(" → ")}`,
  ].join(" ｜ ");
}

export async function resolvePipelineFlow(
  params: ResolvePipelineFlowParams
): Promise<PipelineFlow | null> {
  const ctx = await buildFlowContext(params);
  if (!ctx || !ctx.contract) return null;

  const actualPathKeys = buildActualPathKeys(ctx);
  const summaryPathKeys = buildSummaryPathKeys(ctx, actualPathKeys);
  const { nodes, mainNodes, salesBranchNodes, purchaseBranchNodes, profitNode } = buildNodes(
    ctx,
    actualPathKeys,
    summaryPathKeys
  );
  const nextActions = buildNextActions(ctx);
  const summaryText = buildSummaryText();
  const settlementTotal = Number(ctx.settlement?.totalAmount || 0);
  const acceptedShortfall = Number(ctx.settlement?.acceptedShortfallAmount || 0);
  const effectivePaid = Number(ctx.settlement?.paidAmount || 0) + acceptedShortfall;
  const paymentProgress =
    ctx.settlement && settlementTotal > 0
      ? Math.min(100, Math.round((effectivePaid / settlementTotal) * 10000) / 100)
      : ctx.settlement
        ? 0
        : null;
  const isPaymentSettled =
    !!ctx.settlement &&
    ((ctx.settlement.paymentStatus === "PAID" &&
      (ctx.settlement.paidAmount || 0) >= settlementTotal) ||
      acceptedShortfall > 0 ||
      ((ctx.settlement.paidAmount || 0) > 0 && ctx.currentStageKey === "payment"));
  const shouldDisplayPurchaseInvoice =
    ctx.currentStageKey === "purchasePayment" &&
    isPurchaseInvoiceRequired(ctx) &&
    Number(ctx.purchaseSummary?.invoiceRequiredAmount || 0) > 0;
  const displayStageKey =
    ctx.currentStageKey === "payment" && isSalesInvoiceRequired(ctx) && hasPaymentProgress(ctx)
      ? "salesInvoice"
      : shouldDisplayPurchaseInvoice
        ? "invoice"
        : ctx.currentStageKey;

  return {
    contractId: ctx.contract.id,
    currentStageKey: displayStageKey,
    currentStageLabel: STAGE_LABELS[displayStageKey],
    actualPathKeys,
    summaryPathKeys,
    summaryText,
    nodes,
    mainNodes,
    salesBranchNodes,
    purchaseBranchNodes,
    profitNode,
    branches: [
      { key: "main", label: "主链", nodes: mainNodes },
      { key: "sales", label: "销售链", nodes: salesBranchNodes },
      { key: "purchase", label: "采购链", nodes: purchaseBranchNodes },
    ],
    nextActions,
    isPaymentSettled,
    paymentProgress,
    paymentProgressText: paymentProgress != null ? `${paymentProgress}%` : null,
    paymentStatusLabel: ctx.settlement
      ? ctx.settlement.paymentStatus === "PAID"
        ? acceptedShortfall > 0
          ? "抹零完结"
          : "已收款"
        : ctx.settlement.paymentStatus === "PARTIAL"
          ? "部分收款"
          : "未收款"
      : ctx.payment
        ? ctx.payment.paymentType === "DEPOSIT" || ctx.payment.paymentType === "ADVANCE"
          ? "已收定金"
          : "已收款"
        : null,
    contractCloseStatusLabel: getContractCloseStatusLabel(ctx.contract.closeType),
    mobileSummary: {
      contractNo: ctx.contract.contractNo,
      contractAmountText:
        ctx.contract.totalAmount != null
          ? `¥${formatPipelineAmount(ctx.contract.totalAmount)}`
          : null,
      purchaseSupplierName: ctx.purchaseSummary?.supplierName || null,
      purchaseQuantityText:
        buildPipelinePurchaseWeightText(ctx.purchase) ||
        buildPipelinePurchaseQuantityText(ctx.purchaseSummary),
      purchaseAmountText:
        ctx.purchaseSummary && ctx.purchaseSummary.totalAmount > 0
          ? `¥${formatPipelineAmount(ctx.purchaseSummary.totalAmount)}`
          : null,
    },
  };
}

export async function getPipelineBoardData(viewerUserIdOrUserIds: number | number[]) {
  const explicitUserIds = Array.isArray(viewerUserIdOrUserIds)
    ? Array.from(
        new Set(
          viewerUserIdOrUserIds
            .map((value) => Number(value))
            .filter((value) => Number.isInteger(value) && value > 0)
        )
      )
    : null;
  const normalizedViewerId = Number(viewerUserIdOrUserIds);
  const isViewerScoped =
    !explicitUserIds && Number.isInteger(normalizedViewerId) && normalizedViewerId > 0;

  const authorizedUserIds = explicitUserIds
    ? explicitUserIds
    : isViewerScoped
      ? [normalizedViewerId]
      : Array.from(
        new Set(
          (
            await prisma.userFeaturePermission.findMany({
              where: {
                featureKey: "sales.documents",
                enabled: true,
              },
              select: {
                userId: true,
              },
              orderBy: [{ userId: "desc" }],
            })
          )
            .map((row) => Number(row.userId))
            .filter((value) => Number.isInteger(value) && value > 0)
        )
      );

  if (authorizedUserIds.length === 0) {
    return {
      topStats: [
        { label: "应收总额", value: "¥ 0.00", tone: "neutral" },
        { label: "实收款金额", value: "¥ 0.00", tone: "emerald" },
        { label: "抹零核销", value: "¥ 0.00", tone: "warning" },
        { label: "未收款金额", value: "¥ 0.00", tone: "danger" },
        { label: "逾期金额", value: "¥ 0.00", tone: "warning" },
      ],
      allContractStats: [
        { label: "利润", value: "¥ 0.00", tone: "neutral" },
        { label: "应开发票", value: "¥ 0.00", tone: "neutral" },
        { label: "已开发票", value: "¥ 0.00", tone: "emerald" },
        { label: "未开发票", value: "¥ 0.00", tone: "warning" },
        { label: "应收发票", value: "¥ 0.00", tone: "neutral" },
        { label: "已收发票", value: "¥ 0.00", tone: "emerald" },
        { label: "未收发票", value: "¥ 0.00", tone: "warning" },
      ],
      statusOptions: [{ label: "全部状态", value: "all" }],
      inProgressOrders: [],
      completedOrders: [],
      waitingReceivableOrders: [],
      contractList: [],
      authorizedAccountCount: 0,
      rawSummary: {
        receivableAmount: 0,
        paidAmount: 0,
        shortfallAmount: 0,
        unpaidAmount: 0,
        overdueAmount: 0,
      },
      rawInvoiceSummary: {
        netProfit: 0,
        salesInvoiceRequiredAmount: 0,
        salesInvoiceIssuedAmount: 0,
        salesInvoiceGapAmount: 0,
        purchaseInvoiceRequiredAmount: 0,
        purchaseInvoiceReceivedAmount: 0,
        purchaseInvoiceGapAmount: 0,
      },
    };
  }

  const contracts = await prisma.contractOrder.findMany({
    where: { userId: { in: authorizedUserIds }, status: "CONFIRMED" },
    select: {
      id: true,
      userId: true,
      contractNo: true,
      customerName: true,
      buyerName: true,
      totalAmount: true,
      createdAt: true,
      updatedAt: true,
      user: {
        select: {
          phone: true,
        },
      },
    },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    take: 160,
  });

  const contractListRows = await prisma.contractOrder.findMany({
    where: { userId: { in: authorizedUserIds } },
    select: {
      id: true,
      userId: true,
      contractNo: true,
      customerName: true,
      buyerName: true,
      totalAmount: true,
      status: true,
      createdAt: true,
      updatedAt: true,
      user: {
        select: {
          phone: true,
        },
      },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 160,
  });

  const settlementRows = await prisma.settlementOrder.findMany({
    where: { userId: { in: authorizedUserIds } },
    select: {
      contractId: true,
      totalAmount: true,
      paidAmount: true,
      unpaidAmount: true,
      acceptedShortfallAmount: true,
      priceMode: true,
      paymentStatus: true,
      createdAt: true,
      updatedAt: true,
      deliveryOrder: {
        select: {
          contractOrderId: true,
        },
      },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });

  const billingOverview = await getAdminBillingOverview(authorizedUserIds);

  type BoardPaymentStatus = "UNPAID" | "PARTIAL" | "PAID" | "PENDING_SETTLEMENT";
  type SettlementAggregate = {
    receivableAmount: number;
    paidAmount: number;
    shortfallAmount: number;
    unpaidAmount: number;
    overdueAmount: number;
    settlementCount: number;
    latestSettlementCreatedAt: Date | null;
    latestSettlementUpdatedAt: Date | null;
    paymentStatus: BoardPaymentStatus;
  };

  const settlementAggregateMap = new Map<number, SettlementAggregate>();

  settlementRows.forEach((row) => {
    const contractId = row.contractId ?? row.deliveryOrder.contractOrderId ?? null;
    if (!contractId) return;

    const current = settlementAggregateMap.get(contractId) || {
      receivableAmount: 0,
      paidAmount: 0,
      shortfallAmount: 0,
      unpaidAmount: 0,
      overdueAmount: 0,
      settlementCount: 0,
      latestSettlementCreatedAt: null,
      latestSettlementUpdatedAt: null,
      paymentStatus: "PENDING_SETTLEMENT" as BoardPaymentStatus,
    };

    const rowTotalAmount = Number(toNumber(row.totalAmount) || 0);
    const rowPaidAmount = Number(toNumber(row.paidAmount) || 0);
    const rowAcceptedShortfallAmount = Number(toNumber(row.acceptedShortfallAmount) || 0);

    current.receivableAmount += rowTotalAmount;
    current.paidAmount += rowPaidAmount;
    current.shortfallAmount += rowAcceptedShortfallAmount;
    current.unpaidAmount += Math.max(
      0,
      rowTotalAmount - rowPaidAmount - rowAcceptedShortfallAmount
    );
    current.settlementCount += 1;
    if (!current.latestSettlementCreatedAt || row.createdAt > current.latestSettlementCreatedAt) {
      current.latestSettlementCreatedAt = row.createdAt;
    }
    if (!current.latestSettlementUpdatedAt || row.updatedAt > current.latestSettlementUpdatedAt) {
      current.latestSettlementUpdatedAt = row.updatedAt;
    }

    settlementAggregateMap.set(contractId, current);
  });

  settlementAggregateMap.forEach((aggregate) => {
    const receivableAmount = Math.max(0, Math.round(aggregate.receivableAmount * 100) / 100);
    const paidAmount = Math.max(0, Math.round(aggregate.paidAmount * 100) / 100);
    const shortfallAmount = Math.max(0, Math.round(aggregate.shortfallAmount * 100) / 100);
    const unpaidAmount = Math.max(0, Math.round(aggregate.unpaidAmount * 100) / 100);

    aggregate.receivableAmount = receivableAmount;
    aggregate.paidAmount = paidAmount;
    aggregate.shortfallAmount = shortfallAmount;
    aggregate.unpaidAmount = unpaidAmount;
    aggregate.paymentStatus =
      receivableAmount <= 0
        ? "PENDING_SETTLEMENT"
        : unpaidAmount <= 0
          ? "PAID"
          : paidAmount > 0
            ? "PARTIAL"
            : "UNPAID";
  });

  const totalReceivableAmount = settlementRows.reduce(
    (sum, row) => sum + Number(toNumber(row.totalAmount) || 0),
    0
  );
  const totalPaidAmount = settlementRows.reduce(
    (sum, row) => sum + Number(toNumber(row.paidAmount) || 0),
    0
  );
  const totalShortfallAmount = settlementRows.reduce(
    (sum, row) => sum + Number(toNumber(row.acceptedShortfallAmount) || 0),
    0
  );
  const totalUnpaidAmount = settlementRows.reduce(
    (sum, row) =>
      sum +
      Math.max(
        0,
        Number(toNumber(row.totalAmount) || 0) -
          Number(toNumber(row.paidAmount) || 0) -
          Number(toNumber(row.acceptedShortfallAmount) || 0)
      ),
    0
  );
  const formatCurrency = (value: number) =>
    `¥ ${value.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const sortByReceivablePriority = <T extends { unpaidAmount: number; sortTimestamp: number }>(
    rows: T[]
  ) =>
    [...rows].sort((a, b) => {
      if (b.unpaidAmount !== a.unpaidAmount) {
        return b.unpaidAmount - a.unpaidAmount;
      }
      return b.sortTimestamp - a.sortTimestamp;
    });

  const orders = (
    await Promise.all(
      contracts.map(async (contract) => {
        const flow = await resolvePipelineFlow({
          userId: contract.userId,
          docType: "contract",
          docId: contract.id,
        });
        if (!flow) return null;

        const settlementAggregate = settlementAggregateMap.get(contract.id) || {
          receivableAmount: 0,
          paidAmount: 0,
          shortfallAmount: 0,
          unpaidAmount: 0,
          overdueAmount: 0,
          settlementCount: 0,
          latestSettlementCreatedAt: null,
          latestSettlementUpdatedAt: null,
          paymentStatus: "PENDING_SETTLEMENT" as BoardPaymentStatus,
        };
        const stageLabel =
          settlementAggregate.unpaidAmount > 0
            ? "待收款"
            : settlementAggregate.receivableAmount > 0
              ? settlementAggregate.paymentStatus === "PAID"
                ? "已收款"
                : "收款"
              : flow.currentStageLabel;

        return {
          id: `contract-${contract.id}`,
          contractId: contract.id,
          ownerWebsiteUserId: contract.userId,
          customerName: contract.customerName || contract.buyerName || "未命名客户",
          contractNo: contract.contractNo,
          ownerPhone: contract.user.phone || null,
          totalReceivableAmount: settlementAggregate.receivableAmount,
          paidAmount: settlementAggregate.paidAmount,
          shortfallAmount: settlementAggregate.shortfallAmount,
          unpaidAmount: settlementAggregate.unpaidAmount,
          overdueAmount: settlementAggregate.overdueAmount,
          paymentStatus: settlementAggregate.paymentStatus,
          updatedAt: formatDateTimeInShanghai(
            settlementAggregate.latestSettlementUpdatedAt || contract.updatedAt
          ),
          createdAt: formatDateTimeInShanghai(
            settlementAggregate.latestSettlementCreatedAt || contract.createdAt
          ),
          sortTimestamp: (
            settlementAggregate.latestSettlementCreatedAt || contract.createdAt
          ).getTime(),
          currentStage: stageLabel,
          flow,
        };
      })
    )
  ).filter(Boolean) as Array<{
    id: string;
    contractId: number;
    customerName: string;
    contractNo: string;
    ownerWebsiteUserId: number;
    ownerPhone: string | null;
    totalReceivableAmount: number;
    paidAmount: number;
    shortfallAmount: number;
    unpaidAmount: number;
    overdueAmount: number;
    paymentStatus: BoardPaymentStatus;
    updatedAt: string;
    createdAt: string;
    sortTimestamp: number;
    currentStage: string;
    flow: PipelineFlow;
  }>;

  const prioritizedOrders = sortByReceivablePriority(orders);
  const waitingReceivableOrders = prioritizedOrders
    .filter((item) => item.paymentStatus === "UNPAID" || item.paymentStatus === "PARTIAL")
    .map((item, index) => ({
      ...item,
      priorityRank: index + 1,
    }));
  const waitingPriorityMap = new Map(
    waitingReceivableOrders.map((item) => [item.contractId, item.priorityRank])
  );
  const inProgressOrders = sortByReceivablePriority(
    prioritizedOrders
      .filter((item) => item.paymentStatus !== "PAID")
      .map((item) => ({
        ...item,
        priorityRank: waitingPriorityMap.get(item.contractId) || null,
      }))
  );
  const completedOrders = [...prioritizedOrders]
    .filter((item) => item.paymentStatus === "PAID")
    .sort((a, b) => b.sortTimestamp - a.sortTimestamp)
    .map((item) => ({
      ...item,
      priorityRank: null,
    }));

  return {
    topStats: [
      { label: "应收总额", value: formatCurrency(totalReceivableAmount), tone: "neutral" },
      { label: "实收款金额", value: formatCurrency(totalPaidAmount), tone: "emerald" },
      { label: "抹零核销", value: formatCurrency(totalShortfallAmount), tone: "warning" },
      { label: "未收款金额", value: formatCurrency(totalUnpaidAmount), tone: "danger" },
      { label: "逾期金额", value: formatCurrency(0), tone: "warning" },
    ],
    allContractStats: billingOverview.stats,
    statusOptions: [
      { label: "全部收款状态", value: "all" },
      { label: "未生成结算", value: "PENDING_SETTLEMENT" },
      { label: "未收款", value: "UNPAID" },
      { label: "部分收款", value: "PARTIAL" },
      { label: "已收款", value: "PAID" },
    ],
    inProgressOrders,
    completedOrders,
    waitingReceivableOrders,
    contractList: sortByReceivablePriority(
      contractListRows.map((contract) => {
        const settlementAggregate = settlementAggregateMap.get(contract.id) || {
          receivableAmount: 0,
          paidAmount: 0,
          shortfallAmount: 0,
          unpaidAmount: 0,
          overdueAmount: 0,
          settlementCount: 0,
          latestSettlementCreatedAt: null,
          latestSettlementUpdatedAt: null,
          paymentStatus: "PENDING_SETTLEMENT" as BoardPaymentStatus,
        };

        return {
          id: `contract-list-${contract.id}`,
          contractId: contract.id,
          ownerWebsiteUserId: contract.userId,
          contractNo: contract.contractNo,
          customerName: contract.customerName || contract.buyerName || "未命名客户",
          ownerPhone: contract.user.phone || null,
          status: settlementAggregate.paymentStatus,
          totalReceivableAmount: settlementAggregate.receivableAmount,
          paidAmount: settlementAggregate.paidAmount,
          shortfallAmount: settlementAggregate.shortfallAmount,
          unpaidAmount: settlementAggregate.unpaidAmount,
          updatedAt: formatDateTimeInShanghai(
            settlementAggregate.latestSettlementUpdatedAt || contract.updatedAt
          ),
          sortTimestamp: (
            settlementAggregate.latestSettlementCreatedAt || contract.createdAt
          ).getTime(),
        };
      })
    ),
    authorizedAccountCount: authorizedUserIds.length,
    rawSummary: {
      receivableAmount: totalReceivableAmount,
      paidAmount: totalPaidAmount,
      shortfallAmount: totalShortfallAmount,
      unpaidAmount: totalUnpaidAmount,
      overdueAmount: 0,
    },
    rawInvoiceSummary: {
      netProfit: billingOverview.totalProfit,
      salesInvoiceRequiredAmount: billingOverview.salesInvoiceRequiredAmount,
      salesInvoiceIssuedAmount: billingOverview.salesInvoiceIssuedAmount,
      salesInvoiceGapAmount: Math.max(
        0,
        billingOverview.salesInvoiceRequiredAmount - billingOverview.salesInvoiceIssuedAmount
      ),
      purchaseInvoiceRequiredAmount: billingOverview.purchaseInvoiceRequiredAmount,
      purchaseInvoiceReceivedAmount: billingOverview.purchaseInvoiceReceivedAmount,
      purchaseInvoiceGapAmount: Math.max(
        0,
        billingOverview.purchaseInvoiceRequiredAmount -
          billingOverview.purchaseInvoiceReceivedAmount
      ),
    },
  };
}
