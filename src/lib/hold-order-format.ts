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
  if (item.quantityMeter != null && item.quantityMeter > 0) {
    return `留${formatNumber(item.quantityMeter, 3)}米`;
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

function getDisplayWidth(value: string) {
  return Array.from(value).reduce((total, char) => {
    return total + (/[\u0000-\u00ff]/.test(char) ? 1 : 2);
  }, 0);
}

function padLineRight(prefix: string, suffix: string, targetWidth: number) {
  const currentWidth = getDisplayWidth(prefix);
  const gap = Math.max(targetWidth - currentWidth, 2);
  const fullWidthSpaces = "　".repeat(Math.max(1, Math.floor(gap / 2)));
  const halfWidthSpaces = " ".repeat(gap % 2);
  return `${prefix}${fullWidthSpaces}${halfWidthSpaces}${suffix}`;
}

function buildAlignedHoldOrderItemLines(items: HoldOrderItemDetail[]) {
  const rows = items.map((item) => {
    const name = String(item.productNameSnapshot || "").trim() || "未命名商品";
    const spec = String(item.specSnapshot || "").trim() || "—";
    const pack = String(item.packCountPerUnit || "").trim();
    const quantity = buildQuantityText(item);
    const prefix = pack ? `${name}：${spec}  ${pack}` : `${name}：${spec}`;
    return { prefix, quantity };
  });

  const maxPrefixWidth = rows.reduce((max, row) => Math.max(max, getDisplayWidth(row.prefix)), 0);
  return rows.map((row) => padLineRight(row.prefix, row.quantity, maxPrefixWidth + 4));
}

export function buildHoldOrderCopyText(order: HoldOrderDetail) {
  const lines = [
    "天津市钢信通留货单",
    "",
    ...buildAlignedHoldOrderItemLines(order.items),
    "",
    "——————————",
    `共${formatNumber(order.itemCount, 0)}项`,
    buildHoldOrderFactoryLine(order.factoryName),
  ];

  lines.push(`生成时间：${formatHoldOrderDateTime(order.createdAt)}`);
  return lines.join("\n");
}
