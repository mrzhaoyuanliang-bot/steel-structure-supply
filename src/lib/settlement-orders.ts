// src/lib/settlement-orders.ts
import { parseBusinessDate, toBusinessIsoString } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import { formatShipmentQuantity } from "@/lib/delivery-order-format";
import { getDeliveryOrderDetailById } from "@/lib/delivery-orders";
import type {
  CreateSettlementOrderPayload,
  SettlementFeeInput,
  SettlementOrderItemInput,
  SettlementValidationDiff,
  SettlementValidationResult,
  SettlementOrderDetail,
  SettlementOrderFeeDetail,
  SettlementOrderFlowRefs,
  SettlementOrderItemDetail,
  SettlementOrderListResult,
  SettlementOrderListRow,
  SettlementOrderStatus,
  SettlementPaymentStatus,
  SettlementPriceMode,
  SettlementFeeType,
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
  sellerContactName: string | null;
  sellerContactPhone: string | null;
  settlementDate: SqlDateValue | null;
  salesperson: string | null;
  priceMode: string | null;
  taxRate: string | number | null;
  totalWeight: string | number | null;
  cargoAmount: string | number | null;
  totalFees: string | number | null;
  totalAmount: string | number | null;
  paidAmount: string | number | null;
  unpaidAmount: string | number | null;
  acceptedShortfallAmount: string | number | null;
  shortfallRemark: string | null;
  shortfallClosedAt: SqlDateValue | null;
  paymentStatus: string | null;
  status: string | null;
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
  priceMode: string | null;
  taxRate: string | number | null;
  amount: string | number | null;
  sortOrder: number | null;
  remark: string | null;
  createdAt: SqlDateValue;
  updatedAt: SqlDateValue;
};

type SettlementFeeSqlRow = {
  id: number;
  settlementOrderId: number;
  feeType: string;
  amount: string | number | null;
  remark: string | null;
  sortOrder: number | null;
  createdAt: SqlDateValue;
  updatedAt: SqlDateValue;
};

type AvailableAdvancePaymentRow = {
  id: number;
  paymentNo: string;
  paymentDate: SqlDateValue;
  paymentMethod: string;
  paymentType: string | null;
  amount: string | number;
  remark: string | null;
};

type ContractSnapshot = {
  contractId: number | null;
  contractNo: string | null;
  contractPrice: number | null;
  priceMode: SettlementPriceMode | null;
  taxRate: number | null;
  salesperson: string | null;
};

function toIsoString(value: SqlDateValue) {
  return toBusinessIsoString(value) || new Date().toISOString();
}

function toNullableDate(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  return parseBusinessDate(value);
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
  if (value === "PENDING_CONFIRMATION" || value === "SETTLED" || value === "ARCHIVED") return value;
  if (value === "PAID") return "SETTLED";
  if (value === "RELEASED") return "ARCHIVED";
  return "DRAFT";
}

function normalizePaymentStatus(value: unknown): SettlementPaymentStatus | null {
  if (value === "PARTIAL" || value === "PAID") return value;
  if (value === "UNPAID") return value;
  return null;
}

function normalizePriceMode(value: unknown): SettlementPriceMode | null {
  return value === "INCLUDED" || value === "EXCLUDED" ? value : null;
}

function normalizeFeeType(value: unknown): SettlementFeeType {
  if (
    value === "FREIGHT" ||
    value === "UNPACKING" ||
    value === "HOISTING" ||
    value === "WEIGHING" ||
    value === "PACKAGING"
  ) {
    return value;
  }
  return "OTHER";
}

function getPaymentStatus(
  paidAmount: number | null,
  totalAmount: number | null
): SettlementPaymentStatus {
  const paid = Math.max(0, Number(paidAmount || 0));
  const total = Math.max(0, Number(totalAmount || 0));
  if (paid <= 0) return "UNPAID";
  if (total > 0 && paid < total) return "PARTIAL";
  return "PAID";
}

function calculateAmount(weight: number | null, unitPrice: number | null) {
  if (weight == null || unitPrice == null) return null;
  return round2(weight * unitPrice);
}

