import { prisma } from "@/lib/prisma";

type MoneyLike = string | number | bigint | null;

type ContractRow = {
  id: number;
  userId: number;
  contractNo: string;
  customerName: string | null;
  buyerName: string | null;
  status: string;
  updatedAt: Date;
};

type SalesSettlementRow = {
  id: number;
  contractId: number | null;
  contractNo: string | null;
  customerName: string | null;
  totalAmount: MoneyLike;
  paidAmount: MoneyLike;
  unpaidAmount: MoneyLike;
  acceptedShortfallAmount: MoneyLike;
  priceMode: string | null;
  updatedAt: Date;
};

type PurchaseOrderRow = {
  id: number;
  userId: number;
  contractId: number | null;
  contractNo: string | null;
  purchaseNo: string;
  supplierId: number | null;
  supplierName: string | null;
  amountInclTax: MoneyLike;
  amountExclTax: MoneyLike;
  feeAmount: MoneyLike;
  paidAmount: MoneyLike;
  acceptedShortfallAmount: MoneyLike;
  invoiceRequired: boolean | number | null;
  invoiceReceivedAmount: MoneyLike;
  taxMode: string | null;
  updatedAt: Date;
};

type ProfitFeeRow = {
  contractId: number;
  feeType: string | null;
  amount: MoneyLike;
};

type SalesInvoiceRow = {
  id: number;
  userId: number;
  contractId: number | null;
  settlementOrderId: number | null;
  customerName: string | null;
  invoiceNo: string | null;
  invoiceDate: Date | null;
  amount: MoneyLike;
  remark: string | null;
  createdAt: Date;
};

type PurchaseInvoiceRow = {
  id: number;
  userId: number;
  contractId: number | null;
  purchaseOrderId: number | null;
  supplierId: number | null;
  supplierName: string | null;
  invoiceNo: string | null;
  invoiceDate: Date | null;
  amount: MoneyLike;
  remark: string | null;
  createdAt: Date;
};

export type BillingOverviewStat = {
  label: string;
  value: string;
  tone: "neutral" | "emerald" | "warning" | "danger";
};

export type BillingInvoiceRecord = {
  id: number;
  ownerUserId: number;
  invoiceNo: string;
  amount: number;
  invoiceDate: string;
  remark: string;
  createdAt: string;
};

export type CustomerBillContract = {
  contractId: number;
  ownerUserId: number;
  contractNo: string;
  receivableAmount: number;
  paidAmount: number;
  unpaidAmount: number;
  salesInvoiceRequiredAmount: number;
  salesInvoiceIssuedAmount: number;
  salesInvoiceUnissuedAmount: number;
  netProfit: number;
  profitReady: boolean;
  updatedAt: string;
};

export type CustomerBillSummary = {
  customerName: string;
  ownerUserId: number | null;
  contractCount: number;
  receivableAmount: number;
  paidAmount: number;
  unpaidAmount: number;
  salesInvoiceRequiredAmount: number;
  salesInvoiceIssuedAmount: number;
  salesInvoiceUnissuedAmount: number;
  netProfit: number;
  contracts: CustomerBillContract[];
  invoiceRecords: BillingInvoiceRecord[];
};

export type SupplierBillPurchase = {
  purchaseOrderId: number;
  ownerUserId: number;
  contractId: number | null;
  contractNo: string | null;
  purchaseNo: string;
  payableAmount: number;
  paidAmount: number;
  unpaidAmount: number;
  purchaseInvoiceRequiredAmount: number;
  purchaseInvoiceReceivedAmount: number;
  purchaseInvoiceUnreceivedAmount: number;
  updatedAt: string;
};

export type SupplierBillSummary = {
  billingKey: string;
  supplierName: string;
  ownerUserId: number | null;
  purchaseCount: number;
  payableAmount: number;
  paidAmount: number;
  unpaidAmount: number;
  purchaseInvoiceRequiredAmount: number;
  purchaseInvoiceReceivedAmount: number;
  purchaseInvoiceUnreceivedAmount: number;
  purchases: SupplierBillPurchase[];
  invoiceRecords: BillingInvoiceRecord[];
};

export type CustomerBillingReport = {
  stats: BillingOverviewStat[];
  summary: BillingRawSummary;
  customers: CustomerBillSummary[];
};

export type SupplierBillingReport = {
  stats: BillingOverviewStat[];
  summary: BillingRawSummary;
  suppliers: SupplierBillSummary[];
};

