import type { PipelineFlow, PipelineNode } from "@/types/pipeline-flow";

type InternalProfitSummary = {
  netProfit: number;
  netProfitRate: number;
  statusLabel: string;
};

function decimal(value: number | null | undefined) {
  if (value == null || !Number.isFinite(Number(value))) return "0.00";
  return Number(value).toFixed(2);
}

function maskPhone(value: string | null | undefined) {
  const text = String(value || "").trim();
  if (!text) return null;
  if (text.length <= 7) return `${text.slice(0, 2)}***${text.slice(-2)}`;
  return `${text.slice(0, 3)}****${text.slice(-4)}`;
}

function linkedNodeText(node: PipelineNode) {
  if (!node.entityId) return null;
  if (node.key === "purchase") return `已关联进货单 #${node.entityId}`;
  if (node.key === "delivery") return `已关联发货单 #${node.entityId}`;
  if (node.key === "loading") return `已关联装车单 #${node.entityId}`;
  if (node.key === "hold") return `已关联留货单 #${node.entityId}`;
  if (node.key === "inventory") return `已关联库存记录 #${node.entityId}`;
  if (node.key === "payment") return `已关联收款记录 #${node.entityId}`;
  return `已关联业务单据 #${node.entityId}`;
}

function serializeNode(node: PipelineNode, profitSummary?: InternalProfitSummary | null) {
  const profitText =
    node.key === "profit" && profitSummary
      ? `${profitSummary.statusLabel} ¥${decimal(profitSummary.netProfit)} · ${profitSummary.netProfitRate.toFixed(2)}%`
      : null;

  return {
    key: node.key,
    label: node.label,
    state: node.state,
    metaText: node.metaText || profitText || linkedNodeText(node),
    entityId: node.entityId,
    isClickable: Boolean(node.entityId && node.isClickable),
    isInActualPath: node.isInActualPath,
    hint: node.hint,
  };
}

export function serializeInternalPipelineFlow(
  flow: PipelineFlow,
  options: { profitSummary?: InternalProfitSummary | null } = {}
) {
  const serialize = (node: PipelineNode) => serializeNode(node, options.profitSummary);
  return {
    contractId: flow.contractId,
    currentStageKey: flow.currentStageKey,
    currentStageLabel: flow.currentStageLabel,
    actualPathKeys: flow.actualPathKeys,
    summaryPathKeys: flow.summaryPathKeys,
    summaryText: flow.summaryText,
    nodes: flow.nodes.map(serialize),
    mainNodes: flow.mainNodes.map(serialize),
    salesBranchNodes: flow.salesBranchNodes.map(serialize),
    purchaseBranchNodes: flow.purchaseBranchNodes.map(serialize),
    profitNode: flow.profitNode ? serialize(flow.profitNode) : null,
    isPaymentSettled: flow.isPaymentSettled,
    paymentProgress: flow.paymentProgress,
    paymentProgressText: flow.paymentProgressText,
    paymentStatusLabel: flow.paymentStatusLabel,
    contractCloseStatusLabel: flow.contractCloseStatusLabel,
  };
}

type BoardData = Awaited<
  ReturnType<(typeof import("@/lib/pipeline-flow"))["getPipelineBoardData"]>
>;

function serializeOrder(order: BoardData["inProgressOrders"][number]) {
  return {
    contractId: order.contractId,
    contractNo: order.contractNo,
    customerName: order.customerName,
    ownerWebsiteUserId: order.ownerWebsiteUserId,
    ownerPhoneMasked: maskPhone(order.ownerPhone),
    receivableAmount: decimal(order.totalReceivableAmount),
    paidAmount: decimal(order.paidAmount),
    shortfallAmount: decimal(order.shortfallAmount),
    unpaidAmount: decimal(order.unpaidAmount),
    overdueAmount: decimal(order.overdueAmount),
    paymentStatus: order.paymentStatus,
    currentStage: order.currentStage,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    priorityRank: order.priorityRank,
    flow: serializeInternalPipelineFlow(order.flow),
  };
}

export function serializeInternalPipelineBoard(data: BoardData) {
  return {
    summary: {
      receivableAmount: decimal(data.rawSummary.receivableAmount),
      paidAmount: decimal(data.rawSummary.paidAmount),
      shortfallAmount: decimal(data.rawSummary.shortfallAmount),
      unpaidAmount: decimal(data.rawSummary.unpaidAmount),
      overdueAmount: decimal(data.rawSummary.overdueAmount),
    },
    invoiceSummary: {
      netProfit: decimal(data.rawInvoiceSummary.netProfit),
      salesInvoiceRequiredAmount: decimal(data.rawInvoiceSummary.salesInvoiceRequiredAmount),
      salesInvoiceIssuedAmount: decimal(data.rawInvoiceSummary.salesInvoiceIssuedAmount),
      salesInvoiceGapAmount: decimal(data.rawInvoiceSummary.salesInvoiceGapAmount),
      purchaseInvoiceRequiredAmount: decimal(data.rawInvoiceSummary.purchaseInvoiceRequiredAmount),
      purchaseInvoiceReceivedAmount: decimal(data.rawInvoiceSummary.purchaseInvoiceReceivedAmount),
      purchaseInvoiceGapAmount: decimal(data.rawInvoiceSummary.purchaseInvoiceGapAmount),
    },
    waitingReceivableOrders: data.waitingReceivableOrders.map(serializeOrder),
    inProgressOrders: data.inProgressOrders.map(serializeOrder),
    completedOrders: data.completedOrders.map(serializeOrder),
    contractList: data.contractList.map((contract) => ({
      contractId: contract.contractId,
      contractNo: contract.contractNo,
      customerName: contract.customerName,
      ownerWebsiteUserId: contract.ownerWebsiteUserId,
      ownerPhoneMasked: maskPhone(contract.ownerPhone),
      paymentStatus: contract.status,
      receivableAmount: decimal(contract.totalReceivableAmount),
      paidAmount: decimal(contract.paidAmount),
      shortfallAmount: decimal(contract.shortfallAmount),
      unpaidAmount: decimal(contract.unpaidAmount),
      updatedAt: contract.updatedAt,
    })),
    authorizedAccountCount: data.authorizedAccountCount,
  };
}