function formatDatePrefix(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}${month}${day}`;
}

function mapOrderRow(row: SettlementOrderSqlRow): SettlementOrderListRow {
  const cargoAmount = toNullableNumber(row.cargoAmount);
  const totalFees = toNullableNumber(row.totalFees);
  const totalAmount = toNullableNumber(row.totalAmount);
  const paidAmount = toNullableNumber(row.paidAmount) ?? 0;
  const unpaidAmountRaw = toNullableNumber(row.unpaidAmount);
  const paymentStatus =
    normalizePaymentStatus(row.paymentStatus) || getPaymentStatus(paidAmount, totalAmount);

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
    sellerContactName: toNullableString(row.sellerContactName),
    sellerContactPhone: toNullableString(row.sellerContactPhone),
    settlementDate: row.settlementDate ? toIsoString(row.settlementDate) : null,
    salesperson: toNullableString(row.salesperson),
    priceMode: normalizePriceMode(row.priceMode),
    taxRate: toNullableNumber(row.taxRate),
    totalWeight: toPositiveNumber(row.totalWeight),
    cargoAmount,
    totalFees,
    totalAmount,
    paidAmount,
    unpaidAmount:
      unpaidAmountRaw != null
        ? unpaidAmountRaw
        : totalAmount != null
          ? round2(Math.max(0, totalAmount - Math.max(0, paidAmount || 0)))
          : null,
    paymentStatus,
    status: normalizeStatus(row.status),
    remark: toNullableString(row.remark),
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  };
}

function mapItemRow(row: SettlementItemSqlRow): SettlementOrderItemDetail {
  const unitPrice = toNullableNumber(row.finalPrice) ?? toNullableNumber(row.contractPrice);
  return {
    id: Number(row.id),
    settlementOrderId: Number(row.settlementOrderId),
    deliveryOrderItemId: row.deliveryOrderItemId == null ? null : Number(row.deliveryOrderItemId),
    productId: row.productId == null ? null : Number(row.productId),
    key: String(row.key || "").trim(),
    productName: String(row.productName || "").trim(),
    specification: toNullableString(row.spec),
    quantity: toNullableString(row.quantityText),
    weight: toPositiveNumber(row.weight),
    unitPrice,
    amount: toNullableNumber(row.amount),
    priceMode: normalizePriceMode(row.priceMode),
    taxRate: toNullableNumber(row.taxRate),
    sortOrder: Number(row.sortOrder || 0),
    remark: toNullableString(row.remark),
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  };
}

function mapFeeRow(row: SettlementFeeSqlRow): SettlementOrderFeeDetail {
  return {
    id: Number(row.id),
    settlementOrderId: Number(row.settlementOrderId),
    feeType: normalizeFeeType(row.feeType),
    amount: toNullableNumber(row.amount),
    remark: toNullableString(row.remark),
    sortOrder: Number(row.sortOrder || 0),
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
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

type SettlementItemSnapshot = {
  contractId: number;
  contractNo: string | null;
  salesperson: string | null;
  deliveryOrderItemId: number;
  productId: number | null;
  key: string;
  productName: string;
  spec: string | null;
  quantity: string | null;
  weight: number | null;
  unitPrice: number | null;
  priceMode: SettlementPriceMode | null;
  taxRate: number | null;
  amount: number | null;
  sortOrder: number;
  remark: string | null;
};

type SettlementSummary = {
  totalWeight: number | null;
  cargoAmount: number;
  totalFees: number;
  totalAmount: number;
  paidAmount: number;
  unpaidAmount: number;
  paymentStatus: SettlementPaymentStatus;
};

type SettlementPaymentAggregate = {
  paidAmount: number;
  unpaidAmount: number;
  pendingAmount: number;
  effectivePaidAmount: number;
  paymentProgress: number;
  paymentStatus: SettlementPaymentStatus;
  isOverpaid: boolean;
  overpaidAmount: number;
  shortfallAmount: number;
  acceptedShortfallAmount: number;
  isShortfallAccepted: boolean;
  shortfallRemark: string | null;
  shortfallClosedAt: string | null;
  paymentRecordCount: number;
  latestPaymentDate: string | null;
};

function isMissingColumnOrTable(error: unknown) {
  const message = error instanceof Error ? error.message : String(error || "");
  return (
    message.includes("Unknown column") ||
    message.includes("doesn't exist") ||
    message.includes("does not exist") ||
    message.includes("Table")
  );
}

function normalizeProductLabel(productName?: string | null, specification?: string | null) {
  return [String(productName || "").trim(), String(specification || "").trim()]
    .filter(Boolean)
    .join(" | ");
}

function isWeightWithinTolerance(left: number | null, right: number | null, tolerance = 0.01) {
  if (left == null && right == null) return true;
  if (left == null || right == null) return false;
  return Math.abs(left - right) <= tolerance;
}

async function buildSettlementItemSnapshotsFromDelivery(userId: number, deliveryOrderId: number) {
  const delivery = await getDeliveryOrderDetailById(userId, deliveryOrderId);
  if (!delivery) {
    throw new Error("发货单不存在");
  }
  const deliveryTotalWeight = toPositiveNumber(delivery.totalWeightTon);
  if (deliveryTotalWeight == null) {
    throw new Error("发货单缺少重量数据");
  }

  const itemSnapshots = await Promise.all(
    delivery.items.map(async (item, index) => {
      const resolvedContractId =
        item.sourceContractId != null && item.sourceContractId > 0
          ? item.sourceContractId
          : delivery.contractOrderId;
      const snapshot = await resolveContractSnapshot({
        userId,
        contractId: resolvedContractId,
        customerName: delivery.customerNameSnapshot,
        productId: item.productId,
        key: item.key,
      });
      if (snapshot.contractId == null || snapshot.contractPrice == null) {
        throw new Error(
          `${item.productNameSnapshot || "该发货明细"}未匹配到已确认合同价格，请先确认合同后再生成结算单`
        );
      }

      const weight = toPositiveNumber(item.lineWeightTon);
      const unitPrice = toNullableNumber(snapshot.contractPrice);
      return {
        contractId: snapshot.contractId,
        contractNo: snapshot.contractNo,
        salesperson: snapshot.salesperson,
        deliveryOrderItemId: item.id,
        productId: item.productId,
        key: item.key,
        productName: item.productNameSnapshot,
        spec: item.specSnapshot,
        quantity: buildSettlementQuantityText({
          measurementMode: item.measurementMode,
          productType: item.productType,
          productName: item.productNameSnapshot,
          packCountPerUnit: item.packCountPerUnit,
          quantityPiece: item.quantityPiece,
          quantityCase: item.quantityCase,
          quantityTon: item.quantityTon,
        }),
        weight,
        unitPrice,
        priceMode: snapshot.priceMode,
        taxRate: snapshot.taxRate,
        amount: calculateAmount(weight, unitPrice),
        sortOrder: index,
        remark: item.remark,
      } satisfies SettlementItemSnapshot;
    })
  );

  return { delivery, itemSnapshots, deliveryTotalWeight };
}

function mapSnapshotsToSettlementItems(
  settlementOrderId: number,
  itemSnapshots: SettlementItemSnapshot[]
): SettlementOrderItemDetail[] {
  return itemSnapshots.map((item, index) => ({
    id: 0,
    settlementOrderId,
    deliveryOrderItemId: item.deliveryOrderItemId,
    productId: item.productId,
    key: item.key,
    productName: item.productName,
    specification: item.spec,
    quantity: item.quantity,
    weight: item.weight,
    unitPrice: item.unitPrice,
    amount: item.amount,
    priceMode: item.priceMode,
    taxRate: item.taxRate,
    sortOrder: index,
    remark: item.remark,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }));
}

function buildSettlementValidation(params: {
  settlementItems: SettlementOrderItemDetail[];
  expectedItems: SettlementOrderItemDetail[];
  cargoAmount: number | null;
}): SettlementValidationResult {
  const { settlementItems, expectedItems, cargoAmount } = params;
  const diffs: SettlementValidationDiff[] = [];
  const length = Math.max(settlementItems.length, expectedItems.length);

  for (let index = 0; index < length; index += 1) {
    const settlementItem = settlementItems[index] || null;
    const expectedItem = expectedItems[index] || null;
    const rowNo = index + 1;

    if (!settlementItem || !expectedItem) {
      diffs.push({
        rowNo,
        productLabel: normalizeProductLabel(
          settlementItem?.productName || expectedItem?.productName,
          settlementItem?.specification || expectedItem?.specification
        ),
        deliveryWeight: expectedItem?.weight ?? null,
        settlementWeight: settlementItem?.weight ?? null,
        status: "error",
        reason: "行数不一致",
      });
      continue;
    }

    const productMatched =
      normalizeProductLabel(settlementItem.productName, settlementItem.specification) ===
      normalizeProductLabel(expectedItem.productName, expectedItem.specification);
    const weightMatched = isWeightWithinTolerance(settlementItem.weight, expectedItem.weight, 0.01);
    const exactWeightMatched = isWeightWithinTolerance(
      settlementItem.weight,
      expectedItem.weight,
      0
    );
    const unitPriceMatched =
      settlementItem.unitPrice != null &&
      expectedItem.unitPrice != null &&
      Math.abs(settlementItem.unitPrice - expectedItem.unitPrice) <= 0.0001;

    if (productMatched && exactWeightMatched && unitPriceMatched) {
      continue;
    }

    let status: SettlementValidationResult["status"] = "error";
    const reasons: string[] = [];

    if (!productMatched) reasons.push("产品/规格不匹配");
    if (!weightMatched) {
      status = "error";
      reasons.push("重量不一致");
    } else if (!exactWeightMatched) {
      status = "warning";
      reasons.push("重量存在±0.01吨内误差");
    }
    if (!unitPriceMatched) {
      status = "error";
      reasons.push("单价与合同不一致");
    }

    diffs.push({
      rowNo,
      productLabel: normalizeProductLabel(expectedItem.productName, expectedItem.specification),
      deliveryWeight: expectedItem.weight,
      settlementWeight: settlementItem.weight,
      status,
      reason: reasons.join("；"),
    });
  }

  const totalDeliveryWeightRaw = expectedItems.reduce((sum, item) => sum + (item.weight || 0), 0);
  const totalSettlementWeightRaw = settlementItems.reduce(
    (sum, item) => sum + (item.weight || 0),
    0
  );
  const totalDeliveryWeight =
    totalDeliveryWeightRaw > 0 ? Math.round(totalDeliveryWeightRaw * 1000) / 1000 : null;
  const totalSettlementWeight =
    totalSettlementWeightRaw > 0 ? Math.round(totalSettlementWeightRaw * 1000) / 1000 : null;
  const totalWeightMatched = isWeightWithinTolerance(
    totalSettlementWeight,
    totalDeliveryWeight,
    0.01
  );

  if (!totalWeightMatched) {
    diffs.push({
      rowNo: 0,
      productLabel: "总重量",
      deliveryWeight: totalDeliveryWeight,
      settlementWeight: totalSettlementWeight,
      status: "error",
      reason: "总重量不一致",
    });
  }

  const amountByFormula = round2(
    settlementItems.reduce((sum, item) => sum + (item.weight || 0) * (item.unitPrice || 0), 0)
  );
  const amountMatched = cargoAmount != null ? Math.abs(amountByFormula - cargoAmount) <= 1 : true;
  if (!amountMatched) {
    diffs.push({
      rowNo: 0,
      productLabel: "货款金额",
      deliveryWeight: null,
      settlementWeight: null,
      status: "warning",
      reason: "sum(重量×单价) 与货款金额存在超过1元误差",
    });
  }

  const hasError = diffs.some((item) => item.status === "error");
  const hasWarning = !hasError && diffs.some((item) => item.status === "warning");

  return {
    status: hasError ? "error" : hasWarning ? "warning" : "ok",
    summaryText: hasError ? "存在差异" : hasWarning ? "存在±0.01吨内误差" : "发货数据一致",
    canConfirm: !hasError,
    canExport: !hasError,
    lineCountMatched: settlementItems.length === expectedItems.length,
    totalWeightMatched,
    totalDeliveryWeight,
    totalSettlementWeight,
    diffs,
  };
}

function normalizeFeeInput(input: SettlementFeeInput, index: number): SettlementFeeInput {
  return {
    id: input.id,
    feeType: normalizeFeeType(input.feeType),
    amount: toNullableNumber(input.amount),
    remark: toNullableString(input.remark),
    sortOrder: Number.isInteger(input.sortOrder) ? Number(input.sortOrder) : index,
  };
}

function buildFeeTotals(fees: SettlementFeeInput[]) {
  const normalized = fees.map(normalizeFeeInput);
  const totalFeesRaw = normalized.reduce((sum, fee) => sum + (fee.amount || 0), 0);
  return {
    fees: normalized,
    totalFees: totalFeesRaw > 0 ? round2(totalFeesRaw) : 0,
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
  contractId?: number | null;
  customerName: string | null;
  productId: number | null;
  key: string | null;
}): Promise<ContractSnapshot> {
  const directContractId =
    Number.isInteger(Number(input.contractId)) && Number(input.contractId) > 0
      ? Number(input.contractId)
      : null;
  const customerName = toNullableString(input.customerName);
  const key = toNullableString(input.key);
  const contractItemKeyMatch = key?.match(/^contract-item-(\d+)$/);
  const inventoryWrappedContractItemMatch = key?.match(/(?:^|:)contract-item-(\d+)$/);
  const contractItemId = contractItemKeyMatch
    ? Number(contractItemKeyMatch[1])
    : inventoryWrappedContractItemMatch
      ? Number(inventoryWrappedContractItemMatch[1])
      : null;
  const legacyContractItemMatch = key?.match(/^contract-(\d+)-(\d+)$/);
  const legacyContractId = legacyContractItemMatch ? Number(legacyContractItemMatch[1]) : null;
  const legacyItemIndex = legacyContractItemMatch ? Number(legacyContractItemMatch[2]) : null;

  if (contractItemId && directContractId) {
    const rows = (await prisma.$queryRawUnsafe(
      `
        SELECT
          co.id AS contractId,
          co.contract_no AS contractNo,
          co.price_mode AS priceMode,
          co.tax_rate AS taxRate,
          co.contact_person AS salesperson,
          ci.contract_price AS contractPrice
        FROM contract_orders co
        INNER JOIN contract_items ci ON ci.contract_order_id = co.id
        WHERE co.user_id = ?
          AND co.id = ?
          AND co.status = 'CONFIRMED'
          AND co.is_price_locked = 1
          AND ci.id = ?
        LIMIT 1
      `,
      input.userId,
      directContractId,
      contractItemId
    )) as Array<{
      contractId: number;
      contractNo: string | null;
      priceMode: string | null;
      taxRate: string | number | null;
      salesperson: string | null;
      contractPrice: string | number | null;
    }>;
    if (rows[0]) {
      return {
        contractId: Number(rows[0].contractId),
        contractNo: toNullableString(rows[0].contractNo),
        contractPrice: toNullableNumber(rows[0].contractPrice),
        priceMode: normalizePriceMode(rows[0].priceMode),
        taxRate: toNullableNumber(rows[0].taxRate),
        salesperson: toNullableString(rows[0].salesperson),
      };
    }
  }

  if (directContractId) {
    const byContractBaseSql = `
      SELECT
        co.id AS contractId,
        co.contract_no AS contractNo,
        co.price_mode AS priceMode,
        co.tax_rate AS taxRate,
        co.contact_person AS salesperson,
        ci.contract_price AS contractPrice
      FROM contract_orders co
      INNER JOIN contract_items ci ON ci.contract_order_id = co.id
      WHERE co.user_id = ?
        AND co.id = ?
        AND co.status = 'CONFIRMED'
        AND co.is_price_locked = 1
    `;

    if (key) {
      const rows = (await prisma.$queryRawUnsafe(
        `
          ${byContractBaseSql}
          AND ci.\`key\` = ?
          ORDER BY ci.sort_order ASC, ci.id ASC
          LIMIT 1
        `,
        input.userId,
        directContractId,
        key
      )) as Array<{
        contractId: number;
        contractNo: string | null;
        priceMode: string | null;
        taxRate: string | number | null;
        salesperson: string | null;
        contractPrice: string | number | null;
      }>;
      if (rows[0]) {
        return {
          contractId: Number(rows[0].contractId),
          contractNo: toNullableString(rows[0].contractNo),
          contractPrice: toNullableNumber(rows[0].contractPrice),
          priceMode: normalizePriceMode(rows[0].priceMode),
          taxRate: toNullableNumber(rows[0].taxRate),
          salesperson: toNullableString(rows[0].salesperson),
        };
      }
    }

    if (
      legacyContractId &&
      legacyItemIndex &&
      legacyContractId === directContractId &&
      legacyItemIndex > 0
    ) {
      const rows = (await prisma.$queryRawUnsafe(
        `
          ${byContractBaseSql}
          ORDER BY ci.sort_order ASC, ci.id ASC
          LIMIT 1 OFFSET ?
        `,
        input.userId,
        directContractId,
        legacyItemIndex - 1
      )) as Array<{
        contractId: number;
        contractNo: string | null;
        priceMode: string | null;
        taxRate: string | number | null;
        salesperson: string | null;
        contractPrice: string | number | null;
      }>;
      if (rows[0]) {
        return {
          contractId: Number(rows[0].contractId),
          contractNo: toNullableString(rows[0].contractNo),
          contractPrice: toNullableNumber(rows[0].contractPrice),
          priceMode: normalizePriceMode(rows[0].priceMode),
          taxRate: toNullableNumber(rows[0].taxRate),
          salesperson: toNullableString(rows[0].salesperson),
        };
      }
    }

    if (input.productId) {
      const rows = (await prisma.$queryRawUnsafe(
        `
          ${byContractBaseSql}
          AND ci.product_id = ?
          ORDER BY ci.sort_order ASC, ci.id ASC
          LIMIT 1
        `,
        input.userId,
        directContractId,
        input.productId
      )) as Array<{
        contractId: number;
        contractNo: string | null;
        priceMode: string | null;
        taxRate: string | number | null;
        salesperson: string | null;
        contractPrice: string | number | null;
      }>;
      if (rows[0]) {
        return {
          contractId: Number(rows[0].contractId),
          contractNo: toNullableString(rows[0].contractNo),
          contractPrice: toNullableNumber(rows[0].contractPrice),
          priceMode: normalizePriceMode(rows[0].priceMode),
          taxRate: toNullableNumber(rows[0].taxRate),
          salesperson: toNullableString(rows[0].salesperson),
        };
      }
    }
  }

  if (!customerName) {
    return {
      contractId: null,
      contractNo: null,
      contractPrice: null,
      priceMode: null,
      taxRate: null,
      salesperson: null,
    };
  }

  const baseSql = `
    SELECT
      co.id AS contractId,
      co.contract_no AS contractNo,
      co.price_mode AS priceMode,
      co.tax_rate AS taxRate,
      co.contact_person AS salesperson,
      ci.contract_price AS contractPrice
    FROM contract_orders co
    INNER JOIN contract_items ci ON ci.contract_order_id = co.id
    WHERE co.user_id = ?
      AND co.status = 'CONFIRMED'
      AND co.is_price_locked = 1
      AND co.customer_name = ?
  `;

  if (key) {
    const rows = (await prisma.$queryRawUnsafe(
      `
        ${baseSql}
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
      salesperson: string | null;
      contractPrice: string | number | null;
    }>;
    if (rows[0]) {
      return {
        contractId: Number(rows[0].contractId),
        contractNo: toNullableString(rows[0].contractNo),
        contractPrice: toNullableNumber(rows[0].contractPrice),
        priceMode: normalizePriceMode(rows[0].priceMode),
        taxRate: toNullableNumber(rows[0].taxRate),
        salesperson: toNullableString(rows[0].salesperson),
      };
    }
  }

  if (input.productId) {
    const rows = (await prisma.$queryRawUnsafe(
      `
        ${baseSql}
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
      salesperson: string | null;
      contractPrice: string | number | null;
    }>;
    if (rows[0]) {
      return {
        contractId: Number(rows[0].contractId),
        contractNo: toNullableString(rows[0].contractNo),
        contractPrice: toNullableNumber(rows[0].contractPrice),
        priceMode: normalizePriceMode(rows[0].priceMode),
        taxRate: toNullableNumber(rows[0].taxRate),
        salesperson: toNullableString(rows[0].salesperson),
      };
    }
  }

  return {
    contractId: null,
    contractNo: null,
    contractPrice: null,
    priceMode: null,
    taxRate: null,
    salesperson: null,
  };
}