export type BillingRawSummary = {
  netProfit: number;
  salesInvoiceRequiredAmount: number;
  salesInvoiceIssuedAmount: number;
  salesInvoiceGapAmount: number;
  purchaseInvoiceRequiredAmount: number;
  purchaseInvoiceReceivedAmount: number;
  purchaseInvoiceGapAmount: number;
};

type ContractProfit = {
  salesAmount: number;
  purchaseAmount: number;
  profitFeeAmount: number;
  netProfit: number;
  ready: boolean;
};

const EMPTY_STATS: BillingOverviewStat[] = [
  { label: "总利润", value: "¥ 0.00", tone: "neutral" },
  { label: "应开发票", value: "¥ 0.00", tone: "neutral" },
  { label: "已开发票", value: "¥ 0.00", tone: "emerald" },
  { label: "未开发票", value: "¥ 0.00", tone: "warning" },
  { label: "应收发票", value: "¥ 0.00", tone: "neutral" },
  { label: "已收发票", value: "¥ 0.00", tone: "emerald" },
  { label: "未收发票", value: "¥ 0.00", tone: "warning" },
];

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

function toNumber(value: MoneyLike) {
  if (value == null || value === "") return 0;
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

function getName(value: string | null | undefined, fallback: string) {
  const text = String(value || "").trim();
  return text || fallback;
}

function getSupplierBillingKey(ownerUserId: number | null | undefined, supplierName: string) {
  return `${Number(ownerUserId || 0)}::${supplierName}`;
}

function formatDateTime(value: Date) {
  const pad = (num: number) => String(num).padStart(2, "0");
  return [
    `${value.getUTCFullYear()}/${value.getUTCMonth() + 1}/${value.getUTCDate()}`,
    `${pad(value.getUTCHours())}:${pad(value.getUTCMinutes())}:${pad(value.getUTCSeconds())}`,
  ].join(" ");
}

function formatDateInput(value: Date | null) {
  if (!value) return "";
  return value.toLocaleDateString("en-CA", { timeZone: "Asia/Shanghai" });
}

function formatCurrency(value: number) {
  return `¥ ${round2(value).toLocaleString("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function toneForAmount(value: number): BillingOverviewStat["tone"] {
  if (value > 0.0001) return "emerald";
  if (value < -0.0001) return "danger";
  return "neutral";
}

const EMPTY_RAW_SUMMARY: BillingRawSummary = {
  netProfit: 0,
  salesInvoiceRequiredAmount: 0,
  salesInvoiceIssuedAmount: 0,
  salesInvoiceGapAmount: 0,
  purchaseInvoiceRequiredAmount: 0,
  purchaseInvoiceReceivedAmount: 0,
  purchaseInvoiceGapAmount: 0,
};

function buildRawSummary(base: Awaited<ReturnType<typeof loadBillingBase>>): BillingRawSummary {
  const salesInvoiceRequiredAmount = round2(
    base.salesRows.reduce((sum, row) => {
      if (row.priceMode !== "INCLUDED") return sum;
      return sum + toNumber(row.totalAmount);
    }, 0)
  );
  const salesInvoiceIssuedAmount = round2(
    base.salesInvoiceRows.reduce((sum, row) => sum + toNumber(row.amount), 0)
  );
  const purchaseInvoiceRequiredAmount = round2(
    base.purchaseRows.reduce((sum, row) => sum + getPurchaseInvoiceRequiredAmount(row), 0)
  );
  const purchaseInvoiceReceivedAmount = round2(
    base.purchaseInvoiceRows.length > 0
      ? base.purchaseInvoiceRows.reduce((sum, row) => sum + toNumber(row.amount), 0)
      : base.purchaseRows.reduce((sum, row) => {
          if (!isPurchaseInvoiceRequired(row)) return sum;
          return sum + toNumber(row.invoiceReceivedAmount);
        }, 0)
  );

  return {
    netProfit: base.totalProfit,
    salesInvoiceRequiredAmount,
    salesInvoiceIssuedAmount,
    salesInvoiceGapAmount: Math.max(
      0,
      round2(salesInvoiceRequiredAmount - salesInvoiceIssuedAmount)
    ),
    purchaseInvoiceRequiredAmount,
    purchaseInvoiceReceivedAmount,
    purchaseInvoiceGapAmount: Math.max(
      0,
      round2(purchaseInvoiceRequiredAmount - purchaseInvoiceReceivedAmount)
    ),
  };
}

function isMissingInvoiceTable(error: unknown) {
  const message = error instanceof Error ? error.message : String(error || "");
  return (
    message.includes("sales_invoice_records") ||
    message.includes("purchase_invoice_records") ||
    message.includes("doesn't exist") ||
    message.includes("does not exist") ||
    message.includes("Table")
  );
}

function buildInClause(ids: number[]) {
  return ids
    .map((id) => Number(id))
    .filter((id) => Number.isInteger(id) && id > 0)
    .join(",");
}

async function getAuthorizedSalesUserIds() {
  const rows = await prisma.userFeaturePermission.findMany({
    where: { featureKey: "sales.documents", enabled: true },
    select: { userId: true },
    orderBy: [{ userId: "desc" }],
  });
  return Array.from(new Set(rows.map((row) => Number(row.userId)).filter((id) => id > 0)));
}

async function getContractRows(userIds: number[]) {
  if (userIds.length === 0) return [];
  return prisma.contractOrder.findMany({
    where: { userId: { in: userIds }, status: "CONFIRMED" },
    select: {
      id: true,
      userId: true,
      contractNo: true,
      customerName: true,
      buyerName: true,
      status: true,
      updatedAt: true,
    },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
  }) as Promise<ContractRow[]>;
}

async function getSalesRows(userIds: number[]) {
  const inClause = buildInClause(userIds);
  if (!inClause) return [];
  return (await prisma.$queryRawUnsafe(
    `
      SELECT
        so.id,
        COALESCE(so.contract_id, do.contract_order_id) AS contractId,
        co.contract_no AS contractNo,
        COALESCE(co.customer_name, co.buyer_name, so.customer_name) AS customerName,
        so.total_amount AS totalAmount,
        so.paid_amount AS paidAmount,
        so.unpaid_amount AS unpaidAmount,
        so.accepted_shortfall_amount AS acceptedShortfallAmount,
        so.price_mode AS priceMode,
        so.updated_at AS updatedAt
      FROM settlement_orders so
      LEFT JOIN delivery_orders do ON do.id = so.delivery_order_id
      LEFT JOIN contract_orders co ON co.id = COALESCE(so.contract_id, do.contract_order_id)
      WHERE so.user_id IN (${inClause})
        AND so.status = 'SETTLED'
      ORDER BY so.updated_at DESC, so.id DESC
    `
  )) as SalesSettlementRow[];
}

async function getPurchaseRows(userIds: number[]) {
  const inClause = buildInClause(userIds);
  if (!inClause) return [];
  return (await prisma.$queryRawUnsafe(
    `
      SELECT
        po.id,
        po.user_id AS userId,
        po.contract_id AS contractId,
        co.contract_no AS contractNo,
        po.purchase_no AS purchaseNo,
        po.supplier_id AS supplierId,
        COALESCE(po.supplier_name_snapshot, s.name) AS supplierName,
        po.amount_incl_tax AS amountInclTax,
        po.amount_excl_tax AS amountExclTax,
        COALESCE(fee_rows.feeAmount, 0) AS feeAmount,
        COALESCE(payment_rows.paidAmount, 0) AS paidAmount,
        COALESCE(poa.accepted_shortfall_amount, 0) AS acceptedShortfallAmount,
        po.invoice_required AS invoiceRequired,
        po.invoice_received_amount AS invoiceReceivedAmount,
        po.tax_mode AS taxMode,
        po.updated_at AS updatedAt
      FROM purchase_orders po
      LEFT JOIN contract_orders co ON co.id = po.contract_id
      LEFT JOIN suppliers s ON s.id = po.supplier_id
      LEFT JOIN (
        SELECT purchase_order_id, SUM(COALESCE(amount, 0)) AS feeAmount
        FROM purchase_order_fees
        GROUP BY purchase_order_id
      ) fee_rows ON fee_rows.purchase_order_id = po.id
      LEFT JOIN (
        SELECT purchase_order_id, SUM(COALESCE(amount, 0)) AS paidAmount
        FROM purchase_payment_records
        WHERE status = 'POSTED'
        GROUP BY purchase_order_id
      ) payment_rows ON payment_rows.purchase_order_id = po.id
      LEFT JOIN purchase_order_payment_adjustments poa ON poa.purchase_order_id = po.id
      WHERE po.user_id IN (${inClause})
        AND (
          po.status IN ('CONFIRMED', 'COMPLETED')
          OR (
            po.contract_id IS NOT NULL
            AND co.status = 'CONFIRMED'
            AND po.status <> 'CANCELLED'
            AND COALESCE(po.amount_incl_tax, po.amount_excl_tax, 0) > 0
          )
        )
      ORDER BY po.updated_at DESC, po.id DESC
    `
  )) as PurchaseOrderRow[];
}

async function getProfitFeeRows(userIds: number[]) {
  const inClause = buildInClause(userIds);
  if (!inClause) return [];
  return (await prisma.$queryRawUnsafe(
    `
      SELECT cpf.contract_order_id AS contractId, cpf.fee_type AS feeType, cpf.amount
      FROM contract_profit_fees cpf
      INNER JOIN contract_orders co ON co.id = cpf.contract_order_id
      WHERE co.user_id IN (${inClause})
    `
  )) as ProfitFeeRow[];
}

async function getSalesInvoiceRows(userIds: number[]) {
  const inClause = buildInClause(userIds);
  if (!inClause) return [];
  try {
    return (await prisma.$queryRawUnsafe(
      `
        SELECT
          id,
          user_id AS userId,
          contract_id AS contractId,
          settlement_order_id AS settlementOrderId,
          customer_name AS customerName,
          invoice_no AS invoiceNo,
          invoice_date AS invoiceDate,
          amount,
          remark,
          created_at AS createdAt
        FROM sales_invoice_records
        WHERE user_id IN (${inClause})
          AND status = 'ISSUED'
        ORDER BY created_at DESC, id DESC
      `
    )) as SalesInvoiceRow[];
  } catch (error) {
    if (isMissingInvoiceTable(error)) return [];
    throw error;
  }
}

async function getPurchaseInvoiceRows(userIds: number[]) {
  const inClause = buildInClause(userIds);
  if (!inClause) return [];
  try {
    return (await prisma.$queryRawUnsafe(
      `
        SELECT
          id,
          user_id AS userId,
          contract_id AS contractId,
          purchase_order_id AS purchaseOrderId,
          supplier_id AS supplierId,
          supplier_name AS supplierName,
          invoice_no AS invoiceNo,
          invoice_date AS invoiceDate,
          amount,
          remark,
          created_at AS createdAt
        FROM purchase_invoice_records
        WHERE user_id IN (${inClause})
          AND status = 'RECEIVED'
        ORDER BY created_at DESC, id DESC
      `
    )) as PurchaseInvoiceRow[];
  } catch (error) {
    if (isMissingInvoiceTable(error)) return [];
    throw error;
  }
}

function getPurchaseTotal(row: PurchaseOrderRow) {
  return round2(toNumber(row.amountInclTax) || toNumber(row.amountExclTax) || 0);
}

function getPurchasePayable(row: PurchaseOrderRow) {
  return round2(getPurchaseTotal(row) + toNumber(row.feeAmount));
}

function getProfitFeeSignedAmount(row: ProfitFeeRow) {
  const amount = toNumber(row.amount);
  return row.feeType === "PROCESSING_REBATE" || row.feeType === "INPUT_TAX_CREDIT"
    ? -amount
    : amount;
}

function isPurchaseInvoiceRequired(row: PurchaseOrderRow) {
  return Boolean(row.invoiceRequired) || row.taxMode === "incl_tax";
}

function getPurchaseInvoiceRequiredAmount(row: PurchaseOrderRow) {
  if (!isPurchaseInvoiceRequired(row)) return 0;
  return round2(toNumber(row.paidAmount));
}

function buildProfitMap(
  salesRows: SalesSettlementRow[],
  purchaseRows: PurchaseOrderRow[],
  feeRows: ProfitFeeRow[]
) {
  const map = new Map<number, ContractProfit>();
  const ensure = (contractId: number) => {
    const current = map.get(contractId) || {
      salesAmount: 0,
      purchaseAmount: 0,
      profitFeeAmount: 0,
      netProfit: 0,
      ready: false,
    };
    map.set(contractId, current);
    return current;
  };

  salesRows.forEach((row) => {
    if (!row.contractId) return;
    ensure(Number(row.contractId)).salesAmount = round2(
      ensure(Number(row.contractId)).salesAmount + toNumber(row.totalAmount)
    );
  });

  purchaseRows.forEach((row) => {
    if (!row.contractId) return;
    ensure(Number(row.contractId)).purchaseAmount = round2(
      ensure(Number(row.contractId)).purchaseAmount + getPurchasePayable(row)
    );
  });

  feeRows.forEach((row) => {
    if (!row.contractId) return;
    ensure(Number(row.contractId)).profitFeeAmount = round2(
      ensure(Number(row.contractId)).profitFeeAmount + getProfitFeeSignedAmount(row)
    );
  });

  map.forEach((item) => {
    item.ready = item.salesAmount > 0.0001 && item.purchaseAmount > 0.0001;
    item.netProfit = item.ready
      ? round2(item.salesAmount - item.purchaseAmount - item.profitFeeAmount)
      : 0;
  });

  return map;
}

function addToMap(map: Map<number, number>, key: number | null | undefined, value: number) {
  if (!key) return;
  map.set(Number(key), round2((map.get(Number(key)) || 0) + value));
}

function toBillingInvoiceRecord(row: SalesInvoiceRow | PurchaseInvoiceRow): BillingInvoiceRecord {
  return {
    id: Number(row.id),
    ownerUserId: Number(row.userId),
    invoiceNo: row.invoiceNo || "",
    amount: round2(toNumber(row.amount)),
    invoiceDate: formatDateInput(row.invoiceDate),
    remark: row.remark || "",
    createdAt: formatDateTime(row.createdAt),
  };
}

function buildStats(values: {
  totalProfit: number;
  salesInvoiceRequiredAmount: number;
  salesInvoiceIssuedAmount: number;
  purchaseInvoiceRequiredAmount: number;
  purchaseInvoiceReceivedAmount: number;
}) {
  const salesInvoiceGapAmount = round2(
    values.salesInvoiceRequiredAmount - values.salesInvoiceIssuedAmount
  );
  const purchaseInvoiceGapAmount = round2(
    values.purchaseInvoiceRequiredAmount - values.purchaseInvoiceReceivedAmount
  );

  return [
    {
      label: "总利润",
      value: formatCurrency(values.totalProfit),
      tone: toneForAmount(values.totalProfit),
    },
    {
      label: "应开发票",
      value: formatCurrency(values.salesInvoiceRequiredAmount),
      tone: "neutral" as const,
    },
    {
      label: "已开发票",
      value: formatCurrency(values.salesInvoiceIssuedAmount),
      tone: "emerald" as const,
    },
    {
      label: salesInvoiceGapAmount >= 0 ? "未开发票" : "多开发票",
      value: formatCurrency(Math.abs(salesInvoiceGapAmount)),
      tone: salesInvoiceGapAmount >= 0 ? ("warning" as const) : ("danger" as const),
    },
    {
      label: "应收发票",
      value: formatCurrency(values.purchaseInvoiceRequiredAmount),
      tone: "neutral" as const,
    },
    {
      label: "已收发票",
      value: formatCurrency(values.purchaseInvoiceReceivedAmount),
      tone: "emerald" as const,
    },
    {
      label: purchaseInvoiceGapAmount >= 0 ? "未收发票" : "多收发票",
      value: formatCurrency(Math.abs(purchaseInvoiceGapAmount)),
      tone: purchaseInvoiceGapAmount >= 0 ? ("warning" as const) : ("danger" as const),
    },
  ];
}

async function loadBillingBase(userIds: number[]) {
  const [contracts, salesRows, purchaseRows, profitFeeRows, salesInvoiceRows, purchaseInvoiceRows] =
    await Promise.all([
      getContractRows(userIds),
      getSalesRows(userIds),
      getPurchaseRows(userIds),
      getProfitFeeRows(userIds),
      getSalesInvoiceRows(userIds),
      getPurchaseInvoiceRows(userIds),
    ]);

  const settlementContractMap = new Map(
    salesRows
      .filter((row) => row.contractId)
      .map((row) => [Number(row.id), Number(row.contractId)] as const)
  );
  const salesInvoiceByContract = new Map<number, number>();
  salesInvoiceRows.forEach((row) => {
    const contractId =
      row.contractId || settlementContractMap.get(Number(row.settlementOrderId || 0));
    addToMap(salesInvoiceByContract, contractId, toNumber(row.amount));
  });
  const salesInvoiceByCustomer = new Map<string, number>();
  salesInvoiceRows.forEach((row) => {
    const contractId =
      row.contractId || settlementContractMap.get(Number(row.settlementOrderId || 0));
    const contract = contractId
      ? contracts.find((item) => Number(item.id) === Number(contractId))
      : null;
    const customerName = getName(
      row.customerName || contract?.customerName || contract?.buyerName,
      ""
    );
    if (!customerName) return;
    salesInvoiceByCustomer.set(
      customerName,
      round2((salesInvoiceByCustomer.get(customerName) || 0) + toNumber(row.amount))
    );
  });

  const purchaseInvoiceByOrder = new Map<number, number>();
  purchaseInvoiceRows.forEach((row) =>
    addToMap(purchaseInvoiceByOrder, row.purchaseOrderId, toNumber(row.amount))
  );
  const purchaseInvoiceBySupplier = new Map<string, number>();
  purchaseInvoiceRows.forEach((row) => {
    const purchase = row.purchaseOrderId
      ? purchaseRows.find((item) => Number(item.id) === Number(row.purchaseOrderId))
      : null;
    const supplierName = getName(row.supplierName || purchase?.supplierName, "");
    if (!supplierName) return;
    const supplierKey = getSupplierBillingKey(row.userId || purchase?.userId, supplierName);
    purchaseInvoiceBySupplier.set(
      supplierKey,
      round2((purchaseInvoiceBySupplier.get(supplierKey) || 0) + toNumber(row.amount))
    );
  });

  const profitMap = buildProfitMap(salesRows, purchaseRows, profitFeeRows);
  const totalProfit = round2(
    Array.from(profitMap.values()).reduce((sum, item) => sum + item.netProfit, 0)
  );

  const salesInvoiceRequiredAmount = round2(
    salesRows.reduce((sum, row) => {
      if (row.priceMode !== "INCLUDED") return sum;
      return sum + toNumber(row.totalAmount);
    }, 0)
  );
  const salesInvoiceIssuedAmount = round2(
    salesInvoiceRows.reduce((sum, row) => sum + toNumber(row.amount), 0)
  );
  const purchaseInvoiceRequiredAmount = round2(
    purchaseRows.reduce((sum, row) => {
      return sum + getPurchaseInvoiceRequiredAmount(row);
    }, 0)
  );
  const purchaseInvoiceReceivedAmount = round2(
    purchaseInvoiceRows.length > 0
      ? purchaseInvoiceRows.reduce((sum, row) => sum + toNumber(row.amount), 0)
      : purchaseRows.reduce((sum, row) => {
          if (!isPurchaseInvoiceRequired(row)) return sum;
          return sum + toNumber(row.invoiceReceivedAmount);
        }, 0)
  );

  return {
    contracts,
    salesRows,
    purchaseRows,
    profitMap,
    salesInvoiceByContract,
    salesInvoiceByCustomer,
    purchaseInvoiceByOrder,
    purchaseInvoiceBySupplier,
    salesInvoiceRows,
    purchaseInvoiceRows,
    totalProfit,
    stats: buildStats({
      totalProfit,
      salesInvoiceRequiredAmount,
      salesInvoiceIssuedAmount,
      purchaseInvoiceRequiredAmount,
      purchaseInvoiceReceivedAmount,
    }),
  };
}

export async function getAdminBillingOverview(userIds?: number[]) {
  const effectiveUserIds = userIds?.length ? userIds : await getAuthorizedSalesUserIds();
  if (effectiveUserIds.length === 0) {
    return {
      stats: EMPTY_STATS,
      totalProfit: 0,
      salesInvoiceRequiredAmount: 0,
      salesInvoiceIssuedAmount: 0,
      purchaseInvoiceRequiredAmount: 0,
      purchaseInvoiceReceivedAmount: 0,
    };
  }
  const base = await loadBillingBase(effectiveUserIds);
  return {
    stats: base.stats,
    totalProfit: base.totalProfit,
    salesInvoiceRequiredAmount: base.salesRows.reduce((sum, row) => {
      if (row.priceMode !== "INCLUDED") return sum;
      return sum + toNumber(row.totalAmount);
    }, 0),
    salesInvoiceIssuedAmount: base.salesInvoiceRows.reduce(
      (sum, row) => sum + toNumber(row.amount),
      0
    ),
    purchaseInvoiceRequiredAmount: base.purchaseRows.reduce(
      (sum, row) => sum + getPurchaseInvoiceRequiredAmount(row),
      0
    ),
    purchaseInvoiceReceivedAmount:
      base.purchaseInvoiceRows.length > 0
        ? base.purchaseInvoiceRows.reduce((sum, row) => sum + toNumber(row.amount), 0)
        : base.purchaseRows.reduce((sum, row) => {
            if (!isPurchaseInvoiceRequired(row)) return sum;
            return sum + toNumber(row.invoiceReceivedAmount);
          }, 0),
  };
}

export async function getCustomerBillingReport(userIds?: number[]): Promise<CustomerBillingReport> {
  const effectiveUserIds = userIds === undefined ? await getAuthorizedSalesUserIds() : userIds;
  if (effectiveUserIds.length === 0) {
    return { stats: EMPTY_STATS, summary: EMPTY_RAW_SUMMARY, customers: [] };
  }

  const base = await loadBillingBase(effectiveUserIds);
  const salesByContract = new Map<number, SalesSettlementRow[]>();
  base.salesRows.forEach((row) => {
    if (!row.contractId) return;
    const key = Number(row.contractId);
    salesByContract.set(key, [...(salesByContract.get(key) || []), row]);
  });

  const customerMap = new Map<string, CustomerBillSummary>();
  base.contracts.forEach((contract) => {
    const customerName = getName(contract.customerName || contract.buyerName, "未命名客户");
    const settlements = salesByContract.get(contract.id) || [];
    const receivableAmount = round2(
      settlements.reduce((sum, row) => sum + toNumber(row.totalAmount), 0)
    );
    const paidAmount = round2(settlements.reduce((sum, row) => sum + toNumber(row.paidAmount), 0));
    const unpaidAmount = round2(
      settlements.reduce(
        (sum, row) =>
          sum +
          Math.max(
            0,
            toNumber(row.totalAmount) -
              toNumber(row.paidAmount) -
              toNumber(row.acceptedShortfallAmount)
          ),
        0
      )
    );
    const salesInvoiceRequiredAmount = round2(
      settlements.reduce((sum, row) => {
        if (row.priceMode !== "INCLUDED") return sum;
        return sum + toNumber(row.totalAmount);
      }, 0)
    );
    const salesInvoiceIssuedAmount = round2(base.salesInvoiceByContract.get(contract.id) || 0);
    const profit = base.profitMap.get(contract.id);
    const detail: CustomerBillContract = {
      contractId: contract.id,
      ownerUserId: contract.userId,
      contractNo: contract.contractNo,
      receivableAmount,
      paidAmount,
      unpaidAmount,
      salesInvoiceRequiredAmount,
      salesInvoiceIssuedAmount,
      salesInvoiceUnissuedAmount: Math.max(
        0,
        round2(salesInvoiceRequiredAmount - salesInvoiceIssuedAmount)
      ),
      netProfit: profit?.netProfit || 0,
      profitReady: Boolean(profit?.ready),
      updatedAt: formatDateTime(contract.updatedAt),
    };

    const summary = customerMap.get(customerName) || {
      customerName,
      ownerUserId: contract.userId,
      contractCount: 0,
      receivableAmount: 0,
      paidAmount: 0,
      unpaidAmount: 0,
      salesInvoiceRequiredAmount: 0,
      salesInvoiceIssuedAmount: 0,
      salesInvoiceUnissuedAmount: 0,
      netProfit: 0,
      contracts: [],
      invoiceRecords: [],
    };

    summary.contractCount += 1;
    summary.receivableAmount = round2(summary.receivableAmount + detail.receivableAmount);
    summary.paidAmount = round2(summary.paidAmount + detail.paidAmount);
    summary.unpaidAmount = round2(summary.unpaidAmount + detail.unpaidAmount);
    summary.salesInvoiceRequiredAmount = round2(
      summary.salesInvoiceRequiredAmount + detail.salesInvoiceRequiredAmount
    );
    summary.salesInvoiceIssuedAmount = round2(
      summary.salesInvoiceIssuedAmount + detail.salesInvoiceIssuedAmount
    );
    summary.salesInvoiceUnissuedAmount = round2(
      summary.salesInvoiceUnissuedAmount + detail.salesInvoiceUnissuedAmount
    );
    summary.netProfit = round2(summary.netProfit + detail.netProfit);
    summary.contracts.push(detail);
    if (!summary.ownerUserId) {
      summary.ownerUserId = contract.userId;
    }
    customerMap.set(customerName, summary);
  });

  customerMap.forEach((summary) => {
    summary.salesInvoiceIssuedAmount = round2(
      base.salesInvoiceByCustomer.get(summary.customerName) || 0
    );
    summary.salesInvoiceUnissuedAmount = Math.max(
      0,
      round2(summary.salesInvoiceRequiredAmount - summary.salesInvoiceIssuedAmount)
    );
    summary.invoiceRecords = base.salesInvoiceRows
      .filter((row) => {
        const contractId =
          row.contractId ||
          base.salesRows.find((item) => Number(item.id) === Number(row.settlementOrderId || 0))
            ?.contractId;
        const contract = contractId
          ? base.contracts.find((item) => Number(item.id) === Number(contractId))
          : null;
        const customerName = getName(
          row.customerName || contract?.customerName || contract?.buyerName,
          ""
        );
        return customerName === summary.customerName;
      })
      .map(toBillingInvoiceRecord);
  });

  const customers = Array.from(customerMap.values()).sort(
    (a, b) => b.unpaidAmount - a.unpaidAmount
  );
  return { stats: base.stats, summary: buildRawSummary(base), customers };
}

export async function getSupplierBillingReport(userIds?: number[]): Promise<SupplierBillingReport> {
  const effectiveUserIds = userIds === undefined ? await getAuthorizedSalesUserIds() : userIds;
  if (effectiveUserIds.length === 0) {
    return { stats: EMPTY_STATS, summary: EMPTY_RAW_SUMMARY, suppliers: [] };
  }

  const base = await loadBillingBase(effectiveUserIds);
  const supplierMap = new Map<string, SupplierBillSummary>();

  base.purchaseRows.forEach((row) => {
    const supplierName = getName(row.supplierName, "未命名供应商");
    const billingKey = getSupplierBillingKey(row.userId, supplierName);
    const payableAmount = getPurchasePayable(row);
    const paidAmount = round2(toNumber(row.paidAmount));
    const unpaidAmount = Math.max(
      0,
      round2(payableAmount - paidAmount - toNumber(row.acceptedShortfallAmount))
    );
    const purchaseInvoiceRequiredAmount = getPurchaseInvoiceRequiredAmount(row);
    const purchaseInvoiceReceivedAmount = isPurchaseInvoiceRequired(row)
      ? round2(base.purchaseInvoiceByOrder.get(row.id) || toNumber(row.invoiceReceivedAmount))
      : 0;
    const detail: SupplierBillPurchase = {
      purchaseOrderId: row.id,
      ownerUserId: row.userId,
      contractId: row.contractId,
      contractNo: row.contractNo,
      purchaseNo: row.purchaseNo,
      payableAmount,
      paidAmount,
      unpaidAmount,
      purchaseInvoiceRequiredAmount,
      purchaseInvoiceReceivedAmount,
      purchaseInvoiceUnreceivedAmount: Math.max(
        0,
        round2(purchaseInvoiceRequiredAmount - purchaseInvoiceReceivedAmount)
      ),
      updatedAt: formatDateTime(row.updatedAt),
    };

    const summary = supplierMap.get(billingKey) || {
      billingKey,
      supplierName,
      ownerUserId: row.userId,
      purchaseCount: 0,
      payableAmount: 0,
      paidAmount: 0,
      unpaidAmount: 0,
      purchaseInvoiceRequiredAmount: 0,
      purchaseInvoiceReceivedAmount: 0,
      purchaseInvoiceUnreceivedAmount: 0,
      purchases: [],
      invoiceRecords: [],
    };

    summary.purchaseCount += 1;
    summary.payableAmount = round2(summary.payableAmount + detail.payableAmount);
    summary.paidAmount = round2(summary.paidAmount + detail.paidAmount);
    summary.unpaidAmount = round2(summary.unpaidAmount + detail.unpaidAmount);
    summary.purchaseInvoiceRequiredAmount = round2(
      summary.purchaseInvoiceRequiredAmount + detail.purchaseInvoiceRequiredAmount
    );
    summary.purchaseInvoiceReceivedAmount = round2(
      summary.purchaseInvoiceReceivedAmount + detail.purchaseInvoiceReceivedAmount
    );
    summary.purchaseInvoiceUnreceivedAmount = round2(
      summary.purchaseInvoiceUnreceivedAmount + detail.purchaseInvoiceUnreceivedAmount
    );
    summary.purchases.push(detail);
    if (!summary.ownerUserId) {
      summary.ownerUserId = row.userId;
    }
    supplierMap.set(billingKey, summary);
  });

  supplierMap.forEach((summary) => {
    const billingKey = getSupplierBillingKey(summary.ownerUserId, summary.supplierName);
    summary.purchaseInvoiceReceivedAmount = round2(
      base.purchaseInvoiceBySupplier.get(billingKey) ||
        summary.purchaseInvoiceReceivedAmount
    );
    summary.purchaseInvoiceUnreceivedAmount = Math.max(
      0,
      round2(summary.purchaseInvoiceRequiredAmount - summary.purchaseInvoiceReceivedAmount)
    );
    summary.invoiceRecords = base.purchaseInvoiceRows
      .filter((row) => {
        const purchase = row.purchaseOrderId
          ? base.purchaseRows.find((item) => Number(item.id) === Number(row.purchaseOrderId))
          : null;
        const supplierName = getName(row.supplierName || purchase?.supplierName, "");
        return (
          supplierName === summary.supplierName &&
          getSupplierBillingKey(row.userId || purchase?.userId, supplierName) === billingKey
        );
      })
      .map(toBillingInvoiceRecord);
  });

  const suppliers = Array.from(supplierMap.values()).sort(
    (a, b) => b.unpaidAmount - a.unpaidAmount
  );
  return { stats: base.stats, summary: buildRawSummary(base), suppliers };
}
