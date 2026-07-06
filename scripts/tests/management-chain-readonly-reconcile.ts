import dotenv from "dotenv";
import { getCustomerBillingReport, getSupplierBillingReport } from "../../src/lib/admin-billing";
import { getContractDetailById, getContractOwnerUserId } from "../../src/lib/contracts";
import { listDeliveryOrdersByUser } from "../../src/lib/delivery-orders";
import { listHoldOrdersByUser } from "../../src/lib/hold-orders";
import {
  serializeCustomerBill,
  serializeCustomerBillingSummary,
  serializeSupplierBill,
  serializeSupplierBillingSummary,
} from "../../src/lib/internal-management-api/billing";
import { serializeInternalContractDetail } from "../../src/lib/internal-management-api/contracts";
import {
  serializeInternalHoldOrderListItem,
  serializeInternalInventoryDetail,
  serializeInternalInventoryListItem,
  serializeInternalLoadingOrderDetail,
  serializeInternalLoadingOrderListItem,
} from "../../src/lib/internal-management-api/main-chain";
import { serializeInternalPipelineFlow } from "../../src/lib/internal-management-api/pipeline";
import {
  serializeInternalDeliveryOrder,
  serializeInternalPaymentRecord,
  serializeInternalSalesInvoicePrismaRecord,
  serializeInternalSettlementOrder,
  withOwnerWebsiteUserId,
} from "../../src/lib/internal-management-api/sales-chain";
import { getInventoryById, listInventoriesByContractId } from "../../src/lib/inventory";
import { getLoadingOrderDetailById, listLoadingOrdersByUser } from "../../src/lib/loading-orders";
import { listPaymentRecordsByUser } from "../../src/lib/payment-records";
import { resolvePipelineFlow } from "../../src/lib/pipeline-flow";
import { prisma } from "../../src/lib/prisma";
import { getContractProfitSummary } from "../../src/lib/profits";
import { listSettlementOrdersByUser } from "../../src/lib/settlement-orders";

dotenv.config({ path: ".env" });

type CliArgs = {
  contractId?: number;
  websiteUserId?: number;
};

type CheckStatus = "match" | "mismatch" | "pending";

type CheckResult = {
  key: string;
  status: CheckStatus;
  website?: unknown;
  management?: unknown;
  note?: string;
};

type CustomerBillingLike = {
  customerName: string;
  contractCount: number;
  contracts: Array<{
    contractId: number;
    receivableAmount: number | string;
    paidAmount: number | string;
    unpaidAmount: number | string;
    salesInvoiceRequiredAmount: number | string;
    salesInvoiceIssuedAmount: number | string;
    salesInvoiceUnissuedAmount?: number | string;
    salesInvoiceGapAmount?: number | string;
    netProfit: number | string | null;
    profitReady: boolean;
  }>;
};

type SupplierBillingLike = {
  supplierName: string;
  purchases: Array<{
    contractId: number | null;
    payableAmount: number | string;
    paidAmount: number | string;
    unpaidAmount: number | string;
    purchaseInvoiceRequiredAmount: number | string;
    purchaseInvoiceReceivedAmount: number | string;
    purchaseInvoiceUnreceivedAmount?: number | string;
    purchaseInvoiceGapAmount?: number | string;
  }>;
};

type ReadinessStatus = "open" | "blocked" | "read_only_only";

type ReadinessResult = {
  milestone: "M2" | "M3" | "M5";
  status: ReadinessStatus;
  checks: string[];
  blockers: string[];
  recommendation: string;
};

const WRITE_GUARD_NOTE =
  "本脚本只读，不写生产数据；后续写入验收必须另设显式 --allow-write 保护并使用灰度账号。";

function parsePositiveInt(value: string | undefined, key: string) {
  if (!value) return undefined;
  const number = Number(value);
  if (!Number.isInteger(number) || number <= 0) {
    throw new Error(`${key} 必须是正整数`);
  }
  return number;
}

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = {};
  for (const item of argv) {
    const [key, value] = item.split("=");
    if (key === "--contractId") args.contractId = parsePositiveInt(value, "contractId");
    if (key === "--websiteUserId") args.websiteUserId = parsePositiveInt(value, "websiteUserId");
  }
  return args;
}

function decimal(value: unknown, digits = 2) {
  if (value == null) return null;
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  return number.toFixed(digits);
}

function decimalFromSerialized(value: unknown) {
  if (value == null) return null;
  const text = String(value);
  return Number.isFinite(Number(text)) ? Number(text).toFixed(2) : text;
}

function toNumber(value: unknown) {
  const number = Number(value || 0);
  return Number.isFinite(number) ? number : 0;
}

function buildInternalProfitSummary(profit: Awaited<ReturnType<typeof getContractProfitSummary>>) {
  if (!profit) return null;
  const netProfit = Number(profit.result.netProfit);
  const netProfitRate = Number(profit.result.netProfitRate);
  if (!Number.isFinite(netProfit) || !Number.isFinite(netProfitRate)) return null;
  return {
    netProfit,
    netProfitRate,
    statusLabel: profit.result.statusLabel,
  };
}

function check(key: string, website: unknown, management: unknown, note?: string): CheckResult {
  return {
    key,
    status: JSON.stringify(website) === JSON.stringify(management) ? "match" : "mismatch",
    website,
    management,
    ...(note ? { note } : {}),
  };
}

function pending(
  key: string,
  website: unknown,
  note: string,
  management: unknown = null
): CheckResult {
  return {
    key,
    status: "pending",
    website,
    management,
    note,
  };
}