async function getFlowRefs(
  settlementOrderId: number,
  deliveryOrderId: number,
  contractId: number | null
): Promise<SettlementOrderFlowRefs> {
  const delivery = await prisma.deliveryOrder.findUnique({
    where: { id: deliveryOrderId },
    select: {
      contractOrderId: true,
      holdOrderId: true,
      loadingOrders: {
        select: {
          loadingOrderId: true,
          loadingOrder: {
            select: {
              holdOrderId: true,
            },
          },
        },
      },
    },
  });

  const loadingOrderIds = Array.from(
    new Set(
      (delivery?.loadingOrders || [])
        .map((row) => Number(row.loadingOrderId))
        .filter((value) => Number.isInteger(value) && value > 0)
    )
  );
  const holdOrderId =
    delivery?.holdOrderId ??
    delivery?.loadingOrders
      .map((row) => row.loadingOrder.holdOrderId)
      .find((value): value is number => Number.isInteger(value) && value > 0) ??
    null;

  return {
    contractId: contractId ?? delivery?.contractOrderId ?? null,
    holdOrderId,
    loadingOrderIds,
    deliveryOrderId,
    settlementOrderId,
  };
}

async function buildExpectedSettlementItemsForValidation(
  userId: number,
  settlementOrderId: number,
  deliveryOrderId: number,
  contractId: number | null
) {
  const expectedSnapshots = (
    await buildSettlementItemSnapshotsFromDelivery(userId, deliveryOrderId)
  ).itemSnapshots;
  return mapSnapshotsToSettlementItems(
    settlementOrderId,
    contractId != null
      ? expectedSnapshots.filter((item) => item.contractId === contractId)
      : expectedSnapshots
  );
}

