// src/lib/pipeline-flow.ts

import { formatDateTimeInShanghai } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import type {
  PipelineDocumentType,
  PipelineFlow,
  PipelineNextAction,
  PipelineNextActionKey,
  PipelineNode,
  PipelineNodeState,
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
  payment: "回款",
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
  createdAt: Date;
  updatedAt: Date;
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
  paymentStatus: string;
  paidAmount: number | null;
  totalAmount: number | null;
  acceptedShortfallAmount: number | null;
  updatedAt: Date;
};

type PaymentRef = {
  id: number;
  settlementOrderId: number;
  createdAt: Date;
  updatedAt: Date;
};

type FlowPreviewTarget = PipelineNextActionKey | null;

type FlowContext = {
  contract: ContractRef | null;
  hold: HoldRef | null;
  inventory: InventoryRef | null;
  purchase: PurchaseRef | null;
  loading: LoadingRef | null;
  delivery: DeliveryRef | null;
  settlement: SettlementRef | null;
  payment: PaymentRef | null;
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
  if (key === "loading") return `/favorites/loading-orders/${id}`;
  if (key === "delivery") return `/favorites/delivery-orders/${id}`;
  if (key === "settlement") return `/favorites/settlement-orders/${id}`;
  if (
    key === "payable" ||
    key === "salesInvoice" ||
    key === "purchasePayment" ||
    key === "invoice" ||
    key === "profit"
  ) {
    return null;
  }
  return `/favorites/payment-records/${id}`;
}