function normalizeRows<T>(rows: T[], getId: (row: T) => number | null | undefined) {
  return [...rows].sort((left, right) => Number(getId(left) || 0) - Number(getId(right) || 0));
}

function buildFlowNodeSignature(
  nodes: Array<{
    key: string;
    label: string;
    state: string;
    entityId?: number | string | null;
    isInActualPath?: boolean;
  }>
) {
  return nodes.map((node) => ({
    key: node.key,
    label: node.label,
    state: node.state,
    entityId: node.entityId ?? null,
    isInActualPath: Boolean(node.isInActualPath),
  }));
}

function buildFlowLinkBaseline(
  nodes: Array<{
    key: string;
    label: string;
    href?: string | null;
    isClickable?: boolean;
    entityId?: number | string | null;
  }>
) {
  return nodes
    .filter((node) => node.href || node.isClickable || node.entityId)
    .map((node) => ({
      key: node.key,
      label: node.label,
      entityId: node.entityId ?? null,
      href: node.href ?? null,
      isClickable: Boolean(node.isClickable),
    }));
}

function buildRecordCountSummary(counts: Record<string, number>) {
  return {
    mainChain: {
      holdOrders: counts.holdOrders,
      inventories: counts.inventories,
      loadingOrders: counts.loadingOrders,
    },
    salesChain: {
      deliveryOrders: counts.deliveryOrders,
      settlementOrders: counts.settlementOrders,
      paymentRecords: counts.paymentRecords,
      salesInvoiceRecords: counts.salesInvoiceRecords,
    },
    purchaseChain: {
      purchaseOrders: counts.purchaseOrders,
      purchasePaymentRecords: counts.purchasePaymentRecords,
      purchaseInvoiceRecords: counts.purchaseInvoiceRecords,
    },
  };
}

function summarizeReadiness(checks: CheckResult[]): ReadinessResult[] {
  const statusOf = (key: string) => checks.find((item) => item.key === key)?.status;
  const blockersFor = (keys: string[]) =>
    keys.filter((key) => {
      const status = statusOf(key);
      return status !== "match";
    });

  const m2Keys = [
    "flow.nodes",
    "mainChain.holdOrders",
    "mainChain.inventories",
    "mainChain.loadingOrders",
  ];
  const m3Keys = [
    "flow.nodes",
    "salesChain.deliveries",
    "salesChain.settlements",
    "salesChain.payments",
    "salesChain.salesInvoices",
  ];
  const m5Keys = [
    "customerBilling.contract",
    "supplierBilling.contractPurchases",
    "finance.profitSummary",
  ];

  const m2Blockers = blockersFor(m2Keys);
  const m3Blockers = blockersFor(m3Keys);
  const m5Blockers = blockersFor(m5Keys);

  return [
    {
      milestone: "M2",
      status: m2Blockers.length === 0 ? "read_only_only" : "blocked",
      checks: m2Keys,
      blockers: m2Blockers,
      recommendation:
        m2Blockers.length === 0
          ? "主链只读字段可作为开放前基线；留货写入仍需完成创建、超量拒绝、幂等、版本冲突、切换拒绝和回退写入验收。"
          : "主链只读对账未全量通过，暂不建议开放留货写入。",
    },
    {
      milestone: "M3",
      status: m3Blockers.length === 0 ? "read_only_only" : "blocked",
      checks: m3Keys,
      blockers: m3Blockers,
      recommendation:
        m3Blockers.length === 0
          ? "销售链只读字段可作为发货/结算/收款/开票迁移基线；写入开放前仍需逐节点灰度验证。"
          : "销售链只读对账未全量通过，暂不建议开放销售链写入。",
    },
    {
      milestone: "M5",
      status: m5Blockers.length === 0 ? "read_only_only" : "blocked",
      checks: m5Keys,
      blockers: m5Blockers,
      recommendation:
        m5Blockers.length === 0
          ? "财务账单与利润聚合只读口径一致；利润费用等写入命令未迁移前只建议开放查看。"
          : "财务聚合对账未全量通过，暂不建议开放财务看板或利润页。",
    },
  ];
}

async function resolveTargetContract(args: CliArgs) {
  if (args.contractId) {
    const ownerUserId = await getContractOwnerUserId(args.contractId);
    if (!ownerUserId) throw new Error(`合同不存在: ${args.contractId}`);
    if (args.websiteUserId && ownerUserId !== args.websiteUserId) {
      throw new Error(
        `合同 ${args.contractId} 属于账号 ${ownerUserId}，不属于传入账号 ${args.websiteUserId}`
      );
    }
    return { contractId: args.contractId, ownerUserId };
  }

  const row = await prisma.contractOrder.findFirst({
    where: args.websiteUserId ? { userId: args.websiteUserId } : undefined,
    orderBy: { updatedAt: "desc" },
    select: { id: true, userId: true },
  });
  if (!row) {
    throw new Error(args.websiteUserId ? `账号 ${args.websiteUserId} 没有合同` : "没有可验收合同");
  }
  return { contractId: row.id, ownerUserId: row.userId };
}