function applySettlementItemPatches(
  items: SettlementOrderItemDetail[],
  patches: SettlementOrderItemInput[] | undefined
) {
  if (patches === undefined) {
    return { items, changedItemIds: new Set<number>() };
  }

  const patchMap = new Map<number, SettlementOrderItemInput>();
  for (const patch of patches) {
    const itemId = Number(patch.id);
    if (!Number.isInteger(itemId) || itemId <= 0) {
      throw new Error("结算明细ID无效");
    }
    patchMap.set(itemId, patch);
  }

  const changedItemIds = new Set<number>();
  const nextItems = items.map((item, index) => {
    const patch = patchMap.get(item.id);
    if (!patch) return item;

    patchMap.delete(item.id);
    let nextWeight = item.weight;
    if (patch.weight !== undefined) {
      nextWeight = toPositiveNumber(patch.weight);
      if (nextWeight == null) {
        throw new Error(`第${index + 1}行结算重量无效`);
      }
    }

    changedItemIds.add(item.id);
    return {
      ...item,
      weight: nextWeight,
      amount: calculateAmount(nextWeight, item.unitPrice),
      updatedAt: new Date().toISOString(),
    };
  });

  if (patchMap.size > 0) {
    throw new Error("存在无效的结算明细");
  }

  return { items: nextItems, changedItemIds };
}

function summarizeSettlement(
  items: SettlementOrderItemDetail[],
  fees: Array<SettlementFeeInput | SettlementOrderFeeDetail>,
  paidAmount?: number | null,
  totalWeight?: number | null
): SettlementSummary {
  const totalWeightRaw = items.reduce((sum, item) => sum + (item.weight || 0), 0);
  const cargoAmountRaw = items.reduce((sum, item) => sum + (item.amount || 0), 0);
  const totalFeesRaw = fees.reduce((sum, fee) => sum + (Number(fee.amount) || 0), 0);
  const cargoAmount = cargoAmountRaw > 0 ? round2(cargoAmountRaw) : 0;
  const totalFees = totalFeesRaw > 0 ? round2(totalFeesRaw) : 0;
  const totalAmount = round2(cargoAmount + totalFees);
  const paid = Math.max(0, Number(paidAmount || 0));

  return {
    totalWeight:
      totalWeight === undefined
        ? totalWeightRaw > 0
          ? Math.round(totalWeightRaw * 1000) / 1000
          : null
        : toPositiveNumber(totalWeight),
    cargoAmount,
    totalFees,
    totalAmount,
    paidAmount: paid,
    unpaidAmount: round2(Math.max(0, totalAmount - paid)),
    paymentStatus: getPaymentStatus(paid, totalAmount),
  };
}

function buildSettlementPaymentAggregate(params: {
  totalAmount: number | null;
  paidAmount: number | null;
  acceptedShortfallAmount?: number | null;
  shortfallRemark?: string | null;
  shortfallClosedAt?: string | null;
  paymentRecordCount?: number;
  latestPaymentDate?: string | null;
}): SettlementPaymentAggregate {
  const totalAmount = Math.max(0, Number(params.totalAmount || 0));
  const paidAmount = Math.max(0, round2(Number(params.paidAmount || 0)));
  const acceptedShortfallAmount = Math.max(0, round2(Number(params.acceptedShortfallAmount || 0)));
  const effectivePaidAmount = round2(paidAmount + acceptedShortfallAmount);
  const pendingAmount = round2(Math.max(0, totalAmount - paidAmount));
  const unpaidAmount = round2(Math.max(0, totalAmount - effectivePaidAmount));
  const shortfallAmount = pendingAmount > 0 ? pendingAmount : 0;
  const overpaidAmount = paidAmount > totalAmount ? round2(paidAmount - totalAmount) : 0;
  const paymentProgress =
    totalAmount > 0 ? Math.min(100, round2((effectivePaidAmount / totalAmount) * 100)) : 0;

  return {
    paidAmount,
    unpaidAmount,
    pendingAmount,
    effectivePaidAmount,
    paymentProgress,
    paymentStatus: getPaymentStatus(effectivePaidAmount, totalAmount),
    isOverpaid: overpaidAmount > 0,
    overpaidAmount,
    shortfallAmount,
    acceptedShortfallAmount,
    isShortfallAccepted: acceptedShortfallAmount > 0,
    shortfallRemark: params.shortfallRemark || null,
    shortfallClosedAt: params.shortfallClosedAt || null,
    paymentRecordCount: Math.max(0, Number(params.paymentRecordCount || 0)),
    latestPaymentDate: params.latestPaymentDate || null,
  };
}