function buildInventoryListHref(params: {
  contractId?: number | null;
  holdId?: number | null;
}) {
  const query = new URLSearchParams();
  if (params.contractId) query.set("contractId", String(params.contractId));
  if (params.holdId) query.set("holdOrderId", String(params.holdId));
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

function latestByDate<T extends { updatedAt?: Date; createdAt?: Date }>(rows: T[]) {
  return [...rows].sort((a, b) => {
    const aTime = a.updatedAt?.getTime() || a.createdAt?.getTime() || 0;
    const bTime = b.updatedAt?.getTime() || b.createdAt?.getTime() || 0;
    return bTime - aTime;
  })[0] || null;
}

async function getContractRef(userId: number, contractId: number): Promise<ContractRef | null> {
  const row = await prisma.contractOrder.findFirst({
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
  });

  if (!row) return null;
  return {
    id: row.id,
    userId: row.userId,
    ownerPhone: row.user.phone,
    contractNo: row.contractNo,
    customerName: row.customerName,
    buyerName: row.buyerName,
    totalAmount: toNumber(row.totalAmount),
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

async function getSettlementRef(userId: number, settlementId: number): Promise<SettlementRef | null> {
  try {
    const rows = (await prisma.$queryRawUnsafe(
      `
        SELECT
          id,
          delivery_order_id AS deliveryOrderId,
          contract_id AS contractId,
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
        paymentStatus: true,
        paidAmount: true,
        totalAmount: true,
        updatedAt: true,
      },
    });
    return row
      ? {
          id: row.id,
          deliveryOrderId: row.deliveryOrderId,
          contractId: row.contractId,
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
    settlementOrderId: number;
    createdAt: Date;
    updatedAt: Date;
  }> = [];
  try {
    rows = (await prisma.$queryRawUnsafe(
      `
        SELECT
          id,
          settlement_order_id AS settlementOrderId,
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
    if (isMissingColumnOrTable(error)) return null;
    throw error;
  }
  const row = rows[0];
  return row
    ? {
        id: row.id,
        settlementOrderId: row.settlementOrderId,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      }
    : null;
}

async function getContractChainRefs(userId: number, contractId: number) {
  const [holds, inventories, purchases, loadings, deliveries, settlements, payments] =
    await Promise.all([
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
          paymentStatus: true,
          paidAmount: true,
          totalAmount: true,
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
                pr.created_at AS createdAt,
                pr.updated_at AS updatedAt
              FROM payment_records pr
              INNER JOIN settlement_orders so ON so.id = pr.settlement_order_id
              WHERE pr.user_id = ?
                AND (pr.contract_id = ? OR so.contract_id = ?)
              ORDER BY pr.payment_date DESC, pr.id DESC
            `,
            userId,
            contractId,
            contractId
          )) as Array<{ id: number; settlementOrderId: number; createdAt: Date; updatedAt: Date }>;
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
      paymentStatus: row.paymentStatus,
      paidAmount: toNumber(row.paidAmount),
      totalAmount: toNumber(row.totalAmount),
      acceptedShortfallAmount: 0,
      updatedAt: row.updatedAt,
    })),
    payments: payments.map((row) => ({
      id: row.id,
      settlementOrderId: row.settlementOrderId,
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
      loading,
      delivery,
      settlement,
      payment,
      currentStageKey: "contract",
      previewTarget,
    };
  }

  if (docType === "hold") {
    const hold = await getHoldRef(userId, docId);
    if (!hold || !hold.contractOrderId) return null;
    const contract = await getContractRef(userId, hold.contractOrderId);
    if (!contract) return null;
    const refs = await getContractChainRefs(userId, contract.id);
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
      loading,
      delivery,
      settlement,
      payment,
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
    const hold =
      loading.holdOrderId != null
        ? refs.holds.find((item) => item.id === loading.holdOrderId) || null
        : null;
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
      inventory: latestByDate(refs.inventories.filter((item) => item.holdOrderId === hold?.id)) || null,
      purchase:
        latestByDate(refs.purchases.filter((item) => item.sourceLoadingOrderId === loading.id)) ||
        latestByDate(refs.purchases) ||
        null,
      loading,
      delivery,
      settlement,
      payment,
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
    const settlement =
      refs.settlements.find((item) => item.deliveryOrderId === delivery.id) || null;
    const payment =
      settlement != null
        ? latestByDate(refs.payments.filter((item) => item.settlementOrderId === settlement.id))
        : null;

    return {
      contract,
      hold,
      inventory: latestByDate(refs.inventories.filter((item) => item.holdOrderId === hold?.id)) || null,
      purchase:
        loading != null
          ? latestByDate(refs.purchases.filter((item) => item.sourceLoadingOrderId === loading.id)) ||
            latestByDate(refs.purchases)
          : latestByDate(refs.purchases) || null,
      loading,
      delivery,
      settlement,
      payment,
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
      loading,
      delivery,
      settlement,
      payment,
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
      loading,
      delivery,
      settlement,
      payment,
      currentStageKey: "purchase",
      previewTarget,
    };
  }

  const payment = docType === "payment" ? await getPaymentRef(userId, docId) : null;
  const settlement =
    docType === "payment"
      ? payment
        ? await getSettlementRef(userId, payment.settlementOrderId)
        : null
      : await getSettlementRef(userId, docId);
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
    inventory: latestByDate(refs.inventories.filter((item) => item.holdOrderId === hold?.id)) || null,
    purchase:
      loading != null
        ? latestByDate(refs.purchases.filter((item) => item.sourceLoadingOrderId === loading.id)) ||
          latestByDate(refs.purchases)
        : latestByDate(refs.purchases) || null,
    loading,
    delivery,
    settlement,
    payment:
      payment ||
      latestByDate(refs.payments.filter((item) => item.settlementOrderId === settlement.id)),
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
  if (
    ctx.payment ||
    (ctx.settlement &&
      (ctx.settlement.paymentStatus !== "UNPAID" || (ctx.settlement.paidAmount || 0) > 0))
  ) {
    keys.push("payment");
  }
  if (ctx.purchase) keys.push("purchase");
  if (ctx.settlement) keys.push("salesInvoice");
  if (ctx.purchase) keys.push("payable", "purchasePayment", "invoice");
  if (keys.includes("salesInvoice") && keys.includes("invoice")) {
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
      "invoice",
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
      "invoice",
      "profit",
    ] satisfies PipelineStageKey[];
  }

  if (ctx.settlement) {
    return uniqueStageKeys([
      ...actualPathKeys.filter((key) => key !== "payment"),
      "payment",
      "salesInvoice",
      "payable",
      "purchasePayment",
      "invoice",
      "profit",
    ]);
  }
  if (ctx.delivery) {
    return uniqueStageKeys([
      ...actualPathKeys,
      "settlement",
      "payment",
      "salesInvoice",
      "payable",
      "purchasePayment",
      "invoice",
      "profit",
    ]);
  }
  if (ctx.loading) {
    return uniqueStageKeys([
      ...actualPathKeys,
      "delivery",
      "settlement",
      "payment",
      "salesInvoice",
      "purchase",
      "payable",
      "purchasePayment",
      "invoice",
      "profit",
    ]);
  }
  if (ctx.purchase) {
    return uniqueStageKeys([
      ...actualPathKeys,
      "delivery",
      "settlement",
      "payment",
      "salesInvoice",
      "payable",
      "purchasePayment",
      "invoice",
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
      "salesInvoice",
      "purchase",
      "payable",
      "purchasePayment",
      "invoice",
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
      "salesInvoice",
      "purchase",
      "payable",
      "purchasePayment",
      "invoice",
      "profit",
    ]);
  }
  return uniqueStageKeys([
    ...actualPathKeys,
    "purchase",
    "payable",
    "purchasePayment",
    "invoice",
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

  return isOptionalStage ? ("optional" satisfies PipelineNodeState) : ("upcoming" satisfies PipelineNodeState);
}

function buildNodes(ctx: FlowContext, actualPathKeys: PipelineStageKey[], summaryPathKeys: PipelineStageKey[]) {
  const paymentExists =
    !!ctx.payment ||
    (!!ctx.settlement &&
      (ctx.settlement.paymentStatus !== "UNPAID" || (ctx.settlement.paidAmount || 0) > 0));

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
    payable: null,
    purchasePayment: null,
    invoice: null,
    profit: null,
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
          : routeForStage(key, entityId);
      const state = buildNodeState({
        key,
        ctx,
        actualPathKeys,
        summaryPathKeys,
        sequence,
        optionalKeys,
      });
      const hint =
        href || key === "contract"
          ? null
          : key === "payable" ||
              key === "salesInvoice" ||
              key === "purchasePayment" ||
              key === "invoice" ||
              key === "profit"
            ? "该环节暂未接入实体单据"
            : key === "hold" || key === "inventory" || key === "purchase" || key === "loading"
              ? "该可选环节未使用"
              : "该环节尚未生成";

      return {
        key,
        label: STAGE_LABELS[key],
        state,
        href,
        entityId,
        isClickable: Boolean(href),
        isInActualPath: actualPathKeys.includes(key),
        hint,
      } satisfies PipelineNode;
    });

  const mainNodes = buildSequence(MAIN_STAGE_ORDER, ["hold", "inventory"]);
  const salesBranchNodes = buildSequence(SALES_BRANCH_STAGE_ORDER);
  const purchaseBranchNodes = buildSequence(PURCHASE_BRANCH_STAGE_ORDER, [
    "purchase",
    "payable",
    "purchasePayment",
    "invoice",
  ]);
  const profitNode = buildSequence(PROFIT_STAGE_ORDER)[0] || null;

  return {
    nodes: [...mainNodes, ...salesBranchNodes, ...purchaseBranchNodes, ...(profitNode ? [profitNode] : [])],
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

export async function resolvePipelineFlow(params: ResolvePipelineFlowParams): Promise<PipelineFlow | null> {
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
    ((ctx.settlement.paymentStatus === "PAID" && (ctx.settlement.paidAmount || 0) >= settlementTotal) ||
      acceptedShortfall > 0 ||
      ((ctx.settlement.paidAmount || 0) > 0 && ctx.currentStageKey === "payment"));

  return {
    contractId: ctx.contract.id,
    currentStageKey: ctx.currentStageKey,
    currentStageLabel: STAGE_LABELS[ctx.currentStageKey],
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
          : "已回款"
        : ctx.settlement.paymentStatus === "PARTIAL"
          ? "部分回款"
          : "未回款"
      : null,
    paymentCompletionTag: acceptedShortfall > 0 ? "抹零完结" : isPaymentSettled ? "正常完结" : null,
  };
}

export async function getPipelineBoardData(_viewerUserId: number) {
  void _viewerUserId;
  const authorizedUsers = await prisma.userFeaturePermission.findMany({
    where: {
      featureKey: "sales.documents",
      enabled: true,
    },
    select: {
      userId: true,
      user: {
        select: {
          phone: true,
        },
      },
    },
    orderBy: [{ userId: "desc" }],
  });

  const authorizedUserIds = Array.from(
    new Set(
      authorizedUsers
        .map((row) => Number(row.userId))
        .filter((value) => Number.isInteger(value) && value > 0)
    )
  );

  if (authorizedUserIds.length === 0) {
    return {
      topStats: [
        { label: "应收总额", value: "¥ 0.00", tone: "neutral" },
        { label: "已回款金额", value: "¥ 0.00", tone: "emerald" },
        { label: "未回款金额", value: "¥ 0.00", tone: "danger" },
        { label: "逾期金额", value: "¥ 0.00", tone: "warning" },
      ],
      statusOptions: [{ label: "全部状态", value: "all" }],
      inProgressOrders: [],
      completedOrders: [],
      waitingReceivableOrders: [],
      contractList: [],
      authorizedAccountCount: 0,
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

  type BoardPaymentStatus = "UNPAID" | "PARTIAL" | "PAID" | "PENDING_SETTLEMENT";
  type SettlementAggregate = {
    receivableAmount: number;
    paidAmount: number;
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
      unpaidAmount: 0,
      overdueAmount: 0,
      settlementCount: 0,
      latestSettlementCreatedAt: null,
      latestSettlementUpdatedAt: null,
      paymentStatus: "PENDING_SETTLEMENT" as BoardPaymentStatus,
    };

    current.receivableAmount += Number(toNumber(row.totalAmount) || 0);
    current.paidAmount += Number(toNumber(row.paidAmount) || 0);
    current.unpaidAmount += Number(toNumber(row.unpaidAmount) || 0);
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
    const unpaidAmount = Math.max(0, Math.round(aggregate.unpaidAmount * 100) / 100);

    aggregate.receivableAmount = receivableAmount;
    aggregate.paidAmount = paidAmount;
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
  const totalUnpaidAmount = settlementRows.reduce(
    (sum, row) => sum + Number(toNumber(row.unpaidAmount) || 0),
    0
  );

  const formatCurrency = (value: number) =>
    `¥ ${value.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const sortByReceivablePriority = <
    T extends { unpaidAmount: number; sortTimestamp: number }
  >(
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
          unpaidAmount: 0,
          overdueAmount: 0,
          settlementCount: 0,
          latestSettlementCreatedAt: null,
          latestSettlementUpdatedAt: null,
          paymentStatus: "PENDING_SETTLEMENT" as BoardPaymentStatus,
        };
        const stageLabel =
          settlementAggregate.unpaidAmount > 0
            ? "待回款"
            : settlementAggregate.receivableAmount > 0
              ? settlementAggregate.paymentStatus === "PAID"
                ? "已回款"
                : "回款"
              : flow.currentStageLabel;

        return {
          id: `contract-${contract.id}`,
          contractId: contract.id,
          customerName: contract.customerName || contract.buyerName || "未命名客户",
          contractNo: contract.contractNo,
          ownerPhone: contract.user.phone || null,
          totalReceivableAmount: settlementAggregate.receivableAmount,
          paidAmount: settlementAggregate.paidAmount,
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
    ownerPhone: string | null;
    totalReceivableAmount: number;
    paidAmount: number;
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
      .filter((item) => !item.flow.isPaymentSettled)
      .map((item) => ({
        ...item,
        priorityRank: waitingPriorityMap.get(item.contractId) || null,
      }))
  );
  const completedOrders = [...prioritizedOrders]
    .filter((item) => item.flow.isPaymentSettled)
    .sort((a, b) => b.sortTimestamp - a.sortTimestamp)
    .map((item) => ({
      ...item,
      priorityRank: null,
    }));

  return {
    topStats: [
      { label: "应收总额", value: formatCurrency(totalReceivableAmount), tone: "neutral" },
      { label: "已回款金额", value: formatCurrency(totalPaidAmount), tone: "emerald" },
      { label: "未回款金额", value: formatCurrency(totalUnpaidAmount), tone: "danger" },
      { label: "逾期金额", value: formatCurrency(0), tone: "warning" },
    ],
    statusOptions: [
      { label: "全部回款状态", value: "all" },
      { label: "未回款", value: "UNPAID" },
      { label: "部分回款", value: "PARTIAL" },
      { label: "已回款", value: "PAID" },
    ],
    inProgressOrders,
    completedOrders,
    waitingReceivableOrders,
    contractList: sortByReceivablePriority(
      contractListRows.map((contract) => {
        const settlementAggregate = settlementAggregateMap.get(contract.id) || {
          receivableAmount: 0,
          paidAmount: 0,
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
          contractNo: contract.contractNo,
          customerName: contract.customerName || contract.buyerName || "未命名客户",
          ownerPhone: contract.user.phone || null,
          status: settlementAggregate.paymentStatus,
          totalReceivableAmount: settlementAggregate.receivableAmount,
          paidAmount: settlementAggregate.paidAmount,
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
  };
}