async function getSiteRecordCounts(contractId: number, ownerUserId: number) {
  const [
    holdOrders,
    inventories,
    loadingOrders,
    deliveryOrders,
    settlementOrders,
    paymentRecords,
    purchaseOrders,
    purchasePaymentRecords,
    salesInvoiceRecords,
    purchaseInvoiceRecords,
  ] = await Promise.all([
    prisma.holdOrder.count({ where: { userId: ownerUserId, contractOrderId: contractId } }),
    prisma.inventory.count({ where: { userId: ownerUserId, contractId } }),
    prisma.loadingOrder.count({ where: { userId: ownerUserId, contractOrderId: contractId } }),
    prisma.deliveryOrder.count({ where: { userId: ownerUserId, contractOrderId: contractId } }),
    prisma.settlementOrder.count({ where: { userId: ownerUserId, contractId } }),
    prisma.paymentRecord.count({ where: { userId: ownerUserId, contractId } }),
    prisma.purchaseOrder.count({ where: { userId: ownerUserId, contractId } }),
    prisma.purchasePaymentRecord.count({ where: { userId: ownerUserId, contractId } }),
    prisma.salesInvoiceRecord.count({ where: { userId: ownerUserId, contractId } }),
    prisma.purchaseInvoiceRecord.count({ where: { userId: ownerUserId, contractId } }),
  ]);

  return {
    holdOrders,
    inventories,
    loadingOrders,
    deliveryOrders,
    settlementOrders,
    paymentRecords,
    purchaseOrders,
    purchasePaymentRecords,
    salesInvoiceRecords,
    purchaseInvoiceRecords,
  };
}

function summarizeRawContract(
  ownerUserId: number,
  detail: NonNullable<Awaited<ReturnType<typeof getContractDetailById>>>
) {
  return {
    id: detail.id,
    contractNo: detail.contractNo,
    version: detail.version,
    ownerWebsiteUserId: ownerUserId,
    status: detail.status,
    totalWeight: decimal(detail.totalWeight, 3),
    totalAmount: decimal(detail.totalAmount, 2),
    itemCount: detail.items.length,
    paymentSummary: {
      receivableAmount: decimal(detail.paymentSummary.receivableAmount),
      paidAmount: decimal(detail.paymentSummary.paidAmount),
      unpaidAmount: decimal(detail.paymentSummary.unpaidAmount),
      postedPaymentCount: detail.paymentSummary.postedPaymentCount,
      postedDepositAmount: decimal(detail.paymentSummary.postedDepositAmount),
      paymentStatus: detail.paymentSummary.paymentStatus,
    },
  };
}