export async function getSettlementPaymentAggregate(
  settlementOrderId: number,
  tx: Pick<typeof prisma, "$queryRawUnsafe"> = prisma
): Promise<SettlementPaymentAggregate> {
  try {
    const rows = (await tx.$queryRawUnsafe(
      `
        SELECT
          COALESCE(SUM(amount), 0) AS paidAmount,
          COUNT(*) AS paymentRecordCount,
          MAX(payment_date) AS latestPaymentDate
        FROM payment_records
        WHERE settlement_order_id = ?
          AND status = 'POSTED'
      `,
      settlementOrderId
    )) as Array<{
      paidAmount: string | number | null;
      paymentRecordCount: bigint | number | null;
      latestPaymentDate: SqlDateValue | null;
    }>;

    const row = rows[0];
    return buildSettlementPaymentAggregate({
      totalAmount: null,
      paidAmount: toNullableNumber(row?.paidAmount) ?? 0,
      paymentRecordCount: Number(row?.paymentRecordCount || 0),
      latestPaymentDate: row?.latestPaymentDate ? toIsoString(row.latestPaymentDate) : null,
    });
  } catch (error) {
    if (isMissingColumnOrTable(error)) {
      return buildSettlementPaymentAggregate({ totalAmount: null, paidAmount: 0 });
    }
    throw error;
  }
}

async function listAvailableAdvancePayments(
  userId: number,
  contractId: number | null,
  tx: Pick<typeof prisma, "$queryRawUnsafe"> = prisma
) {
  if (!contractId) return [];
  try {
    const rows = (await tx.$queryRawUnsafe(
      `
        SELECT
          id,
          payment_no AS paymentNo,
          payment_date AS paymentDate,
          payment_method AS paymentMethod,
          payment_type AS paymentType,
          amount,
          remark
        FROM payment_records
        WHERE user_id = ?
          AND contract_id = ?
          AND settlement_order_id IS NULL
          AND status = 'POSTED'
          AND payment_type IN ('DEPOSIT', 'ADVANCE')
        ORDER BY payment_date ASC, id ASC
      `,
      userId,
      contractId
    )) as AvailableAdvancePaymentRow[];

    return rows.map((row) => ({
      id: Number(row.id),
      paymentNo: String(row.paymentNo || "").trim(),
      paymentDate: toIsoString(row.paymentDate),
      paymentMethod: String(row.paymentMethod || "").trim(),
      paymentType: row.paymentType === "ADVANCE" ? ("ADVANCE" as const) : ("DEPOSIT" as const),
      amount: round2(Number(row.amount || 0)),
      remark: toNullableString(row.remark),
    }));
  } catch (error) {
    if (isMissingColumnOrTable(error)) return [];
    throw error;
  }
}

export async function reconcileSettlementPayments(
  userId: number,
  settlementOrderId: number,
  tx: Pick<typeof prisma, "$queryRawUnsafe" | "$executeRawUnsafe"> = prisma
) {
  let orderRows: Array<{
    totalAmount: string | number | null;
    acceptedShortfallAmount: string | number | null;
    shortfallRemark: string | null;
    shortfallClosedAt: SqlDateValue | null;
  }> = [];
  try {
    orderRows = (await tx.$queryRawUnsafe(
      `
        SELECT
          total_amount AS totalAmount,
          accepted_shortfall_amount AS acceptedShortfallAmount,
          shortfall_remark AS shortfallRemark,
          shortfall_closed_at AS shortfallClosedAt
        FROM settlement_orders
        WHERE id = ? AND user_id = ?
        LIMIT 1
      `,
      settlementOrderId,
      userId
    )) as typeof orderRows;
  } catch (error) {
    if (!isMissingColumnOrTable(error)) throw error;
    const fallbackRows = (await tx.$queryRawUnsafe(
      `
        SELECT total_amount AS totalAmount
        FROM settlement_orders
        WHERE id = ? AND user_id = ?
        LIMIT 1
      `,
      settlementOrderId,
      userId
    )) as Array<{ totalAmount: string | number | null }>;
    orderRows = fallbackRows.map((row) => ({
      totalAmount: row.totalAmount,
      acceptedShortfallAmount: null,
      shortfallRemark: null,
      shortfallClosedAt: null,
    }));
  }

  const orderRow = orderRows[0];
  if (!orderRow) {
    throw new Error("结算单不存在");
  }

  const aggregate = await getSettlementPaymentAggregate(settlementOrderId, tx);
  const payment = buildSettlementPaymentAggregate({
    totalAmount: toNullableNumber(orderRow.totalAmount) ?? 0,
    paidAmount: aggregate.paidAmount,
    acceptedShortfallAmount: toNullableNumber(orderRow.acceptedShortfallAmount) ?? 0,
    shortfallRemark: toNullableString(orderRow.shortfallRemark),
    shortfallClosedAt: orderRow.shortfallClosedAt ? toIsoString(orderRow.shortfallClosedAt) : null,
    paymentRecordCount: aggregate.paymentRecordCount,
    latestPaymentDate: aggregate.latestPaymentDate,
  });

  try {
    await tx.$executeRawUnsafe(
      `
        UPDATE settlement_orders
        SET
          paid_amount = ?,
          unpaid_amount = ?,
          payment_status = ?,
          updated_at = NOW()
        WHERE id = ? AND user_id = ?
      `,
      payment.paidAmount,
      payment.unpaidAmount,
      payment.paymentStatus,
      settlementOrderId,
      userId
    );
  } catch (error) {
    if (!isMissingColumnOrTable(error)) throw error;
    await tx.$executeRawUnsafe(
      `
        UPDATE settlement_orders
        SET
          paid_amount = ?,
          payment_status = ?,
          updated_at = NOW()
        WHERE id = ? AND user_id = ?
      `,
      payment.paidAmount,
      payment.paymentStatus,
      settlementOrderId,
      userId
    );
  }

  return payment;
}

export async function acceptSettlementShortfall(
  userId: number,
  settlementOrderId: number,
  remark?: string | null
) {
  const existing = await getSettlementOrderDetailById(userId, settlementOrderId);
  if (!existing) {
    throw new Error("结算单不存在");
  }

  const pendingAmount = Number(existing.paymentSummary.pendingAmount || 0);
  if (pendingAmount <= 0) {
    throw new Error("当前没有可抹零的未回款金额");
  }

  const shortfallRemark = toNullableString(remark) || "客户抹零，按尾款核销完结";
  const closedAt = new Date();

  await prisma.$transaction(async (tx) => {
    try {
      await tx.$executeRawUnsafe(
        `
          UPDATE settlement_orders
          SET
            accepted_shortfall_amount = ?,
            shortfall_remark = ?,
            shortfall_closed_at = ?,
            updated_at = NOW()
          WHERE id = ? AND user_id = ?
        `,
        pendingAmount,
        shortfallRemark,
        closedAt,
        settlementOrderId,
        userId
      );
    } catch (error) {
      if (!isMissingColumnOrTable(error)) throw error;
      throw new Error("数据库尚未增加抹零完结字段，请先执行本次提供的 SQL");
    }

    await reconcileSettlementPayments(userId, settlementOrderId, tx);
  });

  const updated = await getSettlementOrderDetailById(userId, settlementOrderId);
  if (!updated) {
    throw new Error("结算单更新失败");
  }
  return updated;
}

export async function revokeSettlementShortfall(userId: number, settlementOrderId: number) {
  const existing = await getSettlementOrderDetailById(userId, settlementOrderId);
  if (!existing) {
    throw new Error("结算单不存在");
  }
  if (!existing.paymentSummary.isShortfallAccepted) {
    throw new Error("当前结算单没有已生效的抹零记录");
  }

  await prisma.$transaction(async (tx) => {
    try {
      await tx.$executeRawUnsafe(
        `
          UPDATE settlement_orders
          SET
            accepted_shortfall_amount = 0,
            shortfall_remark = NULL,
            shortfall_closed_at = NULL,
            updated_at = NOW()
          WHERE id = ? AND user_id = ?
        `,
        settlementOrderId,
        userId
      );
    } catch (error) {
      if (!isMissingColumnOrTable(error)) throw error;
      throw new Error("数据库尚未增加抹零完结字段，请先执行本次提供的 SQL");
    }

    await reconcileSettlementPayments(userId, settlementOrderId, tx);
  });

  const updated = await getSettlementOrderDetailById(userId, settlementOrderId);
  if (!updated) {
    throw new Error("结算单更新失败");
  }
  return updated;
}

