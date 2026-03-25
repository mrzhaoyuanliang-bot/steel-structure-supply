// src/lib/settlement-order-format.ts

import type {
  SettlementOrderDetail,
  SettlementOrderItemDetail,
  SettlementOrderStatus,
} from "@/types/settlement-order";

function formatNumber(value: number, digits: number) {
  return value.toLocaleString("zh-CN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  });
}

function toPositiveNumber(value: unknown) {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : null;
}

export function formatSettlementWeight(value?: number | null) {
  const num = toPositiveNumber(value);
  return num != null ? `${formatNumber(num, 3)} 吨` : "重量待确认";
}

export function formatSettlementAmount(value?: number | null) {
  const num = Number(value);
  if (!Number.isFinite(num)) return "金额待确认";
  return `${formatNumber(num, 2)} 元`;
}

export function formatSettlementPrice(value?: number | null) {
  const num = Number(value);
  if (!Number.isFinite(num)) return "待确认";
  return formatNumber(num, 2);
}

export function formatSettlementDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const pad = (num: number) => String(num).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function getSettlementStatusLabel(status: SettlementOrderStatus) {
  if (status === "PAID") return "已付款";
  if (status === "RELEASED") return "已放车";
  return "未付款";
}

export function buildSettlementItemText(item: SettlementOrderItemDetail) {
  const segments: string[] = [];
  if (item.quantityText) {
    segments.push(item.quantityText);
  }
  if (item.weight != null) {
    segments.push(`重量 ${formatSettlementWeight(item.weight)}`);
  }
  if (item.finalPrice != null) {
    segments.push(`单价 ${formatSettlementPrice(item.finalPrice)}`);
  }
  if (item.amount != null) {
    segments.push(`金额 ${formatSettlementAmount(item.amount)}`);
  }
  return segments.join("，");
}

export function buildSettlementOrderCopyText(order: SettlementOrderDetail) {
  const lines = [
    "天津市钢信通结算单",
    `单号：${order.settlementNo}`,
    `来源合同：${order.contractNo || "未关联"}`,
    `日期：${formatSettlementDate(order.createdAt)}`,
    "",
    "客户信息",
    "--------------------------------",
    `客户名称：${order.customerName || ""}`,
    `联系电话：${order.customerPhone || ""}`,
    "",
    "--------------------------------",
    "",
  ];

  order.items.forEach((item, index) => {
    lines.push(`${index + 1}. ${item.productName} ${item.spec || ""}`.trim());
    lines.push(`   ${buildSettlementItemText(item)}`);
    lines.push("");
  });

  lines.push("--------------------------------");
  lines.push(`合计重量：${formatSettlementWeight(order.totalWeight)}`);
  lines.push(`合计金额：${formatSettlementAmount(order.totalAmount)}`);
  lines.push("");
  lines.push("--------------------------------");
  lines.push("联系电话：18222370216");
  return lines.join("\n");
}
