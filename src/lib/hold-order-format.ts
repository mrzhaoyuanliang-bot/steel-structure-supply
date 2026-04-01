// src/lib/hold-order-format.ts

import type { HoldOrderDetail, HoldOrderItemDetail } from "@/types/hold-order";

function formatNumber(value: number, digits: number) {
  return value.toLocaleString("zh-CN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  });
}

export function formatHoldOrderDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const pad = (num: number) => String(num).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function buildHoldOrderFactoryLine(factoryName: string) {
  return `在 ${String(factoryName || "").trim()} 留货`;
}

export function splitHoldOrderFactoryLine(factoryName: string) {
  return {
    prefix: "在 ",
    factoryName: String(factoryName || "").trim(),
    suffix: " 留货",
  };
}

function buildQuantityText(item: HoldOrderItemDetail) {
  if (item.quantityPiece != null && item.quantityPiece > 0) {
    return `留${formatNumber(item.quantityPiece, 0)}支`;
  }
  if (item.quantityTon != null && item.quantityTon > 0) {
    return `留${formatNumber(item.quantityTon, 3)}吨`;
  }
  if (item.quantityCase != null && item.quantityCase > 0) {
    return `留${formatNumber(item.quantityCase, 3)}件`;
  }
  return "留货数量未填写";
}

export function buildHoldOrderItemLine(item: HoldOrderItemDetail) {
  const name = String(item.productNameSnapshot || "").trim() || "未命名商品";
  const spec = String(item.specSnapshot || "").trim();
  const pack = String(item.packCountPerUnit || "").trim();
  const parts = [`${name}：${spec || "—"}`];
  if (pack) parts.push(pack);
  parts.push(buildQuantityText(item));
  return parts.join("  ");
}

function buildAlignedHoldOrderItemLines(items: HoldOrderItemDetail[]) {
  return items.flatMap((item, index) => {
    const name = String(item.productNameSnapshot || "").trim() || "未命名商品";
    const spec = String(item.specSnapshot || "").trim() || "—";
    const pack = String(item.packCountPerUnit || "").trim();
    const quantity = buildQuantityText(item);
    const firstLine = `${index + 1}. ${name} ${spec}`;
    const secondLine = pack ? `   ${pack}，${quantity}` : `   ${quantity}`;
    return [firstLine, secondLine];
  });
}

export function buildHoldOrderCopyText(order: HoldOrderDetail) {
  const lines = [
    "天津市钢信通留货单",
    "",
    ...buildAlignedHoldOrderItemLines(order.items),
    "",
    "——————————",
    `共${formatNumber(order.itemCount, 0)}项`,
    `留货地点：${order.factoryName}`,
    `供应商：${order.supplierNameSnapshot || "—"}`,
    `生成时间：${formatHoldOrderDateTime(order.createdAt)}`,
  ];
  return lines.join("\n");
}