export async function applyContractAdvanceToSettlement(userId: number, settlementOrderId: number) {
  const existing = await getSettlementOrderDetailById(userId, settlementOrderId);
  if (!existing) {
    throw new Error("结算单不存在");
  }
  if (!existing.contractId) {
    throw new Error("该结算单未关联合同，不能抵扣合同预收款");
  }

  const pendingAmount = Number(existing.paymentSummary.pendingAmount || 0);
  if (pendingAmount <= 0) {
    throw new Error("当前结算单没有未收款，无需抵扣预收款");
  }

  const availableAmount = Number(existing.availableAdvanceAmount || 0);
  if (availableAmount <= 0) {
    throw new Error("当前合同没有可用的未分配预收款");
  }
  if (availableAmount > pendingAmount + 0.001) {
    throw new Error("可用预收款大于本单未收金额，请先拆分收款记录后再抵扣");
  }

  const paymentIds = existing.availableAdvancePayments.map((row) => Number(row.id));
  if (paymentIds.length === 0) {
    throw new Error("当前合同没有可用的未分配预收款");
  }

  await prisma.$transaction(async (tx) => {
    const placeholders = paymentIds.map(() => "?").join(",");
    const updatedCount = await tx.$executeRawUnsafe(
      `
        UPDATE payment_records
        SET settlement_order_id = ?,
            updated_at = NOW()
        WHERE user_id = ?
          AND contract_id = ?
          AND settlement_order_id IS NULL
          AND status = 'POSTED'
          AND payment_type IN ('DEPOSIT', 'ADVANCE')
          AND id IN (${placeholders})
      `,
      settlementOrderId,
      userId,
      existing.contractId,
      ...paymentIds
    );
    if (Number(updatedCount || 0) !== paymentIds.length) {
      throw new Error("预收款状态已变化，请刷新后重试");
    }
    await reconcileSettlementPayments(userId, settlementOrderId, tx);
  });

  const updated = await getSettlementOrderDetailById(userId, settlementOrderId);
  if (!updated) {
    throw new Error("结算单更新失败");
  }
  return updated;
}

export async function listSettlementOrdersByUser(
  userId: number,
  params: {
    page?: number | null;
    pageSize?: number | null;
    keyword?: string | null;
    status?: string | null;
    deliveryOrderId?: number | null;
  }
): Promise<SettlementOrderListResult> {
  const page = Math.max(1, Number(params.page || 1));
  const pageSize = Math.min(100, Math.max(1, Number(params.pageSize || 20)));
  const offset = (page - 1) * pageSize;
  const keyword = toNullableString(params.keyword);
  const status =
    params.status &&
    ["DRAFT", "PENDING_CONFIRMATION", "SETTLED", "ARCHIVED", "UNPAID", "PAID", "RELEASED"].includes(
      String(params.status)
    )
      ? String(params.status)
      : null;
  const deliveryOrderId =
    Number.isInteger(Number(params.deliveryOrderId)) && Number(params.deliveryOrderId) > 0
      ? Number(params.deliveryOrderId)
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
  if (deliveryOrderId) {
    where.push("so.delivery_order_id = ?");
    values.push(deliveryOrderId);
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
        co.contact_person AS sellerContactName,
        co.contact_phone AS sellerContactPhone,
        so.settlement_date AS settlementDate,
        so.salesperson,
        so.price_mode AS priceMode,
        so.tax_rate AS taxRate,
        so.total_weight AS totalWeight,
        so.cargo_amount AS cargoAmount,
        so.total_fees AS totalFees,
        so.total_amount AS totalAmount,
        so.paid_amount AS paidAmount,
        so.payment_status AS paymentStatus,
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
    items: rows.map(mapOrderRow),
    total: Number(countRows[0]?.total || 0),
    page,
    pageSize,
  };
}