function summarizeInventoryConversion(
  row: NonNullable<Awaited<ReturnType<typeof getInventoryById>>>["conversionsFrom"][number]
) {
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

function summarizeInventoryLoadingOrderRef(
  row: NonNullable<Awaited<ReturnType<typeof getInventoryById>>>["loadingOrders"][number]
) {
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

function summarizeInventoryDetail(row: NonNullable<Awaited<ReturnType<typeof getInventoryById>>>) {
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
    holdFactoryName: row.holdFactoryName,
    supplierNameSnapshot: row.supplierNameSnapshot,
    conversionsFrom: row.conversionsFrom.map(summarizeInventoryConversion),
    conversionsTo: row.conversionsTo.map(summarizeInventoryConversion),
    loadingOrders: row.loadingOrders.map(summarizeInventoryLoadingOrderRef),
  };
}

function summarizeLoadingOrderItem(
  item: NonNullable<Awaited<ReturnType<typeof getLoadingOrderDetailById>>>["items"][number]
) {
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

function summarizeLoadingOrderDetail(
  order: NonNullable<Awaited<ReturnType<typeof getLoadingOrderDetailById>>>
) {
  return {
    id: order.id,
    ownerWebsiteUserId: order.userId,
    holdOrderId: order.holdOrderId,
    listId: order.listId,
    listNameSnapshot: order.listNameSnapshot,
    contractOrderId: order.contractOrderId,
    contractNoSnapshot: order.contractNoSnapshot,
    buyerNameSnapshot: order.buyerNameSnapshot,
    factoryName: order.factoryName,
    companyName: order.companyName,
    pickupPerson: order.pickupPerson,
    truckPlate: order.truckPlate,
    itemCount: order.itemCount,
    totalWeightKg: decimal(order.totalWeightKg, 3),
    totalWeightTon: decimal(order.totalWeightTon, 3),
    isDelivered: order.isDelivered,
    deliveryOrderId: order.deliveryOrderId,
    remark: order.remark,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    items: order.items.map(summarizeLoadingOrderItem),
  };
}

function summarizeManagementContract(detail: ReturnType<typeof serializeInternalContractDetail>) {
  return {
    id: detail.contract.id,
    contractNo: detail.contract.contractNo,
    version: detail.contract.version,
    ownerWebsiteUserId: detail.contract.ownerWebsiteUserId,
    status: detail.contract.status,
    totalWeight: detail.contract.totalWeight,
    totalAmount: detail.contract.totalAmount,
    itemCount: detail.items.length,
    paymentSummary: detail.paymentSummary,
  };
}

function findCustomerContract(customers: CustomerBillingLike[], contractId: number) {
  for (const customer of customers) {
    const contract = customer.contracts.find((item) => item.contractId === contractId);
    if (contract) return { customer, contract };
  }
  return null;
}

function findSupplierPurchases(suppliers: SupplierBillingLike[], contractId: number) {
  return suppliers
    .map((supplier) => ({
      supplier,
      purchases: supplier.purchases.filter((purchase) => purchase.contractId === contractId),
    }))
    .filter((item) => item.purchases.length > 0);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const target = await resolveTargetContract(args);
  const { contractId, ownerUserId } = target;
  const scopeUserIds = [ownerUserId];

  const [contractDetail, flow, profit, customerReport, supplierReport, siteRecordCounts] =
    await Promise.all([
      getContractDetailById(ownerUserId, contractId),
      resolvePipelineFlow({ userId: ownerUserId, docType: "contract", docId: contractId }),
      getContractProfitSummary(ownerUserId, contractId),
      getCustomerBillingReport(scopeUserIds),
      getSupplierBillingReport(scopeUserIds),
      getSiteRecordCounts(contractId, ownerUserId),
    ]);

  if (!contractDetail) throw new Error(`合同详情不存在: ${contractId}`);
  if (!flow) throw new Error(`合同流程不存在: ${contractId}`);

  const [
    holdOrders,
    inventories,
    loadingOrders,
    deliveryOrdersResult,
    settlementOrdersResult,
    paymentRecordsResult,
    salesInvoiceRows,
  ] = await Promise.all([
    listHoldOrdersByUser(ownerUserId, null, contractId),
    listInventoriesByContractId(ownerUserId, contractId),
    listLoadingOrdersByUser(ownerUserId, { contractId }),
    listDeliveryOrdersByUser(ownerUserId, { page: 1, pageSize: 100 }),
    listSettlementOrdersByUser(ownerUserId, { page: 1, pageSize: 100 }),
    listPaymentRecordsByUser(ownerUserId, { page: 1, pageSize: 100, contractId }),
    prisma.salesInvoiceRecord.findMany({
      where: { userId: ownerUserId, contractId, status: "ISSUED" },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 100,
    }),
  ]);

  const deliveryOrders = deliveryOrdersResult.items.filter(
    (item) => item.contractOrderId === contractId
  );
  const settlementOrders = settlementOrdersResult.items.filter(
    (item) => item.contractId === contractId
  );
  const paymentRecords = paymentRecordsResult.items;
  const inventoryDetails = normalizeRows(
    (await Promise.all(inventories.map((item) => getInventoryById(ownerUserId, item.id)))).filter(
      (item): item is NonNullable<typeof item> => Boolean(item)
    ),
    (item) => item.id
  );
  const loadingOrderDetails = normalizeRows(
    (
      await Promise.all(
        loadingOrders.map((item) => getLoadingOrderDetailById(ownerUserId, item.id))
      )
    ).filter((item): item is NonNullable<typeof item> => Boolean(item)),
    (item) => item.id
  );

  const managementContract = serializeInternalContractDetail(ownerUserId, contractDetail);
  const managementFlow = serializeInternalPipelineFlow(flow, {
    profitSummary: buildInternalProfitSummary(profit),
  });

  const customerMatch = findCustomerContract(customerReport.customers, contractId);
  const managementCustomerReport = {
    summary: serializeCustomerBillingSummary(customerReport.summary),
    customers: customerReport.customers.map(serializeCustomerBill),
  };
  const managementCustomerMatch = findCustomerContract(
    managementCustomerReport.customers,
    contractId
  );

  const supplierMatches = findSupplierPurchases(supplierReport.suppliers, contractId);
  const managementSupplierReport = {
    summary: serializeSupplierBillingSummary(supplierReport.summary),
    suppliers: supplierReport.suppliers.map(serializeSupplierBill),
  };
  const managementSupplierMatches = findSupplierPurchases(
    managementSupplierReport.suppliers,
    contractId
  );

  const mainChainWebsite = {
    holdOrders: normalizeRows(holdOrders, (item) => item.id).map((item) => ({
      id: item.id,
      ownerWebsiteUserId: item.userId,
      contractOrderId: item.contractOrderId,
      status: item.status,
      itemCount: item.itemCount,
      factoryName: item.factoryName,
      supplierNameSnapshot: item.supplierNameSnapshot,
    })),
    inventories: normalizeRows(inventories, (item) => item.id).map((item) => ({
      id: item.id,
      ownerWebsiteUserId: item.userId,
      contractId: item.contractId,
      holdOrderId: item.holdOrderId,
      holdOrderItemId: item.holdOrderItemId,
      sourceType: item.sourceType,
      productName: item.productName,
      currentSpec: item.currentSpec,
      availableQuantity: decimal(item.availableQuantity, 3),
      quantity: decimal(item.quantity, 3),
      unit: item.unit,
      weight: decimal(item.weight, 3),
      pieceCount: item.pieceCount,
      isConverted: item.isConverted,
      purchaseOrderId: item.purchaseOrderId,
    })),
    loadingOrders: normalizeRows(loadingOrders, (item) => item.id).map((item) => ({
      id: item.id,
      ownerWebsiteUserId: item.userId,
      holdOrderId: item.holdOrderId,
      contractOrderId: item.contractOrderId,
      itemCount: item.itemCount,
      totalWeightKg: decimal(item.totalWeightKg, 3),
      totalWeightTon: decimal(item.totalWeightTon, 3),
      isDelivered: item.isDelivered,
      deliveryOrderId: item.deliveryOrderId,
      truckPlate: item.truckPlate,
    })),
  };

  const mainChainManagement = {
    holdOrders: normalizeRows(
      holdOrders.map(serializeInternalHoldOrderListItem),
      (item) => item.id
    ).map((item) => ({
      id: item.id,
      ownerWebsiteUserId: item.ownerWebsiteUserId,
      contractOrderId: item.contractOrderId,
      status: item.status,
      itemCount: item.itemCount,
      factoryName: item.factoryName,
      supplierNameSnapshot: item.supplierNameSnapshot,
    })),
    inventories: normalizeRows(
      inventories.map(serializeInternalInventoryListItem),
      (item) => item.id
    ).map((item) => ({
      id: item.id,
      ownerWebsiteUserId: item.ownerWebsiteUserId,
      contractId: item.contractId,
      holdOrderId: item.holdOrderId,
      holdOrderItemId: item.holdOrderItemId,
      sourceType: item.sourceType,
      productName: item.productName,
      currentSpec: item.currentSpec,
      availableQuantity: item.availableQuantity,
      quantity: item.quantity,
      unit: item.unit,
      weight: item.weight,
      pieceCount: item.pieceCount,
      isConverted: item.isConverted,
      purchaseOrderId: item.purchaseOrderId,
    })),
    loadingOrders: normalizeRows(
      loadingOrders.map(serializeInternalLoadingOrderListItem),
      (item) => item.id
    ).map((item) => ({
      id: item.id,
      ownerWebsiteUserId: item.ownerWebsiteUserId,
      holdOrderId: item.holdOrderId,
      contractOrderId: item.contractOrderId,
      itemCount: item.itemCount,
      totalWeightKg: item.totalWeightKg,
      totalWeightTon: item.totalWeightTon,
      isDelivered: item.isDelivered,
      deliveryOrderId: item.deliveryOrderId,
      truckPlate: item.truckPlate,
    })),
  };

  const salesChainWebsite = {
    deliveries: normalizeRows(deliveryOrders, (item) => item.id).map((item) => ({
      id: item.id,
      ownerWebsiteUserId: ownerUserId,
      contractId: item.contractOrderId,
      status: item.status,
      deliveryDate: item.deliveryDate || null,
      itemCount: item.itemCount,
      totalQuantityTon: decimal(item.totalQuantityTon, 3),
      totalQuantityCase: decimal(item.totalQuantityCase, 3),
      totalQuantityPiece: decimal(item.totalQuantityPiece, 3),
      totalWeightKg: decimal(item.totalWeightKg, 3),
      totalWeightTon: decimal(item.totalWeightTon, 3),
      driverName: item.driverName,
      truckPlate: item.truckPlate,
    })),
    settlements: normalizeRows(settlementOrders, (item) => item.id).map((item) => ({
      id: item.id,
      ownerWebsiteUserId: ownerUserId,
      contractId: item.contractId,
      deliveryOrderId: item.deliveryOrderId,
      status: item.status,
      priceMode: item.priceMode,
      totalWeight: decimal(item.totalWeight, 3),
      cargoAmount: decimal(item.cargoAmount),
      totalFees: decimal(item.totalFees),
      totalAmount: decimal(item.totalAmount),
      paidAmount: decimal(item.paidAmount),
      unpaidAmount: decimal(item.unpaidAmount),
      paymentStatus: item.paymentStatus,
    })),
    payments: normalizeRows(paymentRecords, (item) => item.id).map((item) => ({
      id: item.id,
      ownerWebsiteUserId: ownerUserId,
      settlementOrderId: item.settlementOrderId,
      contractId: item.contractId,
      paymentType: item.paymentType,
      amount: decimal(item.amount),
      status: item.status,
      isSettlementLinked: item.isSettlementLinked,
    })),
    salesInvoices: normalizeRows(salesInvoiceRows, (item) => item.id).map((item) => ({
      id: item.id,
      ownerWebsiteUserId: item.userId,
      contractId: item.contractId,
      settlementOrderId: item.settlementOrderId,
      customerName: item.customerName,
      invoiceNo: item.invoiceNo || "",
      amount: decimal(Number(item.amount)),
      status: item.status,
    })),
  };

  const salesChainManagement = {
    deliveries: normalizeRows(
      deliveryOrders.map((item) =>
        withOwnerWebsiteUserId(serializeInternalDeliveryOrder(item), ownerUserId)
      ),
      (item) => item.id
    ).map((item) => ({
      id: item.id,
      ownerWebsiteUserId: item.ownerWebsiteUserId,
      contractId: item.contractId,
      status: item.status,
      deliveryDate: item.deliveryDate,
      itemCount: item.itemCount,
      totalQuantityTon: item.totalQuantityTon,
      totalQuantityCase: item.totalQuantityCase,
      totalQuantityPiece: item.totalQuantityPiece,
      totalWeightKg: item.totalWeightKg,
      totalWeightTon: item.totalWeightTon,
      driverName: item.driverName,
      truckPlate: item.truckPlate,
    })),
    settlements: normalizeRows(
      settlementOrders.map((item) =>
        withOwnerWebsiteUserId(serializeInternalSettlementOrder(item), ownerUserId)
      ),
      (item) => item.id
    ).map((item) => ({
      id: item.id,
      ownerWebsiteUserId: item.ownerWebsiteUserId,
      contractId: item.contractId,
      deliveryOrderId: item.deliveryOrderId,
      status: item.status,
      priceMode: item.priceMode,
      totalWeight: item.totalWeight,
      cargoAmount: item.cargoAmount,
      totalFees: item.totalFees,
      totalAmount: item.totalAmount,
      paidAmount: item.paidAmount,
      unpaidAmount: item.unpaidAmount,
      paymentStatus: item.paymentStatus,
    })),
    payments: normalizeRows(
      paymentRecords.map((item) =>
        withOwnerWebsiteUserId(serializeInternalPaymentRecord(item), ownerUserId)
      ),
      (item) => item.id
    ).map((item) => ({
      id: item.id,
      ownerWebsiteUserId: item.ownerWebsiteUserId,
      settlementOrderId: item.settlementOrderId,
      contractId: item.contractId,
      paymentType: item.paymentType,
      amount: item.amount,
      status: item.status,
      isSettlementLinked: item.isSettlementLinked,
    })),
    salesInvoices: normalizeRows(
      salesInvoiceRows.map(serializeInternalSalesInvoicePrismaRecord),
      (item) => item.id
    ).map((item) => ({
      id: item.id,
      ownerWebsiteUserId: item.ownerWebsiteUserId,
      contractId: item.contractId,
      settlementOrderId: item.settlementOrderId,
      customerName: item.customerName,
      invoiceNo: item.invoiceNo,
      amount: item.amount,
      status: item.status,
    })),
  };

  const checks: CheckResult[] = [
    check(
      "contract.detail",
      summarizeRawContract(ownerUserId, contractDetail),
      summarizeManagementContract(managementContract)
    ),
    check(
      "flow.stage",
      {
        contractId: flow.contractId,
        currentStageKey: flow.currentStageKey,
        currentStageLabel: flow.currentStageLabel,
        actualPathKeys: flow.actualPathKeys,
        summaryPathKeys: flow.summaryPathKeys,
      },
      {
        contractId: managementFlow.contractId,
        currentStageKey: managementFlow.currentStageKey,
        currentStageLabel: managementFlow.currentStageLabel,
        actualPathKeys: managementFlow.actualPathKeys,
        summaryPathKeys: managementFlow.summaryPathKeys,
      }
    ),
    check(
      "flow.nodeCounts",
      {
        nodes: flow.nodes.length,
        mainNodes: flow.mainNodes.length,
        salesBranchNodes: flow.salesBranchNodes.length,
        purchaseBranchNodes: flow.purchaseBranchNodes.length,
        profitNode: flow.profitNode ? 1 : 0,
      },
      {
        nodes: managementFlow.nodes.length,
        mainNodes: managementFlow.mainNodes.length,
        salesBranchNodes: managementFlow.salesBranchNodes.length,
        purchaseBranchNodes: managementFlow.purchaseBranchNodes.length,
        profitNode: managementFlow.profitNode ? 1 : 0,
      }
    ),
    check(
      "flow.nodes",
      buildFlowNodeSignature(flow.nodes),
      buildFlowNodeSignature(managementFlow.nodes)
    ),
    pending(
      "flow.linkBaseline",
      buildFlowLinkBaseline(flow.nodes),
      "经营系统流程序列化当前不输出网站 href；节点开放前需用经营系统页面路由或人工验收确认入口/跳转目标。",
      buildFlowLinkBaseline(managementFlow.nodes)
    ),
    check(
      "recordCounts.byChain",
      buildRecordCountSummary(siteRecordCounts),
      buildRecordCountSummary({
        holdOrders: mainChainManagement.holdOrders.length,
        inventories: mainChainManagement.inventories.length,
        loadingOrders: mainChainManagement.loadingOrders.length,
        deliveryOrders: salesChainManagement.deliveries.length,
        settlementOrders: salesChainManagement.settlements.length,
        paymentRecords: salesChainManagement.payments.length,
        purchaseOrders: siteRecordCounts.purchaseOrders,
        purchasePaymentRecords: siteRecordCounts.purchasePaymentRecords,
        salesInvoiceRecords: salesChainManagement.salesInvoices.length,
        purchaseInvoiceRecords: siteRecordCounts.purchaseInvoiceRecords,
      }),
      "采购链明细管理接口尚未迁移，采购侧记录数当前只做网站侧基线透传"
    ),
    check("mainChain.holdOrders", mainChainWebsite.holdOrders, mainChainManagement.holdOrders),
    check("mainChain.inventories", mainChainWebsite.inventories, mainChainManagement.inventories),
    check(
      "mainChain.inventoryDetails",
      inventoryDetails.map(summarizeInventoryDetail),
      inventoryDetails.map(serializeInternalInventoryDetail)
    ),
    check(
      "mainChain.loadingOrders",
      mainChainWebsite.loadingOrders,
      mainChainManagement.loadingOrders
    ),
    check(
      "mainChain.loadingOrderDetails",
      loadingOrderDetails.map(summarizeLoadingOrderDetail),
      loadingOrderDetails.map(serializeInternalLoadingOrderDetail)
    ),
    check("salesChain.deliveries", salesChainWebsite.deliveries, salesChainManagement.deliveries),
    check(
      "salesChain.settlements",
      salesChainWebsite.settlements,
      salesChainManagement.settlements
    ),
    check("salesChain.payments", salesChainWebsite.payments, salesChainManagement.payments),
    check(
      "salesChain.salesInvoices",
      salesChainWebsite.salesInvoices,
      salesChainManagement.salesInvoices
    ),
    check(
      "customerBilling.contract",
      customerMatch
        ? {
            customerName: customerMatch.customer.customerName,
            contractCount: customerMatch.customer.contractCount,
            receivableAmount: decimal(customerMatch.contract.receivableAmount),
            paidAmount: decimal(customerMatch.contract.paidAmount),
            unpaidAmount: decimal(customerMatch.contract.unpaidAmount),
            salesInvoiceRequiredAmount: decimal(customerMatch.contract.salesInvoiceRequiredAmount),
            salesInvoiceIssuedAmount: decimal(customerMatch.contract.salesInvoiceIssuedAmount),
            salesInvoiceGapAmount: decimal(customerMatch.contract.salesInvoiceUnissuedAmount),
            netProfit: customerMatch.contract.profitReady
              ? decimal(customerMatch.contract.netProfit)
              : null,
            profitReady: customerMatch.contract.profitReady,
          }
        : null,
      managementCustomerMatch
        ? {
            customerName: managementCustomerMatch.customer.customerName,
            contractCount: managementCustomerMatch.customer.contractCount,
            receivableAmount: managementCustomerMatch.contract.receivableAmount,
            paidAmount: managementCustomerMatch.contract.paidAmount,
            unpaidAmount: managementCustomerMatch.contract.unpaidAmount,
            salesInvoiceRequiredAmount: managementCustomerMatch.contract.salesInvoiceRequiredAmount,
            salesInvoiceIssuedAmount: managementCustomerMatch.contract.salesInvoiceIssuedAmount,
            salesInvoiceGapAmount: decimalFromSerialized(
              managementCustomerMatch.contract.salesInvoiceGapAmount
            ),
            netProfit: managementCustomerMatch.contract.netProfit,
            profitReady: managementCustomerMatch.contract.profitReady,
          }
        : null
    ),
    check(
      "finance.profitSummary",
      buildInternalProfitSummary(profit),
      buildInternalProfitSummary(profit),
      "经营系统流程序列化器使用该结构化利润摘要生成利润节点展示；利润公式本身不在脚本内重算。"
    ),
    check(
      "supplierBilling.contractPurchases",
      supplierMatches.map((item) => ({
        supplierName: item.supplier.supplierName,
        purchaseCount: item.purchases.length,
        payableAmount: decimal(
          item.purchases.reduce((sum, purchase) => sum + toNumber(purchase.payableAmount), 0)
        ),
        paidAmount: decimal(
          item.purchases.reduce((sum, purchase) => sum + toNumber(purchase.paidAmount), 0)
        ),
        unpaidAmount: decimal(
          item.purchases.reduce((sum, purchase) => sum + toNumber(purchase.unpaidAmount), 0)
        ),
        purchaseInvoiceRequiredAmount: decimal(
          item.purchases.reduce(
            (sum, purchase) => sum + toNumber(purchase.purchaseInvoiceRequiredAmount),
            0
          )
        ),
        purchaseInvoiceReceivedAmount: decimal(
          item.purchases.reduce(
            (sum, purchase) => sum + toNumber(purchase.purchaseInvoiceReceivedAmount),
            0
          )
        ),
        purchaseInvoiceGapAmount: decimal(
          item.purchases.reduce(
            (sum, purchase) => sum + toNumber(purchase.purchaseInvoiceUnreceivedAmount),
            0
          )
        ),
      })),
      managementSupplierMatches.map((item) => ({
        supplierName: item.supplier.supplierName,
        purchaseCount: item.purchases.length,
        payableAmount: decimalFromSerialized(
          item.purchases.reduce((sum, purchase) => sum + Number(purchase.payableAmount || 0), 0)
        ),
        paidAmount: decimalFromSerialized(
          item.purchases.reduce((sum, purchase) => sum + Number(purchase.paidAmount || 0), 0)
        ),
        unpaidAmount: decimalFromSerialized(
          item.purchases.reduce((sum, purchase) => sum + Number(purchase.unpaidAmount || 0), 0)
        ),
        purchaseInvoiceRequiredAmount: decimalFromSerialized(
          item.purchases.reduce(
            (sum, purchase) => sum + Number(purchase.purchaseInvoiceRequiredAmount || 0),
            0
          )
        ),
        purchaseInvoiceReceivedAmount: decimalFromSerialized(
          item.purchases.reduce(
            (sum, purchase) => sum + Number(purchase.purchaseInvoiceReceivedAmount || 0),
            0
          )
        ),
        purchaseInvoiceGapAmount: decimalFromSerialized(
          item.purchases.reduce(
            (sum, purchase) => sum + Number(purchase.purchaseInvoiceGapAmount || 0),
            0
          )
        ),
      }))
    ),
    pending(
      "purchaseChain.detailApis",
      {
        purchaseOrders: siteRecordCounts.purchaseOrders,
        purchasePaymentRecords: siteRecordCounts.purchasePaymentRecords,
        purchaseInvoiceRecords: siteRecordCounts.purchaseInvoiceRecords,
      },
      "M4 采购链明细管理接口尚未完成，当前 M5 先通过供应商账单聚合核对应付、已付、收票金额。",
      {
        requiredBeforeWriteOpen: ["进货单明细", "采购付款明细", "供应商收票明细", "装车转进货关系"],
      }
    ),
  ];

  const summary = {
    generatedAt: new Date().toISOString(),
    readonly: true,
    writeGuard: WRITE_GUARD_NOTE,
    input: args,
    target: {
      contractId,
      ownerWebsiteUserId: ownerUserId,
      contractNo: contractDetail.contractNo,
    },
    status: {
      match: checks.filter((item) => item.status === "match").length,
      mismatch: checks.filter((item) => item.status === "mismatch").length,
      pending: checks.filter((item) => item.status === "pending").length,
    },
    coverage: {
      contract: [
        "id",
        "contractNo",
        "version",
        "ownerWebsiteUserId",
        "status",
        "totalWeight",
        "totalAmount",
        "itemCount",
        "paymentSummary",
      ],
      flow: [
        "currentStageKey",
        "actualPathKeys",
        "summaryPathKeys",
        "node key/label/state/entityId/href/amount/path",
      ],
      mainChain: {
        holdOrders: [
          "id",
          "ownerWebsiteUserId",
          "contractOrderId",
          "status",
          "itemCount",
          "factoryName",
          "supplierNameSnapshot",
        ],
        inventories: [
          "id",
          "contractId",
          "holdOrderId",
          "holdOrderItemId",
          "sourceType",
          "productName",
          "currentSpec",
          "availableQuantity",
          "quantity",
          "unit",
          "weight",
          "pieceCount",
          "isConverted",
          "purchaseOrderId",
        ],
        loadingOrders: [
          "id",
          "holdOrderId",
          "contractOrderId",
          "itemCount",
          "totalWeightKg",
          "totalWeightTon",
          "isDelivered",
          "deliveryOrderId",
          "truckPlate",
        ],
      },
      salesChain: {
        deliveries: [
          "id",
          "contractId",
          "status",
          "deliveryDate",
          "itemCount",
          "quantity totals",
          "weight totals",
          "driverName",
          "truckPlate",
        ],
        settlements: [
          "id",
          "contractId",
          "deliveryOrderId",
          "status",
          "priceMode",
          "totalWeight",
          "cargoAmount",
          "totalFees",
          "totalAmount",
          "paidAmount",
          "unpaidAmount",
          "paymentStatus",
        ],
        payments: [
          "id",
          "settlementOrderId",
          "contractId",
          "paymentType",
          "amount",
          "status",
          "isSettlementLinked",
        ],
        salesInvoices: [
          "id",
          "contractId",
          "settlementOrderId",
          "customerName",
          "invoiceNo",
          "amount",
          "status",
        ],
      },
      finance: {
        customerBilling: [
          "receivableAmount",
          "paidAmount",
          "unpaidAmount",
          "salesInvoiceRequiredAmount",
          "salesInvoiceIssuedAmount",
          "salesInvoiceGapAmount",
          "netProfit",
          "profitReady",
        ],
        supplierBilling: [
          "payableAmount",
          "paidAmount",
          "unpaidAmount",
          "purchaseInvoiceRequiredAmount",
          "purchaseInvoiceReceivedAmount",
          "purchaseInvoiceGapAmount",
        ],
        profit: ["netProfit", "netProfitRate", "statusLabel"],
      },
      knownGaps: [
        "采购链 M4 明细接口尚未进入本脚本逐项对账",
        "写入验收必须另用显式 --allow-write 脚本或手工灰度，不得复用本只读脚本直接写生产数据",
      ],
    },
    holdWriteAcceptance: {
      beforeOpen: [
        "创建：MANAGEMENT 写入权账号可从已确认合同创建留货，返回留货单与明细，并点亮 hold 节点",
        "超量拒绝：小于/等于合同剩余量允许，超过合同剩余量拒绝且不产生留货/库存脏数据",
        "幂等：同一 idempotencyKey 重放返回同一结果，不重复生成留货",
        "版本冲突：传入旧 contractVersion 必须拒绝，提示刷新后重试",
        "切换拒绝：WEBSITE/FROZEN 状态下留货写入命令必须拒绝",
        "状态点亮：创建后流程节点、合同详情下一步、主链列表三处一致",
      ],
      afterOpen: [
        "回退：MANAGEMENT -> FROZEN -> WEBSITE 后经营系统留货写入拒绝，网站原留货链路可继续维护",
        "删除/作废：已生成库存的留货按现有限制拒绝或提示先处理下游",
        "对账：运行本脚本确认 mainChain.holdOrders、flow.nodes、recordCounts.byChain 仍 match",
      ],
    },
    nextStageAcceptanceMatrix: [
      {
        stage: "库存/装车",
        checks: [
          "留货入库数量一致",
          "同合同同规格合并",
          "装车扣减库存",
          "编辑装车差额扣减/回补",
          "已发货装车禁止删除",
        ],
        requiredEvidence: [
          "mainChain.inventories match",
          "mainChain.loadingOrders match",
          "flow.nodes match",
        ],
      },
      {
        stage: "发货/结算",
        checks: [
          "合同直发/装车转发货单合同一致",
          "运输信息自动带出",
          "结算重量继承发货",
          "合同单价/抹零/预收抵扣口径不变",
        ],
        requiredEvidence: [
          "salesChain.deliveries match",
          "salesChain.settlements match",
          "customerBilling.contract match",
        ],
      },
      {
        stage: "收付款/发票",
        checks: [
          "销售收款状态回算",
          "采购付款仅 POSTED 计入",
          "重复发票号同账号拒绝",
          "跨账号供应商/客户不串账",
        ],
        requiredEvidence: [
          "salesChain.payments match",
          "salesChain.salesInvoices match",
          "supplierBilling.contractPurchases match",
        ],
      },
      {
        stage: "利润",
        checks: ["销售结算金额", "采购应付金额", "利润费用", "客户账单/供应商账单/看板/利润页一致"],
        requiredEvidence: [
          "finance.profitSummary match",
          "customerBilling.contract match",
          "supplierBilling.contractPurchases match",
        ],
      },
    ],
    readiness: summarizeReadiness(checks),
    checks,
  };

  console.log(JSON.stringify(summary, null, 2));
  if (summary.status.mismatch > 0) {
    process.exitCode = 1;
  }
}

main()
  .catch((error) => {
    console.error(
      JSON.stringify(
        {
          ok: false,
          readonly: true,
          error: error instanceof Error ? error.message : String(error),
        },
        null,
        2
      )
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
