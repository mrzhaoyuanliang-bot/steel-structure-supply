// src/lib/settlement-order-format.ts

import { formatDateInShanghai } from "@/lib/date";
import type {
  SettlementOrderPaymentSummary,
  SettlementFeeType,
  SettlementOrderDetail,
  SettlementOrderFeeDetail,
  SettlementOrderItemDetail,
  SettlementOrderStatus,
  SettlementPaymentStatus,
} from "@/types/settlement-order";
import type {
  ContractPaymentStatus,
  PaymentMethod,
  PaymentRecordStatus,
  PaymentRecordType,
} from "@/types/payment-record";

function formatNumber(value: number, digits: number) {
  return value.toLocaleString("zh-CN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function toPositiveNumber(value: unknown) {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : null;
}

export function formatSettlementWeight(value?: number | null) {
  const num = toPositiveNumber(value);
  return num != null
    ? `${num.toLocaleString("zh-CN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 3,
      })} 吨`
    : "—";
}

export function formatSettlementAmount(value?: number | null) {
  const num = Number(value);
  if (!Number.isFinite(num)) return "—";
  return `${formatNumber(num, 2)} 元`;
}

export function formatSettlementMoney(value?: number | null) {
  const num = Number(value);
  if (!Number.isFinite(num)) return "—";
  return formatNumber(num, 2);
}

export function formatSettlementDate(value?: string | null) {
  if (!value) return "—";
  return formatDateInShanghai(value);
}

export function getSettlementStatusLabel(status: SettlementOrderStatus) {
  if (status === "PENDING_CONFIRMATION") return "待确认";
  if (status === "SETTLED") return "结算完成";
  if (status === "ARCHIVED") return "已归档";
  return "草稿";
}

export function getSettlementStatusTone(status: SettlementOrderStatus) {
  if (status === "PENDING_CONFIRMATION") return "bg-amber-50 text-amber-700 border-amber-200";
  if (status === "SETTLED") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (status === "ARCHIVED") return "bg-slate-100 text-slate-700 border-slate-200";
  return "bg-blue-50 text-blue-700 border-blue-200";
}

export function getSettlementPaymentStatusLabel(status: SettlementPaymentStatus) {
  if (status === "PARTIAL") return "部分收款";
  if (status === "PAID") return "已收款";
  return "未收款";
}

export function getSettlementPaymentStatusTone(status: SettlementPaymentStatus) {
  if (status === "PARTIAL") return "bg-amber-50 text-amber-700 border-amber-200";
  if (status === "PAID") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  return "bg-rose-50 text-rose-700 border-rose-200";
}

export function getPaymentMethodLabel(method: PaymentMethod | string) {
  if (method === "BANK_TRANSFER") return "银行转账";
  if (method === "WECHAT") return "微信";
  if (method === "ALIPAY") return "支付宝";
  if (method === "CASH") return "现金";
  return "其他";
}

export function getPaymentTypeLabel(type: PaymentRecordType | string) {
  if (type === "DEPOSIT") return "定金";
  if (type === "ADVANCE") return "预付款";
  if (type === "GOODS") return "货款";
  if (type === "TAIL") return "尾款";
  return "其他";
}

export function getContractPaymentStatusLabel(status: ContractPaymentStatus | string) {
  if (status === "DEPOSIT_RECEIVED") return "已收定金";
  if (status === "PARTIAL") return "部分收款";
  if (status === "PAID") return "已收款";
  return "未收款";
}

export function getContractPaymentStatusTone(status: ContractPaymentStatus | string) {
  if (status === "DEPOSIT_RECEIVED") return "bg-sky-50 text-sky-700 border-sky-200";
  if (status === "PARTIAL") return "bg-amber-50 text-amber-700 border-amber-200";
  if (status === "PAID") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  return "bg-rose-50 text-rose-700 border-rose-200";
}

export function getPaymentRecordStatusLabel(status: PaymentRecordStatus | string) {
  if (status === "DRAFT") return "草稿";
  if (status === "REVERSED") return "已冲销";
  return "已入账";
}

export function getPaymentRecordStatusTone(status: PaymentRecordStatus | string) {
  if (status === "DRAFT") {
    return "bg-slate-100 text-slate-700 border-slate-200";
  }
  if (status === "REVERSED") {
    return "bg-rose-50 text-rose-700 border-rose-200";
  }
  return "bg-emerald-50 text-emerald-700 border-emerald-200";
}

export function getSettlementPaymentWarningText(summary: SettlementOrderPaymentSummary) {
  if (!summary.isOverpaid) return null;
  return `超额收款 ${formatSettlementAmount(summary.overpaidAmount)}`;
}

export function getSettlementPaymentCompletionText(summary: SettlementOrderPaymentSummary) {
  if (summary.isShortfallAccepted) return "抹零完结";
  if (summary.paymentStatus === "PAID") return "已收齐款";
  return null;
}

export function formatSettlementPaymentProgress(summary: SettlementOrderPaymentSummary) {
  return `${Number(summary.paymentProgress || 0).toLocaleString("zh-CN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}%`;
}

export function getSettlementFeeTypeLabel(type: SettlementFeeType) {
  if (type === "FREIGHT") return "运费";
  if (type === "UNPACKING") return "拆包费";
  if (type === "HOISTING") return "吊装费";
  if (type === "WEIGHING") return "过磅费";
  if (type === "PACKAGING") return "包装费";
  return "其他";
}

function formatSettlementQuantity(value?: string | null) {
  const text = String(value || "").trim();
  if (!text || text === "数量未填写") return null;
  return text;
}

export function buildSettlementItemText(item: SettlementOrderItemDetail) {
  const quantity = formatSettlementQuantity(item.quantity);
  const segments = [
    quantity ? `数量 ${quantity}` : null,
    item.weight != null ? `重量 ${formatSettlementWeight(item.weight)}` : null,
    item.unitPrice != null ? `单价 ${formatSettlementMoney(item.unitPrice)}` : null,
    item.amount != null ? `金额 ${formatSettlementAmount(item.amount)}` : null,
  ].filter(Boolean);
  return segments.join("，");
}

export function buildSettlementFeeText(fee: SettlementOrderFeeDetail) {
  return `${getSettlementFeeTypeLabel(fee.feeType)}：${formatSettlementAmount(fee.amount)}${
    fee.remark ? `（${fee.remark}）` : ""
  }`;
}

export function buildSettlementOrderCopyText(order: SettlementOrderDetail) {
  const positiveFees = order.fees.filter((fee) => Number(fee.amount || 0) > 0);

  const lines = [
    "天津市钢信通结算单",
    `单号：${order.settlementNo}`,
    `合同号：${order.contractNo || "—"}`,
    `发货单号：${order.deliveryNo || "—"}`,
    `客户名称：${order.customerName || "—"}`,
    `结算日期：${formatSettlementDate(order.settlementDate || order.createdAt)}`,
    `业务员：${order.salesperson || "—"}`,
    "",
    "结算明细",
    "--------------------------------",
  ];

  order.items.forEach((item, index) => {
    lines.push(`${index + 1}. ${item.productName} ${item.specification || ""}`.trim());
    lines.push(`   ${buildSettlementItemText(item)}`);
  });

  if (positiveFees.length > 0) {
    lines.push("");
    lines.push("费用项目");
    lines.push("--------------------------------");
    positiveFees.forEach((fee, index) => {
      lines.push(`${index + 1}. ${buildSettlementFeeText(fee)}`);
    });
  }

  lines.push("");
  lines.push("--------------------------------");
  if (Number(order.totalFees || 0) > 0) {
    lines.push(`货款金额：${formatSettlementAmount(order.cargoAmount)}`);
    lines.push(`费用合计：${formatSettlementAmount(order.totalFees)}`);
  }
  lines.push(`应收总额：${formatSettlementAmount(order.totalAmount)}`);

  return lines.join("\n");
}