export async function getSettlementOrderDetailById(
  userId: number,
  settlementOrderId: number
): Promise<SettlementOrderDetail | null> {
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
        co.contact_person AS sellerContactName,
        co.contact_phone AS sellerContactPhone,
        so.settlement_date AS settlementDate,
        so.salesperson,
        so.price_mode AS priceMode,
        so.tax_rate AS taxRate,
        so.total_weight AS totalWeight,
        so.cargo_amount AS cargoAmount,
        so.total_fees AS totalFees,
        so.total_amount AS totalAmount,
        so.paid_amount AS paidAmount,
        so.payment_status AS paymentStatus,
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
        price_mode AS priceMode,
        tax_rate AS taxRate,
        amount,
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

  const feeRows = (await prisma.$queryRawUnsafe(
    `
      SELECT
        id,
        settlement_order_id AS settlementOrderId,
        fee_type AS feeType,
        amount,
        remark,
        sort_order AS sortOrder,
        created_at AS createdAt,
        updated_at AS updatedAt
      FROM settlement_fees
      WHERE settlement_order_id = ?
      ORDER BY sort_order ASC, id ASC
    `,
    settlementOrderId
  )) as SettlementFeeSqlRow[];

  const mappedOrder = mapOrderRow(orderRow);
  const items = itemRows.map(mapItemRow);
  const fees = feeRows.map(mapFeeRow);
  const summary = summarizeSettlement(items, fees, mappedOrder.paidAmount, mappedOrder.totalWeight);
  let shortfallConfig: {
    acceptedShortfallAmount: number;
    shortfallRemark: string | null;
    shortfallClosedAt: string | null;
  } = {
    acceptedShortfallAmount: 0,
    shortfallRemark: null,
    shortfallClosedAt: null,
  };
  try {
    const shortfallRows = (await prisma.$queryRawUnsafe(
      `
        SELECT
          accepted_shortfall_amount AS acceptedShortfallAmount,
          shortfall_remark AS shortfallRemark,
          shortfall_closed_at AS shortfallClosedAt
        FROM settlement_orders
        WHERE id = ?
        LIMIT 1
      `,
      settlementOrderId
    )) as Array<{
      acceptedShortfallAmount: string | number | null;
      shortfallRemark: string | null;
      shortfallClosedAt: SqlDateValue | null;
    }>;
    shortfallConfig = {
      acceptedShortfallAmount: toNullableNumber(shortfallRows[0]?.acceptedShortfallAmount) ?? 0,
      shortfallRemark: toNullableString(shortfallRows[0]?.shortfallRemark),
      shortfallClosedAt: shortfallRows[0]?.shortfallClosedAt
        ? toIsoString(shortfallRows[0].shortfallClosedAt)
        : null,
    };
  } catch (error) {
    if (!isMissingColumnOrTable(error)) throw error;
  }
  const paymentAggregate = buildSettlementPaymentAggregate({
    totalAmount: summary.totalAmount,
    ...(await getSettlementPaymentAggregate(settlementOrderId)),
    acceptedShortfallAmount: shortfallConfig.acceptedShortfallAmount,
    shortfallRemark: shortfallConfig.shortfallRemark,
    shortfallClosedAt: shortfallConfig.shortfallClosedAt,
  });
  let recentPaymentRows: Array<{
    id: number;
    paymentNo: string;
    paymentDate: SqlDateValue;
    paymentMethod: string;
    amount: string | number;
    remark: string | null;
    status: string | null;
  }> = [];
  try {
    recentPaymentRows = (await prisma.$queryRawUnsafe(
      `
        SELECT
          id,
          payment_no AS paymentNo,
          payment_date AS paymentDate,
          payment_method AS paymentMethod,
          amount,
          remark,
          status
        FROM payment_records
        WHERE settlement_order_id = ?
        ORDER BY payment_date DESC, id DESC
        LIMIT 5
      `,
      settlementOrderId
    )) as typeof recentPaymentRows;
  } catch (error) {
    if (!isMissingColumnOrTable(error)) throw error;
  }
  let expectedItems: SettlementOrderItemDetail[] = [];
  if (mappedOrder.deliveryOrderId) {
    try {
      expectedItems = await buildExpectedSettlementItemsForValidation(
        userId,
        settlementOrderId,
        mappedOrder.deliveryOrderId,
        mappedOrder.contractId
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error || "");
      if (
        isMissingColumnOrTable(error) ||
        message.includes("发货单不存在") ||
        message.includes("未匹配到已确认合同价格") ||
        message.includes("缺少重量数据")
      ) {
        expectedItems = items;
      } else {
        throw error;
      }
    }
  }

  const availableAdvancePayments = await listAvailableAdvancePayments(
    userId,
    mappedOrder.contractId
  );
  const availableAdvanceAmount = round2(
    availableAdvancePayments.reduce((sum, row) => sum + Number(row.amount || 0), 0)
  );

  let flowRefs: SettlementOrderFlowRefs = {
    contractId: mappedOrder.contractId,
    holdOrderId: null,
    loadingOrderIds: [],
    deliveryOrderId: mappedOrder.deliveryOrderId,
    settlementOrderId,
  };
  try {
    flowRefs = await getFlowRefs(
      settlementOrderId,
      mappedOrder.deliveryOrderId,
      mappedOrder.contractId
    );
  } catch (error) {
    if (!isMissingColumnOrTable(error)) {
      const message = error instanceof Error ? error.message : String(error || "");
      if (!message.includes("Unknown arg") && !message.includes("Unknown field")) {
        throw error;
      }
    }
  }

  return {
    ...mappedOrder,
    totalWeight: summary.totalWeight,
    cargoAmount: summary.cargoAmount,
    totalFees: summary.totalFees,
    totalAmount: summary.totalAmount,
    paidAmount: paymentAggregate.paidAmount,
    unpaidAmount: paymentAggregate.unpaidAmount,
    paymentStatus: paymentAggregate.paymentStatus,
    items,
    fees,
    flowRefs,
    paymentSummary: {
      totalAmount: summary.totalAmount,
      paidAmount: paymentAggregate.paidAmount,
      unpaidAmount: paymentAggregate.unpaidAmount,
      pendingAmount: paymentAggregate.pendingAmount,
      effectivePaidAmount: paymentAggregate.effectivePaidAmount,
      paymentProgress: paymentAggregate.paymentProgress,
      paymentStatus: paymentAggregate.paymentStatus,
      isOverpaid: paymentAggregate.isOverpaid,
      overpaidAmount: paymentAggregate.overpaidAmount,
      shortfallAmount: paymentAggregate.shortfallAmount,
      acceptedShortfallAmount: paymentAggregate.acceptedShortfallAmount,
      isShortfallAccepted: paymentAggregate.isShortfallAccepted,
      shortfallRemark: paymentAggregate.shortfallRemark,
      shortfallClosedAt: paymentAggregate.shortfallClosedAt,
      paymentRecordCount: paymentAggregate.paymentRecordCount,
      latestPaymentDate: paymentAggregate.latestPaymentDate,
    },
    availableAdvancePayments,
    availableAdvanceAmount,
    recentPaymentRecords: recentPaymentRows.map((row) => ({
      id: Number(row.id),
      paymentNo: String(row.paymentNo || "").trim(),
      paymentDate: toIsoString(row.paymentDate),
      paymentMethod: String(row.paymentMethod || "").trim(),
      amount: Number(row.amount || 0),
      remark: toNullableString(row.remark),
      status: String(row.status || "POSTED").trim(),
    })),
    validation: buildSettlementValidation({
      settlementItems: items,
      expectedItems,
      cargoAmount: summary.cargoAmount,
    }),
  };
}

export async function syncSettlementItemsFromDelivery(userId: number, settlementOrderId: number) {
  const existing = await getSettlementOrderDetailById(userId, settlementOrderId);
  if (!existing) {
    throw new Error("结算单不存在");
  }
  if (existing.status === "ARCHIVED") {
    throw new Error("已归档结算单不可同步");
  }

  const { itemSnapshots, deliveryTotalWeight } = await buildSettlementItemSnapshotsFromDelivery(
    userId,
    existing.deliveryOrderId
  );
  const nextItems = mapSnapshotsToSettlementItems(settlementOrderId, itemSnapshots);
  const paymentAggregate = await getSettlementPaymentAggregate(settlementOrderId);
  const summary = summarizeSettlement(
    nextItems,
    existing.fees,
    paymentAggregate.paidAmount,
    deliveryTotalWeight
  );

  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(
      `DELETE FROM settlement_items WHERE settlement_order_id = ?`,
      settlementOrderId
    );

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
        item.quantity,
        item.weight,
        item.unitPrice,
        item.unitPrice,
        0,
        item.priceMode,
        item.taxRate,
        item.amount,
        null,
        item.sortOrder,
        item.remark
      );
    }

    await tx.$executeRawUnsafe(
      `
        UPDATE settlement_orders
        SET
          contract_id = ?,
          salesperson = ?,
          total_weight = ?,
          cargo_amount = ?,
          total_fees = ?,
          total_amount = ?,
          paid_amount = ?,
          payment_status = ?,
          updated_at = NOW()
        WHERE id = ? AND user_id = ?
      `,
      itemSnapshots[0]?.contractId || existing.contractId,
      itemSnapshots[0]?.salesperson || existing.salesperson,
      summary.totalWeight,
      summary.cargoAmount,
      summary.totalFees,
      summary.totalAmount,
      summary.paidAmount,
      summary.paymentStatus,
      settlementOrderId,
      userId
    );
  });

  const synced = await getSettlementOrderDetailById(userId, settlementOrderId);
  if (!synced) {
    throw new Error("结算单同步失败");
  }
  return synced;
}

export async function createSettlementOrder(userId: number, payload: CreateSettlementOrderPayload) {
  const deliveryOrderId = Number(payload.deliveryOrderId);
  if (!Number.isInteger(deliveryOrderId) || deliveryOrderId <= 0) {
    throw new Error("发货单ID无效");
  }
  const payloadContractId =
    payload.contractId != null &&
    Number.isInteger(Number(payload.contractId)) &&
    Number(payload.contractId) > 0
      ? Number(payload.contractId)
      : null;

  const delivery = await getDeliveryOrderDetailById(userId, deliveryOrderId);
  if (!delivery) {
    throw new Error("发货单不存在");
  }

  const customerPhone = await resolveCustomerPhone(delivery.customerId, delivery.consigneePhone);

  const { itemSnapshots, deliveryTotalWeight } = await buildSettlementItemSnapshotsFromDelivery(
    userId,
    deliveryOrderId
  );

  const contractIds = Array.from(
    new Set(
      itemSnapshots
        .map((item) => item.contractId)
        .filter((value): value is number => Number.isInteger(value) && value > 0)
    )
  );
  if (contractIds.length === 0) {
    throw new Error("当前发货单未匹配到合同，无法生成结算单");
  }
  const contractId =
    payloadContractId != null
      ? payloadContractId
      : contractIds.length === 1
        ? contractIds[0]
        : null;
  if (contractId == null) {
    throw new Error("当前发货单包含多个合同，请选择需要生成结算单的合同");
  }
  if (!contractIds.includes(contractId)) {
    throw new Error("所选合同不属于当前发货单");
  }

  const existingRows = (await prisma.$queryRawUnsafe(
    `
      SELECT id
      FROM settlement_orders
      WHERE delivery_order_id = ?
        AND contract_id = ?
      LIMIT 1
    `,
    deliveryOrderId,
    contractId
  )) as Array<{ id: number }>;

  if (existingRows[0]?.id) {
    const existing = await getSettlementOrderDetailById(userId, Number(existingRows[0].id));
    if (existing) return existing;
    throw new Error("该合同在当前发货单下已生成结算单");
  }

  const contractItemSnapshots = itemSnapshots.filter((item) => item.contractId === contractId);
  if (!contractItemSnapshots.length) {
    throw new Error("当前合同在该发货单下没有可结算明细");
  }

  const contractDeliveryTotalWeight = contractItemSnapshots.reduce(
    (sum, item) => sum + Number(item.weight || 0),
    0
  );
  const items = mapSnapshotsToSettlementItems(0, contractItemSnapshots);
  const fees: SettlementFeeInput[] = [];
  const summary = summarizeSettlement(
    items,
    fees,
    0,
    contractDeliveryTotalWeight || deliveryTotalWeight
  );
  const now = new Date();
  const priceMode = contractItemSnapshots.find((item) => item.priceMode)?.priceMode || null;
  const taxRate = contractItemSnapshots.find((item) => item.taxRate != null)?.taxRate ?? null;
  const salesperson = contractItemSnapshots.find((item) => item.salesperson)?.salesperson || null;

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
          settlement_date,
          salesperson,
          price_mode,
          tax_rate,
          total_weight,
          cargo_amount,
          total_fees,
          total_amount,
          paid_amount,
          payment_status,
          status,
          remark,
          created_at,
          updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
      `,
      settlementNo,
      contractId,
      deliveryOrderId,
      userId,
      delivery.customerId,
      toNullableString(delivery.customerNameSnapshot),
      customerPhone,
      now,
      salesperson,
      priceMode,
      taxRate,
      summary.totalWeight,
      summary.cargoAmount,
      summary.totalFees,
      summary.totalAmount,
      summary.paidAmount,
      summary.paymentStatus,
      "DRAFT",
      null
    );

    const insertedRows = (await tx.$queryRawUnsafe(
      `
        SELECT id
        FROM settlement_orders
        WHERE delivery_order_id = ?
          AND contract_id = ?
        LIMIT 1
      `,
      deliveryOrderId,
      contractId
    )) as Array<{ id: number }>;
    const settlementOrderId = Number(insertedRows[0]?.id || 0);
    if (!settlementOrderId) {
      throw new Error("结算单创建失败");
    }

    for (const item of contractItemSnapshots) {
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
        item.quantity,
        item.weight,
        item.unitPrice,
        item.unitPrice,
        0,
        item.priceMode,
        item.taxRate,
        item.amount,
        null,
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

  const nextStatus = payload.status ? normalizeStatus(payload.status) : existing.status;
  const locked = existing.status === "SETTLED" || existing.status === "ARCHIVED";
  if (existing.status !== "DRAFT" && payload.items) {
    throw new Error("结算确认后明细重量不可修改");
  }
  if (locked && payload.fees) {
    throw new Error("结算完成后费用不可修改");
  }
  if (existing.status === "ARCHIVED" && nextStatus !== "ARCHIVED") {
    throw new Error("已归档结算单不可修改");
  }

  const nextSettlementDate =
    payload.settlementDate === undefined
      ? toNullableDate(existing.settlementDate)
      : payload.settlementDate
        ? toNullableDate(payload.settlementDate)
        : null;
  const nextRemark =
    payload.remark === undefined ? existing.remark : toNullableString(payload.remark);

  const nextFeesSource =
    payload.fees === undefined
      ? existing.fees.map((fee) => ({
          id: fee.id,
          feeType: fee.feeType,
          amount: fee.amount,
          remark: fee.remark,
          sortOrder: fee.sortOrder,
        }))
      : payload.fees;
  const { fees: nextFees, totalFees } = buildFeeTotals(nextFeesSource);
  const { items: nextItems, changedItemIds } = applySettlementItemPatches(
    existing.items,
    payload.items
  );
  const paymentAggregate = await getSettlementPaymentAggregate(settlementOrderId);
  const summary = summarizeSettlement(nextItems, nextFees, paymentAggregate.paidAmount);

  if (nextStatus === "PENDING_CONFIRMATION" || nextStatus === "SETTLED") {
    const expectedItems = await buildExpectedSettlementItemsForValidation(
      userId,
      settlementOrderId,
      existing.deliveryOrderId,
      existing.contractId
    );
    const validation = buildSettlementValidation({
      settlementItems: nextItems,
      expectedItems,
      cargoAmount: summary.cargoAmount,
    });
    if (!validation.canConfirm) {
      throw new Error("发货校验未通过，请先查看差异或按发货单同步");
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(
      `
        UPDATE settlement_orders
        SET
          settlement_date = ?,
          status = ?,
          remark = ?,
          total_weight = ?,
          cargo_amount = ?,
          total_fees = ?,
          total_amount = ?,
          paid_amount = ?,
          payment_status = ?,
          updated_at = NOW()
        WHERE id = ? AND user_id = ?
      `,
      nextSettlementDate,
      nextStatus,
      nextRemark,
      summary.totalWeight,
      summary.cargoAmount,
      totalFees,
      summary.totalAmount,
      summary.paidAmount,
      summary.paymentStatus,
      settlementOrderId,
      userId
    );

    if (payload.items !== undefined) {
      for (const item of nextItems) {
        if (!changedItemIds.has(item.id)) continue;
        await tx.$executeRawUnsafe(
          `
            UPDATE settlement_items
            SET
              weight = ?,
              amount = ?,
              updated_at = NOW()
            WHERE id = ? AND settlement_order_id = ?
          `,
          item.weight,
          item.amount,
          item.id,
          settlementOrderId
        );
      }
    }

    if (payload.fees !== undefined) {
      await tx.$executeRawUnsafe(
        `DELETE FROM settlement_fees WHERE settlement_order_id = ?`,
        settlementOrderId
      );
      for (const fee of nextFees) {
        await tx.$executeRawUnsafe(
          `
            INSERT INTO settlement_fees (
              settlement_order_id,
              fee_type,
              amount,
              remark,
              sort_order,
              created_at,
              updated_at
            ) VALUES (?, ?, ?, ?, ?, NOW(), NOW())
          `,
          settlementOrderId,
          fee.feeType,
          fee.amount,
          fee.remark,
          fee.sortOrder ?? 0
        );
      }
    }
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

  const paymentRows = (await prisma.$queryRawUnsafe(
    `
      SELECT COUNT(*) AS total
      FROM payment_records
      WHERE settlement_order_id = ?
    `,
    settlementOrderId
  )) as Array<{ total: bigint | number }>;

  if (Number(paymentRows[0]?.total || 0) > 0) {
    throw new Error("该结算单已有关联回款记录，不能反结算");
  }

  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(
      `DELETE FROM settlement_fees WHERE settlement_order_id = ?`,
      settlementOrderId
    );
    await tx.$executeRawUnsafe(
      `DELETE FROM settlement_items WHERE settlement_order_id = ?`,
      settlementOrderId
    );
    await tx.$executeRawUnsafe(
      `DELETE FROM settlement_orders WHERE id = ? AND user_id = ?`,
      settlementOrderId,
      userId
    );
  });

  return {
    id: settlementOrderId,
    deliveryOrderId: existing.deliveryOrderId,
  };
}

export async function reverseSettlementOrder(userId: number, settlementOrderId: number) {
  const existing = await getSettlementOrderDetailById(userId, settlementOrderId);
  if (!existing) {
    throw new Error("结算单不存在");
  }
  if (existing.status === "DRAFT") {
    throw new Error("草稿结算单请直接删除，无需反结算");
  }

  return deleteSettlementOrder(userId, settlementOrderId);
}
